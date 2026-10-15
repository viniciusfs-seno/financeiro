-- Lock order: authorized request -> category SHARE -> accounts UUID SHARE ->
-- posting advisory lock -> S0 -> classification advisory lock -> receipt.
-- Reclassification uses request -> category SHARE -> classification advisory.
-- Archive uses request -> category UPDATE. No path takes a request lock second.
create function private.personal_operation_space() returns uuid
language plpgsql stable set search_path='' as $$
declare v_context jsonb;
begin
  v_context:=public.get_personal_onboarding_context();
  if v_context->>'state' is distinct from 'ready' then
    raise exception 'Primeiro uso indisponível' using errcode='55000',detail='CONTEXT_NOT_READY';
  end if;
  return (v_context->>'space_id')::uuid;
end;
$$;

create function private.operation_result(r public.personal_operation_receipts,p_replayed boolean) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('version',1,'operation',r.operation,'request_id',r.request_id,'space_id',r.space_id,
    'account_id',r.account_id,'entry_id',r.entry_id,'category_id',r.category_id,'classification_id',r.classification_id,
    'revision',(select revision::text from public.line_category_events where space_id=r.space_id and id=r.classification_id),
    'replayed',p_replayed);
$$;

create function private.operation_replay(p_space uuid,p_operation text,p_request uuid,p_payload jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare r public.personal_operation_receipts;
begin
  if p_request is null then raise exception 'Pedido inválido' using errcode='22023',detail='INVALID_INPUT'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'financeiro:s1c:request:'||p_space::text||':'||p_operation||':'||p_request::text,0));
  select * into r from public.personal_operation_receipts
    where space_id=p_space and operation=p_operation and request_id=p_request;
  if not found then return null; end if;
  if r.request_payload is distinct from p_payload then
    raise exception 'Pedido divergente' using errcode='23505',detail='IDEMPOTENCY_CONFLICT';
  end if;
  return private.operation_result(r,true);
end;
$$;

create function private.store_operation_receipt(p_space uuid,p_operation text,p_request uuid,p_payload jsonb,
  p_account uuid,p_entry uuid,p_category uuid,p_classification uuid) returns jsonb
language plpgsql set search_path='' as $$
declare r public.personal_operation_receipts;
begin
  insert into public.personal_operation_receipts(space_id,operation,request_id,created_by,request_payload,
    account_id,entry_id,category_id,classification_id)
    values(p_space,p_operation,p_request,auth.uid(),p_payload,p_account,p_entry,p_category,p_classification) returning * into r;
  return private.operation_result(r,false);
end;
$$;

create function private.validate_operation_date(p_space uuid,p_date date) returns void
language plpgsql stable set search_path='' as $$
declare v_zone text;
begin
  select timezone into v_zone from public.financial_spaces where id=p_space and owner_user_id=auth.uid();
  if v_zone is null or (position('/' in v_zone)=0 and v_zone<>'UTC') or
    not exists(select 1 from pg_catalog.pg_timezone_names where name=v_zone) then
    raise exception 'Fuso inválido' using errcode='22023',detail='INVALID_INPUT';
  end if;
  if p_date>(statement_timestamp() at time zone v_zone)::date then
    raise exception 'Data futura não permitida' using errcode='22023',detail='INVALID_INPUT';
  end if;
end;
$$;

create function private.lock_operation_posting(p_space uuid,p_key text) returns void
language plpgsql set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'financeiro:s1c:posting:'||p_space::text||':'||p_key,0));
  if exists(select 1 from public.journal_entries where space_id=p_space and idempotency_key=p_key) then
    raise exception 'Chave financeira sem recibo' using errcode='23505',detail='UNBOUND_IDEMPOTENCY_KEY';
  end if;
end;
$$;

