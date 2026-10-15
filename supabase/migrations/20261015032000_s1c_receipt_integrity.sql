-- Deferred checks use complete metadata even if JWT/role changes before COMMIT.
-- FKs alone do not prove that a receipt's event, account and revision correspond.
create function private.validate_operation_receipt() returns trigger
language plpgsql security definer set search_path='' as $$
declare r public.personal_operation_receipts; p jsonb; e public.journal_entries;
  c public.line_category_events; v_amount bigint; v_asset uuid; v_counter uuid; v_kind text;
begin
  r:=new; p:=r.request_payload;
  if not exists(select 1 from public.financial_spaces where id=r.space_id and owner_user_id=r.created_by)
    or p->>'version' is distinct from '1' then
    raise exception 'Recibo inconsistente' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
  end if;
  if r.operation in ('category_create','category_archive') then
    if not exists(select 1 from public.categories cat where cat.space_id=r.space_id and cat.id=r.category_id
      and cat.created_by=r.created_by and
        ((r.operation='category_create' and cat.kind=p->>'kind' and cat.name=p->>'name') or
         (r.operation='category_archive' and cat.archived_at is not null and cat.id::text=p->>'category_id'))) then
      raise exception 'Categoria do recibo inconsistente' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
    end if;
    return null;
  end if;
  if r.operation in ('account_create','movement_post') then
    if r.operation='account_create' then
      if p->>'opening_amount_minor' is null or p->>'opening_amount_minor' !~ '^(0|[1-9][0-9]{0,14})$'
        or p->>'currency' is distinct from 'BRL' or not exists(select 1 from public.accounts
          where space_id=r.space_id and id=r.account_id and kind='asset') then
        raise exception 'Conta do recibo inconsistente' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
      end if;
      v_amount:=(p->>'opening_amount_minor')::bigint; v_kind:='opening'; v_asset:=r.account_id;
      select account_id into v_counter from public.technical_accounts where space_id=r.space_id and purpose='opening_equity';
      if v_amount=0 then
        if r.entry_id is not null then raise exception 'Abertura zero com evento' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR'; end if;
        return null;
      end if;
    else
      if p->>'amount_minor' is null or p->>'amount_minor' !~ '^[1-9][0-9]{0,14}$' or p->>'kind' is null
        or p->>'kind' not in ('income','expense','transfer') then
        raise exception 'Movimento inconsistente' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
      end if;
      v_amount:=(p->>'amount_minor')::bigint; v_kind:=p->>'kind'; v_asset:=(p->>'account_id')::uuid;
      if v_kind='transfer' then v_counter:=(p->>'destination_account_id')::uuid;
      else select account_id into v_counter from public.technical_accounts where space_id=r.space_id
        and purpose=case when v_kind='income' then 'general_income' else 'general_expense' end; end if;
    end if;
    select * into e from public.journal_entries where space_id=r.space_id and id=r.entry_id;
    if e.id is null or e.created_by<>r.created_by or e.kind<>v_kind
      or e.idempotency_key<>'s1c:v1:'||r.operation||':'||r.request_id::text
      or e.effective_on::text is distinct from (case when r.operation='account_create' then p->>'opening_on' else p->>'effective_on' end)
      or e.description is distinct from (case when r.operation='account_create' then 'Saldo inicial da conta manual' else p->>'description' end)
      or v_amount>900000000000000
      or (select count(*) from public.journal_lines where space_id=r.space_id and entry_id=e.id)<>2
      or not exists(select 1 from public.journal_lines where space_id=r.space_id and entry_id=e.id
        and account_id=v_asset and amount_minor=case when v_kind in ('expense','transfer') then -v_amount else v_amount end)
      or not exists(select 1 from public.journal_lines where space_id=r.space_id and entry_id=e.id
        and account_id=v_counter and amount_minor=case when v_kind in ('expense','transfer') then v_amount else -v_amount end) then
      raise exception 'Evento do recibo inconsistente' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
    end if;
    if v_kind in ('opening','transfer') then
      if r.classification_id is not null or (v_kind='transfer' and p->>'category_id' is not null) then
        raise exception 'Classificação não aplicável' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
      end if;
      return null;
    end if;
  end if;
  -- Both initial and subsequent classification receipts must identify this exact
  -- immutable revision, not merely some revision from the same personal space.
  select * into c from public.line_category_events where space_id=r.space_id and id=r.classification_id;
  if c.id is null or c.created_by<>r.created_by or c.category_id::text is distinct from p->>'category_id'
    or not exists(select 1 from public.journal_lines where space_id=r.space_id and id=c.line_id and entry_id=r.entry_id)
    or (r.operation='movement_post' and (c.source<>'initial' or c.revision<>1))
    or (r.operation='movement_classify' and (c.source<>'reclassify' or c.reason is distinct from p->>'reason'
      or r.entry_id::text is distinct from p->>'entry_id' or p->>'expected_revision' is null
      or c.revision::numeric<>(p->>'expected_revision')::numeric+1)) then
    raise exception 'Revisão do recibo inconsistente' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
  end if;
  return null;
end;
$$;
create constraint trigger receipt_complete after insert on public.personal_operation_receipts
deferrable initially deferred for each row execute function private.validate_operation_receipt();

create function private.require_classification_receipt() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.personal_operation_receipts where space_id=new.space_id and classification_id=new.id
    and operation=case new.source when 'initial' then 'movement_post' else 'movement_classify' end) then
    raise exception 'Classificação sem recibo' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
  end if;
  return null;
end;
$$;
create constraint trigger classification_receipt_complete after insert on public.line_category_events
deferrable initially deferred for each row execute function private.require_classification_receipt();
revoke all on all functions in schema private from public,anon,authenticated;
