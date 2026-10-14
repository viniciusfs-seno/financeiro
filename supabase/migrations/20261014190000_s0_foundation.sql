-- Financeiro S0 | Supabase Postgres 15+
-- Signs: debit = positive, credit = negative; ASSET/EXPENSE = signed sum;
-- LIABILITY/INCOME/EQUITY = negative signed sum. ALL amounts in BRL centavos.
-- One personal space owner in S0; future shared access requires explicit migration.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.financial_spaces (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  currency text not null default 'BRL' check (currency = 'BRL'),
  timezone text not null default 'America/Sao_Paulo' check (char_length(timezone) between 1 and 64),
  created_at timestamptz not null default now(),
  unique (id, owner_user_id)
);
create index financial_spaces_owner_idx on public.financial_spaces (owner_user_id);

create table public.memberships (
  space_id uuid not null references public.financial_spaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role = 'owner'),
  created_at timestamptz not null default now(),
  primary key (space_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.financial_spaces(id) on delete cascade,
  kind text not null check (kind in ('asset','liability','expense','income','equity')),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  currency text not null default 'BRL' check (currency = 'BRL'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (space_id, id)
);
create index accounts_space_idx on public.accounts (space_id, kind);

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.financial_spaces(id) on delete cascade,
  kind text not null check (kind in ('opening','income','expense','transfer','card_purchase','card_payment')),
  effective_on date not null,
  description text not null default '' check (char_length(description) <= 300),
  idempotency_key text not null check (char_length(idempotency_key) between 1 and 120),
  request_fingerprint text not null,
  origin text not null default 'manual' check (origin in ('manual','import','system')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (space_id, id),
  unique (space_id, idempotency_key)
);
create index journal_entries_space_date_idx on public.journal_entries (space_id, effective_on desc, id);

create table public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null,
  entry_id uuid not null,
  account_id uuid not null,
  amount_minor bigint not null check (amount_minor <> 0),
  constraint journal_lines_entry_space_fk foreign key (space_id, entry_id)
    references public.journal_entries (space_id, id) on delete restrict,
  constraint journal_lines_account_space_fk foreign key (space_id, account_id)
    references public.accounts (space_id, id) on delete restrict,
  unique (entry_id, account_id)
);
create index journal_lines_entry_idx on public.journal_lines (entry_id);
create index journal_lines_account_idx on public.journal_lines (space_id, account_id);

-- Auto-provision the owner membership only from an authenticated-created space.
create function private.create_owner_membership()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.memberships(space_id, user_id, role)
  values (new.id, new.owner_user_id, 'owner');
  return new;
end;
$$;
create trigger financial_spaces_owner_member after insert on public.financial_spaces
for each row execute function private.create_owner_membership();

create function private.prevent_space_owner_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.owner_user_id is distinct from new.owner_user_id or old.id is distinct from new.id then
    raise exception 'Proprietário/ID não pode ser alterado' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger financial_spaces_immutable_owner before update on public.financial_spaces
for each row execute function private.prevent_space_owner_change();

create function private.prevent_account_retype()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.kind is distinct from new.kind or old.space_id is distinct from new.space_id
     or old.currency is distinct from new.currency or old.id is distinct from new.id then
    raise exception 'Tipo, espaço e moeda da conta são imutáveis' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger accounts_no_retype before update on public.accounts
for each row execute function private.prevent_account_retype();

create function private.deny_journal_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Lançamentos postados são imutáveis; faça operação compensatória' using errcode = '23514';
end;
$$;
create trigger journal_entries_immutable before update or delete on public.journal_entries
for each row execute function private.deny_journal_mutation();
create trigger journal_lines_immutable before update or delete on public.journal_lines
for each row execute function private.deny_journal_mutation();

-- Deferred check: the RPC inserts header then two lines in the same transaction;
-- even privileged accidental partial journal inserts are rejected on COMMIT.
create function private.require_balanced_entry()
returns trigger language plpgsql set search_path = '' as $$
declare v_count integer; v_sum numeric;
begin
  select count(*), coalesce(sum(amount_minor::numeric),0)
    into v_count, v_sum from public.journal_lines
   where space_id = new.space_id and entry_id = new.id;
  if v_count < 2 or v_sum <> 0 then
    raise exception 'Lançamento % inválido: % linhas e soma %', new.id, v_count, v_sum
      using errcode = '23514';
  end if;
  return null;
end;
$$;
create constraint trigger journal_entry_balance after insert on public.journal_entries
  deferrable initially deferred for each row execute function private.require_balanced_entry();

-- Every exposed table has RLS. Do NOT use memberships to grant shared rights yet;
-- financial_spaces.owner_user_id is the single authoritative policy in S0.
alter table public.financial_spaces enable row level security;
alter table public.memberships enable row level security;
alter table public.accounts enable row level security;
alter table public.journal_entries enable row level security;
alter table public.journal_lines enable row level security;

create policy spaces_owner_select on public.financial_spaces
  for select to authenticated using (owner_user_id = (select auth.uid()));
create policy spaces_owner_insert on public.financial_spaces
  for insert to authenticated with check (owner_user_id = (select auth.uid()));