create function public.create_personal_category(p_request_id uuid,p_kind text,p_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_space uuid; v_payload jsonb; v_replay jsonb; v_id uuid;
begin
  v_space:=private.personal_operation_space();
  if p_kind is null or p_kind not in ('income','expense') or p_name is null
    or char_length(btrim(p_name)) not between 1 and 100 then
    raise exception 'Parâmetros inválidos' using errcode='22023',detail='INVALID_INPUT';
  end if;
  v_payload:=jsonb_build_object('version',1,'kind',p_kind,'name',btrim(p_name));
  v_replay:=private.operation_replay(v_space,'category_create',p_request_id,v_payload);
  if v_replay is not null then return v_replay; end if;
  insert into public.categories(space_id,kind,name,created_by) values(v_space,p_kind,btrim(p_name),auth.uid())
    on conflict do nothing returning id into v_id;
  if v_id is null then raise exception 'Categoria já existe' using errcode='23505',detail='CATEGORY_EXISTS'; end if;
  return private.store_operation_receipt(v_space,'category_create',p_request_id,v_payload,null,null,v_id,null);
end;
$$;

create function public.archive_personal_category(p_request_id uuid,p_category_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_space uuid; v_payload jsonb; v_replay jsonb; c public.categories;
begin
  v_space:=private.personal_operation_space();
  if p_category_id is null then raise exception 'Parâmetros inválidos' using errcode='22023',detail='INVALID_INPUT'; end if;
  v_payload:=jsonb_build_object('version',1,'category_id',p_category_id);
  v_replay:=private.operation_replay(v_space,'category_archive',p_request_id,v_payload);
  if v_replay is not null then return v_replay; end if;
  select * into c from public.categories where space_id=v_space and id=p_category_id for update;
  if not found or c.archived_at is not null then
    raise exception 'Categoria indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE';
  end if;
  update public.categories set archived_at=clock_timestamp() where space_id=v_space and id=p_category_id;
  return private.store_operation_receipt(v_space,'category_archive',p_request_id,v_payload,null,null,p_category_id,null);
end;
$$;

create function public.create_personal_asset_account(p_request_id uuid,p_name text,p_opening_amount_minor text,p_opening_on date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_space uuid; v_payload jsonb; v_replay jsonb; v_asset uuid; v_equity uuid; v_entry uuid; v_key text; v_amount bigint;
begin
  v_space:=private.personal_operation_space();
  if p_name is null or char_length(btrim(p_name)) not between 1 and 100
    or p_opening_amount_minor is null or p_opening_amount_minor !~ '^(0|[1-9][0-9]{0,14})$'
    or p_opening_on is null or p_opening_on not between date '1900-01-01' and date '9999-12-31' then
    raise exception 'Parâmetros inválidos' using errcode='22023',detail='INVALID_INPUT';
  end if;
  v_amount:=p_opening_amount_minor::bigint;
  if v_amount>900000000000000 then raise exception 'Valor inválido' using errcode='22023',detail='INVALID_INPUT'; end if;
  v_payload:=jsonb_build_object('version',1,'name',btrim(p_name),'currency','BRL',
    'opening_amount_minor',p_opening_amount_minor,'opening_on',p_opening_on::text);
  v_replay:=private.operation_replay(v_space,'account_create',p_request_id,v_payload);
  if v_replay is not null then return v_replay; end if;
  perform private.validate_operation_date(v_space,p_opening_on);
  insert into public.accounts(space_id,kind,name) values(v_space,'asset',btrim(p_name)) returning id into v_asset;
  v_key:='s1c:v1:account_create:'||p_request_id::text;
  select account_id into v_equity from public.technical_accounts where space_id=v_space and purpose='opening_equity';
  perform 1 from public.accounts where space_id=v_space and id in (v_asset,v_equity) order by id for share;
  -- Even a zero opening rejects an occupied namespace, without adopting it.
  perform private.lock_operation_posting(v_space,v_key);
  if v_amount>0 then
    v_entry:=public.post_financial_event(v_space,'opening',v_asset,v_equity,v_amount,p_opening_on,
      'Saldo inicial da conta manual',v_key);
  end if;
  return private.store_operation_receipt(v_space,'account_create',p_request_id,v_payload,v_asset,v_entry,null,null);
end;
$$;

create function public.post_personal_movement(p_request_id uuid,p_kind text,p_account_id uuid,
  p_destination_account_id uuid,p_amount_minor text,p_effective_on date,p_description text,p_category_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_space uuid; v_payload jsonb; v_replay jsonb; v_amount bigint; v_debit uuid; v_credit uuid;
  v_key text; v_entry uuid; v_line uuid; v_class uuid; c public.categories; v_count integer;
begin
  v_space:=private.personal_operation_space();
  if p_kind is null or p_kind not in ('income','expense','transfer') or p_account_id is null
    or p_amount_minor is null or p_amount_minor !~ '^[1-9][0-9]{0,14}$'
    or p_effective_on is null or p_effective_on not between date '1900-01-01' and date '9999-12-31'
    or char_length(btrim(coalesce(p_description,'')))>300
    or (p_kind='transfer' and (p_destination_account_id is null or p_destination_account_id=p_account_id or p_category_id is not null))
    or (p_kind<>'transfer' and p_destination_account_id is not null) then
    raise exception 'Parâmetros inválidos' using errcode='22023',detail='INVALID_INPUT';
  end if;
  v_amount:=p_amount_minor::bigint;
  if v_amount>900000000000000 then raise exception 'Valor inválido' using errcode='22023',detail='INVALID_INPUT'; end if;
  v_payload:=jsonb_build_object('version',1,'kind',p_kind,'account_id',p_account_id,
    'destination_account_id',p_destination_account_id,'amount_minor',p_amount_minor,'effective_on',p_effective_on::text,
    'description',btrim(coalesce(p_description,'')),'category_id',p_category_id);
  v_replay:=private.operation_replay(v_space,'movement_post',p_request_id,v_payload);
  if v_replay is not null then return v_replay; end if;
  perform private.validate_operation_date(v_space,p_effective_on);
  if p_category_id is not null then
    select * into c from public.categories where space_id=v_space and id=p_category_id for share;
    if not found or c.archived_at is not null or c.kind<>p_kind then
      raise exception 'Categoria indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE';
    end if;
  end if;
  if p_kind='transfer' then v_debit:=p_destination_account_id; v_credit:=p_account_id;
  elsif p_kind='income' then
    v_debit:=p_account_id;
    select account_id into v_credit from public.technical_accounts where space_id=v_space and purpose='general_income';
  else
    v_credit:=p_account_id;
    select account_id into v_debit from public.technical_accounts where space_id=v_space and purpose='general_expense';
  end if;
  perform 1 from public.accounts where space_id=v_space and id in (v_debit,v_credit) order by id for share;
  select count(*) into v_count from public.accounts where space_id=v_space and kind='asset' and archived_at is null
    and (id=p_account_id or id=p_destination_account_id);
  if v_count<>(case when p_kind='transfer' then 2 else 1 end) then
    raise exception 'Conta indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE';
  end if;
  v_key:='s1c:v1:movement_post:'||p_request_id::text;
  perform private.lock_operation_posting(v_space,v_key);
  v_entry:=public.post_financial_event(v_space,p_kind,v_debit,v_credit,v_amount,p_effective_on,
    btrim(coalesce(p_description,'')),v_key);
  if p_kind<>'transfer' then
    select id into v_line from public.journal_lines where entry_id=v_entry
      and account_id=case when p_kind='income' then v_credit else v_debit end;
    insert into public.line_category_events(space_id,line_id,revision,category_id,created_by,source)
      values(v_space,v_line,1,p_category_id,auth.uid(),'initial') returning id into v_class;
  end if;
  return private.store_operation_receipt(v_space,'movement_post',p_request_id,v_payload,null,v_entry,null,v_class);
end;
$$;

create function public.classify_personal_movement(p_request_id uuid,p_entry_id uuid,p_category_id uuid,
  p_expected_revision text,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_space uuid; v_payload jsonb; v_replay jsonb; v_kind text; v_line uuid; v_class uuid;
  v_revision bigint; v_category uuid; c public.categories;
begin
  v_space:=private.personal_operation_space();
  if p_entry_id is null or p_expected_revision is null or p_expected_revision !~ '^(0|[1-9][0-9]{0,18})$'
    or p_expected_revision::numeric>=9223372036854775807 or p_reason is null
    or char_length(btrim(p_reason)) not between 1 and 300 then
    raise exception 'Parâmetros inválidos' using errcode='22023',detail='INVALID_INPUT';
  end if;
  v_payload:=jsonb_build_object('version',1,'entry_id',p_entry_id,'category_id',p_category_id,
    'expected_revision',p_expected_revision,'reason',btrim(p_reason));
  v_replay:=private.operation_replay(v_space,'movement_classify',p_request_id,v_payload);
  if v_replay is not null then return v_replay; end if;
  select kind into v_kind from public.journal_entries where space_id=v_space and id=p_entry_id;
  if not found then raise exception 'Evento indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
  if v_kind not in ('income','expense') then
    raise exception 'Classificação não aplicável' using errcode='22023',detail='NOT_APPLICABLE';
  end if;
  if p_category_id is not null then
    select * into c from public.categories where space_id=v_space and id=p_category_id for share;
    if not found or c.archived_at is not null or c.kind<>v_kind then
      raise exception 'Categoria indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE';
    end if;
  end if;
  if (select count(*) from public.journal_lines l join public.accounts a on a.space_id=l.space_id and a.id=l.account_id
    where l.space_id=v_space and l.entry_id=p_entry_id and a.kind=v_kind)<>1 then
    raise exception 'Classificação não aplicável' using errcode='22023',detail='NOT_APPLICABLE';
  end if;
  select l.id into v_line from public.journal_lines l join public.accounts a on a.space_id=l.space_id and a.id=l.account_id
    where l.space_id=v_space and l.entry_id=p_entry_id and a.kind=v_kind;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s1c:line:'||v_line::text,0));
  select revision,category_id into v_revision,v_category from public.line_category_events
    where space_id=v_space and line_id=v_line order by revision desc limit 1;
  v_revision:=coalesce(v_revision,0);
  if v_revision<>p_expected_revision::bigint then
    raise exception 'Classificação alterada por outro pedido' using errcode='55000',detail='CLASSIFICATION_CONFLICT';
  end if;
  if v_category is not distinct from p_category_id then
    raise exception 'Categoria já atribuída' using errcode='22023',detail='INVALID_INPUT';
  end if;
  insert into public.line_category_events(space_id,line_id,revision,category_id,created_by,source,reason)
    values(v_space,v_line,v_revision+1,p_category_id,auth.uid(),'reclassify',btrim(p_reason)) returning id into v_class;
  return private.store_operation_receipt(v_space,'movement_classify',p_request_id,v_payload,null,p_entry_id,null,v_class);
end;
$$;

-- Receipt lookup is part of C1 recovery/authorization proof, not paginated C3 UI.
create function public.get_personal_operation_receipt(p_operation text,p_request_id uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare v_context jsonb; r public.personal_operation_receipts; v_result jsonb;
begin
  v_context:=public.get_personal_onboarding_context();
  if v_context->>'state' is distinct from 'ready' then
    raise exception 'Primeiro uso indisponível' using errcode='55000',detail='CONTEXT_NOT_READY';
  end if;
  if p_operation is null or p_operation not in ('account_create','movement_post','category_create','category_archive','movement_classify')
    or p_request_id is null then raise exception 'Pedido inválido' using errcode='22023',detail='INVALID_INPUT'; end if;
  select * into r from public.personal_operation_receipts where space_id=(v_context->>'space_id')::uuid
    and operation=p_operation and request_id=p_request_id;
  if not found then return jsonb_build_object('version',1,'state','not_found'); end if;
  v_result:=jsonb_build_object('version',1,'operation',r.operation,'request_id',r.request_id,'space_id',r.space_id,
    'account_id',r.account_id,'entry_id',r.entry_id,'category_id',r.category_id,'classification_id',r.classification_id,
    'revision',(select revision::text from public.line_category_events where space_id=r.space_id and id=r.classification_id),
    'replayed',true);
  return jsonb_build_object('version',1,'state','found','result',v_result);
end;
$$;

revoke all on function public.create_personal_category(uuid,text,text) from public,anon,authenticated;
revoke all on function public.archive_personal_category(uuid,uuid) from public,anon,authenticated;
revoke all on function public.create_personal_asset_account(uuid,text,text,date) from public,anon,authenticated;
revoke all on function public.post_personal_movement(uuid,text,uuid,uuid,text,date,text,uuid) from public,anon,authenticated;
revoke all on function public.classify_personal_movement(uuid,uuid,uuid,text,text) from public,anon,authenticated;
revoke all on function public.get_personal_operation_receipt(text,uuid) from public,anon,authenticated;
grant execute on function public.create_personal_category(uuid,text,text) to authenticated;
grant execute on function public.archive_personal_category(uuid,uuid) to authenticated;
grant execute on function public.create_personal_asset_account(uuid,text,text,date) to authenticated;
grant execute on function public.post_personal_movement(uuid,text,uuid,uuid,text,date,text,uuid) to authenticated;
grant execute on function public.classify_personal_movement(uuid,uuid,uuid,text,text) to authenticated;
grant execute on function public.get_personal_operation_receipt(text,uuid) to authenticated;
revoke all on all functions in schema private from public,anon,authenticated;
