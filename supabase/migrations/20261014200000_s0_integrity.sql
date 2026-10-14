-- S0 hardening; original migration and financial RPC signature are preserved.
-- Serialize line additions on the parent so concurrent privileged inserts cannot
-- each validate against an incomplete snapshot of the other transaction.
create function private.lock_entry_for_line()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform 1 from public.journal_entries
    where space_id = new.space_id and id = new.entry_id for update;
  return new;
end;
$$;
create trigger journal_lines_parent_lock before insert on public.journal_lines
  for each row execute function private.lock_entry_for_line();

create or replace function private.require_balanced_entry()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_count bigint; v_sum numeric; v_entry_id uuid;
begin
  if tg_table_name = 'journal_lines' then v_entry_id := new.entry_id;
  else v_entry_id := new.id; end if;
  select count(*), coalesce(sum(amount_minor::numeric), 0) into v_count, v_sum
    from public.journal_lines where space_id = new.space_id and entry_id = v_entry_id;
  if v_count < 2 or v_sum <> 0 then
    raise exception 'Lançamento inválido: quantidade de linhas ou soma incorreta'
      using errcode = '23514';
  end if;
  return null;
end;
$$;
create constraint trigger journal_lines_balance after insert on public.journal_lines
  deferrable initially deferred for each row execute function private.require_balanced_entry();

create or replace function public.post_financial_event(
  p_space_id uuid, p_kind text, p_debit_account_id uuid, p_credit_account_id uuid,
  p_amount_minor bigint, p_effective_on date, p_description text, p_idempotency_key text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_debit_kind text; v_credit_kind text; v_id uuid;
  v_existing_fingerprint text; v_fingerprint text;
  v_description text := btrim(coalesce(p_description, ''));
  v_key text := btrim(coalesce(p_idempotency_key, ''));
begin
  if v_actor is null then
    raise exception 'Autenticação obrigatória' using errcode = '28000';
  end if;
  if not exists (select 1 from public.financial_spaces
      where id = p_space_id and owner_user_id = v_actor) then
    raise exception 'Espaço não autorizado' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('opening','income','expense','transfer','card_purchase','card_payment')
     or p_amount_minor is null or p_amount_minor <= 0 or p_amount_minor > 900000000000000
     or p_effective_on is null or p_effective_on not between date '1900-01-01' and date '9999-12-31'
     or char_length(v_description) > 300 or char_length(v_key) not between 1 and 120
     or p_debit_account_id is null or p_credit_account_id is null
     or p_debit_account_id = p_credit_account_id then
    raise exception 'Parâmetros inválidos' using errcode = '22023';
  end if;
  v_fingerprint := md5(jsonb_build_object(
    'kind',p_kind, 'debit',p_debit_account_id, 'credit',p_credit_account_id,
    'amount',p_amount_minor, 'date',p_effective_on, 'description',v_description)::text);

  -- Successful retries remain successful after an account has been archived.
  select id, request_fingerprint into v_id, v_existing_fingerprint
    from public.journal_entries where space_id = p_space_id and idempotency_key = v_key;
  if found then
    if v_existing_fingerprint is distinct from v_fingerprint then
      raise exception 'Chave de idempotência reutilizada com parâmetros diferentes' using errcode = '23505';
    end if;
    return v_id;
  end if;

  -- Stable lock order avoids opposite-direction transfers deadlocking while
  -- preventing archival between account validation and posting.
  perform 1 from public.accounts where space_id = p_space_id
    and id in (p_debit_account_id, p_credit_account_id) order by id for share;
  select kind into v_debit_kind from public.accounts
    where id = p_debit_account_id and space_id = p_space_id and archived_at is null;
  select kind into v_credit_kind from public.accounts
    where id = p_credit_account_id and space_id = p_space_id and archived_at is null;
  if v_debit_kind is null or v_credit_kind is null then
    raise exception 'Conta não encontrada ou arquivada' using errcode = '22023';
  end if;
  if not (
    (p_kind = 'opening' and v_debit_kind = 'asset' and v_credit_kind = 'equity') or
    (p_kind = 'income' and v_debit_kind = 'asset' and v_credit_kind = 'income') or
    (p_kind = 'expense' and v_debit_kind = 'expense' and v_credit_kind = 'asset') or
    (p_kind = 'transfer' and v_debit_kind = 'asset' and v_credit_kind = 'asset') or
    (p_kind = 'card_purchase' and v_debit_kind = 'expense' and v_credit_kind = 'liability') or
    (p_kind = 'card_payment' and v_debit_kind = 'liability' and v_credit_kind = 'asset')
  ) then
    raise exception 'Tipos de contas inválidos para a operação' using errcode = '22023';
  end if;
  insert into public.journal_entries(space_id,kind,effective_on,description,
      idempotency_key,request_fingerprint,created_by)
    values(p_space_id,p_kind,p_effective_on,v_description,v_key,v_fingerprint,v_actor)
    on conflict (space_id,idempotency_key) do nothing returning id into v_id;
  if v_id is null then
    select id, request_fingerprint into v_id, v_existing_fingerprint
      from public.journal_entries where space_id = p_space_id and idempotency_key = v_key;
    if v_id is null or v_existing_fingerprint is distinct from v_fingerprint then
      raise exception 'Chave de idempotência reutilizada com parâmetros diferentes' using errcode = '23505';
    end if;
    return v_id;
  end if;
  insert into public.journal_lines(space_id,entry_id,account_id,amount_minor) values
    (p_space_id,v_id,p_debit_account_id,p_amount_minor),
    (p_space_id,v_id,p_credit_account_id,-p_amount_minor);
  return v_id;
end;
$$;

-- Additive API: explicit civil-date cutoff, no implicit timezone or forecast.
create function public.account_balances_as_of(p_space_id uuid, p_as_of date)
returns table(id uuid, space_id uuid, name text, kind text, currency text, balance_minor numeric)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Autenticação obrigatória' using errcode = '28000';
  end if;
  if p_as_of is null or p_as_of not between date '1900-01-01' and date '9999-12-31' then
    raise exception 'Data de corte inválida' using errcode = '22023';
  end if;
  return query
    select a.id, a.space_id, a.name, a.kind, a.currency,
      coalesce(sum(case when e.id is not null then l.amount_minor::numeric else 0 end), 0)
        * case when a.kind in ('liability','income','equity') then -1 else 1 end
    from public.accounts a
    left join public.journal_lines l on l.space_id = a.space_id and l.account_id = a.id
    left join public.journal_entries e on e.space_id = l.space_id and e.id = l.entry_id
      and e.effective_on <= p_as_of
    where a.space_id = p_space_id
    group by a.id, a.space_id, a.name, a.kind, a.currency;
end;
$$;
revoke all on function public.account_balances_as_of(uuid,date) from public, anon, authenticated;
grant execute on function public.account_balances_as_of(uuid,date) to authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
-- The private constraint checker must see the complete entry even when the
-- transaction's current role/JWT has changed before deferred checks execute.
create index journal_entries_created_by_idx on public.journal_entries(created_by);
create index journal_lines_space_entry_idx on public.journal_lines(space_id,entry_id);
comment on view public.account_balances is 'Saldo acumulado integral; para data de corte use account_balances_as_of.';
comment on function public.account_balances_as_of(uuid,date) is
  'Saldo de eventos postados com effective_on <= p_as_of (inclusive), sob RLS; não é projeção.';