create policy spaces_owner_update on public.financial_spaces
  for update to authenticated using (owner_user_id = (select auth.uid()))
  with check (owner_user_id = (select auth.uid()));

create policy memberships_owner_read on public.memberships
  for select to authenticated using (user_id = (select auth.uid()) and exists (
    select 1 from public.financial_spaces s where s.id = space_id and s.owner_user_id = (select auth.uid())
  ));

create policy accounts_owner_select on public.accounts
  for select to authenticated using (exists (
    select 1 from public.financial_spaces s where s.id = space_id and s.owner_user_id = (select auth.uid())
  ));
create policy accounts_owner_insert on public.accounts
  for insert to authenticated with check (exists (
    select 1 from public.financial_spaces s where s.id = space_id and s.owner_user_id = (select auth.uid())
  ));
create policy accounts_owner_update on public.accounts
  for update to authenticated using (exists (
    select 1 from public.financial_spaces s where s.id = space_id and s.owner_user_id = (select auth.uid())
  )) with check (exists (
    select 1 from public.financial_spaces s where s.id = space_id and s.owner_user_id = (select auth.uid())
  ));

create policy journal_entries_owner_read on public.journal_entries
  for select to authenticated using (exists (
    select 1 from public.financial_spaces s where s.id = space_id and s.owner_user_id = (select auth.uid())
  ));
create policy journal_lines_owner_read on public.journal_lines
  for select to authenticated using (exists (
    select 1 from public.financial_spaces s where s.id = space_id and s.owner_user_id = (select auth.uid())
  ));

-- Explicit privileges: clients can manage their own spaces/accounts but never insert journal directly.
revoke all on public.financial_spaces, public.memberships, public.accounts,
  public.journal_entries, public.journal_lines from public, anon, authenticated;
grant select, insert, update on public.financial_spaces to authenticated;
grant select on public.memberships to authenticated;
grant select, insert, update on public.accounts to authenticated;
grant select on public.journal_entries, public.journal_lines to authenticated;

-- SECURE, restricted public RPC because insert rights to journal tables must not be given to users.
-- GRANT is restricted to authenticated and OWNERSHIP is checked explicitly, even though
-- SECURITY DEFINER bypasses RLS. Never place the service role key in the browser.
create function public.post_financial_event(
  p_space_id uuid,
  p_kind text,
  p_debit_account_id uuid,
  p_credit_account_id uuid,
  p_amount_minor bigint,
  p_effective_on date,
  p_description text,
  p_idempotency_key text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_debit_kind text;
  v_credit_kind text;
  v_id uuid;
  v_existing_fingerprint text;
  v_fingerprint text;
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
  if p_amount_minor is null or p_amount_minor <= 0 or p_amount_minor > 900000000000000
     or p_effective_on is null or char_length(v_description) > 300
     or char_length(v_key) not between 1 and 120 then
    raise exception 'Parâmetros inválidos' using errcode = '22023';
  end if;
  if p_debit_account_id is null or p_credit_account_id is null
     or p_debit_account_id = p_credit_account_id then
    raise exception 'Contas inválidas ou idênticas' using errcode = '22023';
  end if;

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

  v_fingerprint := md5(jsonb_build_object(
    'kind',p_kind, 'debit',p_debit_account_id, 'credit',p_credit_account_id,
    'amount',p_amount_minor, 'date',p_effective_on,
    'description',v_description
  )::text);

  insert into public.journal_entries(space_id,kind,effective_on,description,
      idempotency_key,request_fingerprint,created_by)
  values(p_space_id,p_kind,p_effective_on,v_description,v_key,v_fingerprint,v_actor)
  on conflict (space_id, idempotency_key) do nothing returning id into v_id;

  if v_id is null then
    select id, request_fingerprint into v_id,v_existing_fingerprint
      from public.journal_entries where space_id=p_space_id and idempotency_key=v_key;
    if v_id is null or v_existing_fingerprint is distinct from v_fingerprint then
      raise exception 'Chave de idempotência reutilizada com parâmetros diferentes'
        using errcode = '23505';
    end if;
    return v_id;
  end if;

  insert into public.journal_lines(space_id,entry_id,account_id,amount_minor)
  values (p_space_id,v_id,p_debit_account_id,p_amount_minor),
         (p_space_id,v_id,p_credit_account_id,-p_amount_minor);
  return v_id;
end;
$$;
revoke all on function public.post_financial_event(uuid,text,uuid,uuid,bigint,date,text,text)
  from public, anon, authenticated;
grant execute on function public.post_financial_event(uuid,text,uuid,uuid,bigint,date,text,text)
  to authenticated;

-- Do not create a security-definer view: invoker access must respect journal/account RLS.
create view public.account_balances with (security_invoker = true) as
select a.id, a.space_id, a.name, a.kind, a.currency,
  case when a.kind in ('liability','income','equity')
    then -coalesce(sum(l.amount_minor::numeric), 0)
    else coalesce(sum(l.amount_minor::numeric), 0)
  end as balance_minor
from public.accounts a left join public.journal_lines l
  on l.account_id = a.id and l.space_id = a.space_id
 group by a.id, a.space_id, a.name, a.kind, a.currency;
revoke all on public.account_balances from public, anon, authenticated;
grant select on public.account_balances to authenticated;
