-- S1-B: additive personal bootstrap. S0 financial signatures remain unchanged.
create table public.personal_space_bootstraps (
  user_id uuid primary key references auth.users(id),
  space_id uuid not null unique,
  first_asset_account_id uuid not null,
  opening_entry_id uuid,
  request_id uuid not null,
  request_payload jsonb not null check (jsonb_typeof(request_payload) = 'object'),
  contract_version integer not null default 1 check (contract_version = 1),
  completed_at timestamptz not null default now(),
  foreign key (space_id,user_id) references public.financial_spaces(id,owner_user_id),
  foreign key (space_id,first_asset_account_id) references public.accounts(space_id,id),
  foreign key (space_id,opening_entry_id) references public.journal_entries(space_id,id)
);
create index personal_bootstraps_asset_idx on public.personal_space_bootstraps(space_id,first_asset_account_id);
create index personal_bootstraps_space_user_idx on public.personal_space_bootstraps(space_id,user_id);
create index personal_bootstraps_entry_idx on public.personal_space_bootstraps(space_id,opening_entry_id);
create table public.technical_accounts (
  space_id uuid not null references public.personal_space_bootstraps(space_id) deferrable initially deferred,
  purpose text not null check (purpose in ('opening_equity','general_income','general_expense')),
  account_id uuid not null unique,
  primary key (space_id,purpose),
  foreign key (space_id,account_id) references public.accounts(space_id,id)
);
create index technical_accounts_space_account_idx on public.technical_accounts(space_id,account_id);
alter table public.personal_space_bootstraps enable row level security;
alter table public.technical_accounts enable row level security;
revoke all on public.personal_space_bootstraps, public.technical_accounts from public,anon,authenticated;
grant select on public.personal_space_bootstraps, public.technical_accounts to authenticated;
create policy bootstrap_owner_read on public.personal_space_bootstraps for select to authenticated
using (user_id = (select auth.uid()) and exists (select 1 from public.financial_spaces s
  where s.id = space_id and s.owner_user_id = (select auth.uid())));
create policy technical_owner_read on public.technical_accounts for select to authenticated
using (exists (select 1 from public.financial_spaces s where s.id = space_id
  and s.owner_user_id = (select auth.uid())));

-- Authenticate client inserts BEFORE locking so A cannot lock B by forging owner.
-- Trusted administrative fixtures keep S0's direct INSERT behavior.
create function private.serialize_space_creation() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_setting('role') = 'authenticated' and
     (auth.uid() is null or auth.uid() is distinct from new.owner_user_id) then
    raise exception 'Espaço não autorizado' using errcode='42501', detail='NOT_AUTHORIZED';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'financeiro:owner-bootstrap:' || new.owner_user_id::text,0));
  return new;
end;
$$;
create trigger financial_spaces_creation_lock before insert on public.financial_spaces
for each row execute function private.serialize_space_creation();

create function private.deny_bootstrap_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Provisionamento concluído é imutável' using errcode='23514', detail='BOOTSTRAP_INTEGRITY_ERROR';
end;
$$;
create trigger bootstrap_immutable before update or delete on public.personal_space_bootstraps
for each row execute function private.deny_bootstrap_mutation();
create trigger technical_mapping_immutable before update or delete on public.technical_accounts
for each row execute function private.deny_bootstrap_mutation();

create function private.guard_technical_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.technical_accounts t where t.account_id=old.id) then
    if tg_op='DELETE' then
      raise exception 'Conta técnica protegida' using errcode='23514', detail='TECHNICAL_ACCOUNT_PROTECTED';
    end if;
    if new.name is distinct from old.name or new.archived_at is distinct from old.archived_at then
      raise exception 'Conta técnica protegida' using errcode='23514', detail='TECHNICAL_ACCOUNT_PROTECTED';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
create trigger accounts_technical_guard before update or delete on public.accounts
for each row execute function private.guard_technical_account();

-- This validates original posting evidence, never a stored balance. It must see
-- the entire bootstrap even if a privileged transaction changes JWT at commit.
create function private.personal_bootstrap_valid(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare b public.personal_space_bootstraps; v_amount bigint; v_equity uuid;
begin
  select * into b from public.personal_space_bootstraps where user_id=p_user;
  if not found then return false; end if;
  if b.request_payload->>'opening_amount_minor' is null or
     (b.request_payload->>'opening_amount_minor') !~ '^(0|[1-9][0-9]{0,14})$' then return false; end if;
  v_amount := (b.request_payload->>'opening_amount_minor')::bigint;
  if v_amount>900000000000000 or b.request_payload->>'currency' is distinct from 'BRL'
     or b.request_payload->>'version' is distinct from '1'
     or not exists (select 1 from public.financial_spaces s where s.id=b.space_id and s.owner_user_id=p_user)
     or not exists (select 1 from public.memberships m where m.space_id=b.space_id and m.user_id=p_user and m.role='owner')
     or not exists (select 1 from public.accounts a where a.id=b.first_asset_account_id
       and a.space_id=b.space_id and a.kind='asset' and a.currency='BRL') then return false; end if;
  if (select count(*) from public.technical_accounts where space_id=b.space_id) <> 3
     or exists (select 1 from public.technical_accounts t join public.accounts a on a.id=t.account_id
       where t.space_id=b.space_id and (a.space_id<>b.space_id or a.currency<>'BRL' or a.archived_at is not null or
       a.kind <> case t.purpose when 'opening_equity' then 'equity' when 'general_income' then 'income' else 'expense' end))
     then return false; end if;
  if v_amount=0 then return b.opening_entry_id is null; end if;
  select account_id into v_equity from public.technical_accounts where space_id=b.space_id and purpose='opening_equity';
  return b.opening_entry_id is not null
    and exists (select 1 from public.journal_entries e where e.id=b.opening_entry_id
      and e.space_id=b.space_id and e.kind='opening' and e.created_by=p_user
      and e.effective_on::text=b.request_payload->>'opening_on'
      and e.idempotency_key='onboarding:v1:' || b.request_id::text)
    and (select count(*) from public.journal_lines where entry_id=b.opening_entry_id)=2
    and exists (select 1 from public.journal_lines where entry_id=b.opening_entry_id
      and account_id=b.first_asset_account_id and amount_minor=v_amount)
    and exists (select 1 from public.journal_lines where entry_id=b.opening_entry_id
      and account_id=v_equity and amount_minor=-v_amount);
end;
$$;
create function private.require_personal_bootstrap() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if tg_table_name='personal_space_bootstraps' then v_user:=new.user_id;
  else select user_id into v_user from public.personal_space_bootstraps where space_id=new.space_id; end if;
  if v_user is null or not private.personal_bootstrap_valid(v_user) then
    raise exception 'Provisionamento inconsistente' using errcode='23514', detail='BOOTSTRAP_INTEGRITY_ERROR';
  end if;
  return null;
end;
$$;
create constraint trigger bootstrap_complete after insert on public.personal_space_bootstraps
deferrable initially deferred for each row execute function private.require_personal_bootstrap();
create constraint trigger technical_mapping_complete after insert on public.technical_accounts
deferrable initially deferred for each row execute function private.require_personal_bootstrap();

create function public.complete_personal_onboarding(p_request_id uuid,p_space_name text,
  p_timezone text,p_account_name text,p_opening_amount_minor text,p_opening_on date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid:=auth.uid(); v_payload jsonb; b public.personal_space_bootstraps;
  v_space uuid; v_asset uuid; v_equity uuid; v_income uuid; v_expense uuid; v_entry uuid; v_amount bigint;
begin
  if v_actor is null then raise exception 'Autenticação obrigatória' using errcode='28000',detail='AUTH_REQUIRED'; end if;
  if p_request_id is null or p_space_name is null or char_length(btrim(p_space_name)) not between 1 and 100
    or p_account_name is null or char_length(btrim(p_account_name)) not between 1 and 100
    or p_timezone is null or char_length(p_timezone) not between 1 and 64
    or (position('/' in p_timezone)=0 and p_timezone<>'UTC')
    or p_opening_amount_minor is null or p_opening_amount_minor !~ '^(0|[1-9][0-9]{0,14})$'
    or p_opening_on is null or p_opening_on not between date '1900-01-01' and date '9999-12-31' then
    raise exception 'Parâmetros inválidos' using errcode='22023',detail='INVALID_INPUT';
  end if;
  v_amount:=p_opening_amount_minor::bigint;
  if v_amount>900000000000000 then raise exception 'Parâmetros inválidos' using errcode='22023',detail='INVALID_INPUT'; end if;
  v_payload:=jsonb_build_object('version',1,'space_name',btrim(p_space_name),'timezone',p_timezone,
    'account_name',btrim(p_account_name),'currency','BRL','opening_amount_minor',p_opening_amount_minor,'opening_on',p_opening_on::text);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:owner-bootstrap:' || v_actor::text,0));
  select * into b from public.personal_space_bootstraps where user_id=v_actor;
  if found then
    if b.request_id=p_request_id and b.request_payload is distinct from v_payload then
      raise exception 'Pedido divergente' using errcode='23505',detail='IDEMPOTENCY_CONFLICT';
    end if;
    if b.request_id<>p_request_id then
      raise exception 'Primeiro uso já concluído' using errcode='23505',detail='ONBOARDING_ALREADY_COMPLETED';
    end if;
    if not private.personal_bootstrap_valid(v_actor) then
      raise exception 'Provisionamento inconsistente' using errcode='23514',detail='BOOTSTRAP_INTEGRITY_ERROR';
    end if;
    return jsonb_build_object('version',1,'request_id',b.request_id,'space_id',b.space_id,
      'first_asset_account_id',b.first_asset_account_id,'opening_entry_id',b.opening_entry_id,'replayed',true);
  end if;
  if exists (select 1 from public.financial_spaces where owner_user_id=v_actor) then
    raise exception 'Espaço existente requer revisão' using errcode='55000',detail='LEGACY_SPACE_REVIEW_REQUIRED';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name=p_timezone) then
    raise exception 'Fuso inválido' using errcode='22023',detail='INVALID_INPUT';
  end if;
  if p_opening_on>(statement_timestamp() at time zone p_timezone)::date then
    raise exception 'Data futura não permitida' using errcode='22023',detail='INVALID_INPUT';
  end if;
  insert into public.financial_spaces(owner_user_id,name,timezone) values(v_actor,btrim(p_space_name),p_timezone) returning id into v_space;
  insert into public.accounts(space_id,kind,name) values(v_space,'equity','Patrimônio de abertura') returning id into v_equity;
  insert into public.accounts(space_id,kind,name) values(v_space,'income','Receitas gerais') returning id into v_income;
  insert into public.accounts(space_id,kind,name) values(v_space,'expense','Despesas gerais') returning id into v_expense;
  insert into public.technical_accounts(space_id,purpose,account_id) values
    (v_space,'opening_equity',v_equity),(v_space,'general_income',v_income),(v_space,'general_expense',v_expense);
  insert into public.accounts(space_id,kind,name) values(v_space,'asset',btrim(p_account_name)) returning id into v_asset;
  if v_amount>0 then
    v_entry:=public.post_financial_event(v_space,'opening',v_asset,v_equity,v_amount,p_opening_on,
      'Saldo inicial da conta manual','onboarding:v1:' || p_request_id::text);
  end if;
  insert into public.personal_space_bootstraps(user_id,space_id,first_asset_account_id,opening_entry_id,request_id,request_payload)
    values(v_actor,v_space,v_asset,v_entry,p_request_id,v_payload);
  if not private.personal_bootstrap_valid(v_actor) then
    raise exception 'Provisionamento inconsistente' using errcode='23514',detail='BOOTSTRAP_INTEGRITY_ERROR';
  end if;
  return jsonb_build_object('version',1,'request_id',p_request_id,'space_id',v_space,
    'first_asset_account_id',v_asset,'opening_entry_id',v_entry,'replayed',false);
end;
$$;

create function public.get_personal_onboarding_context() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare v_actor uuid:=auth.uid(); b public.personal_space_bootstraps;
begin
  if v_actor is null then raise exception 'Autenticação obrigatória' using errcode='28000',detail='AUTH_REQUIRED'; end if;
  select * into b from public.personal_space_bootstraps where user_id=v_actor;
  if not found then
    return jsonb_build_object('version',1,'state',case when exists (select 1 from public.financial_spaces
      where owner_user_id=v_actor) then 'legacy_review_required' else 'not_started' end);
  end if;
  if not exists (select 1 from public.financial_spaces where id=b.space_id and owner_user_id=v_actor)
    or not exists (select 1 from public.memberships where space_id=b.space_id and user_id=v_actor and role='owner')
    or not exists (select 1 from public.accounts where id=b.first_asset_account_id and space_id=b.space_id and kind='asset')
    or (select count(*) from public.technical_accounts where space_id=b.space_id)<>3
    or exists (select 1 from public.technical_accounts t join public.accounts a on a.id=t.account_id
      where t.space_id=b.space_id and (a.space_id<>b.space_id or a.archived_at is not null or
        a.kind<>case t.purpose when 'opening_equity' then 'equity' when 'general_income' then 'income' else 'expense' end)) then
    return jsonb_build_object('version',1,'state','integrity_error');
  end if;
  return jsonb_build_object('version',1,'state','ready','space_id',b.space_id,
    'first_asset_account_id',b.first_asset_account_id,'opening_entry_id',b.opening_entry_id);
end;
$$;

create function public.get_personal_account_snapshot() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare v_context jsonb; v_space uuid; v_name text; v_timezone text; v_as_of date;
  v_accounts jsonb; v_total numeric; v_opening jsonb;
begin
  v_context:=public.get_personal_onboarding_context();
  if v_context->>'state'<>'ready' then
    raise exception 'Primeiro uso indisponível' using errcode='55000',detail='CONTEXT_NOT_READY';
  end if;
  v_space:=(v_context->>'space_id')::uuid;
  select name,timezone into v_name,v_timezone from public.financial_spaces where id=v_space and owner_user_id=auth.uid();
  if v_timezone is null or (position('/' in v_timezone)=0 and v_timezone<>'UTC')
    or not exists (select 1 from pg_catalog.pg_timezone_names where name=v_timezone) then
    raise exception 'Fuso inválido' using errcode='22023',detail='INVALID_INPUT';
  end if;
  v_as_of:=(statement_timestamp() at time zone v_timezone)::date;
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'currency',s.currency,
      'balance_minor',s.balance_minor::text,'archived_at',a.archived_at) order by s.id),'[]'::jsonb),
    coalesce(sum(s.balance_minor),0) into v_accounts,v_total
    from public.account_balances_as_of(v_space,v_as_of) s join public.accounts a on a.id=s.id
    where s.kind='asset';
  -- Receipt is derived from the posted journal; zero has no posting receipt.
  select jsonb_build_object('id',e.id,'effective_on',e.effective_on,'amount_minor',l.amount_minor::text)
    into v_opening from public.personal_space_bootstraps b join public.journal_entries e on e.id=b.opening_entry_id
    join public.journal_lines l on l.entry_id=e.id and l.account_id=b.first_asset_account_id
    where b.user_id=auth.uid() and b.space_id=v_space;
  return jsonb_build_object('version',1,'space_id',v_space,'space_name',v_name,'timezone',v_timezone,
    'as_of',v_as_of,'accounts',v_accounts,'total_balance_minor',v_total::text,'opening',v_opening);
end;
$$;
revoke all on function public.complete_personal_onboarding(uuid,text,text,text,text,date) from public,anon,authenticated;
revoke all on function public.get_personal_onboarding_context() from public,anon,authenticated;
revoke all on function public.get_personal_account_snapshot() from public,anon,authenticated;
grant execute on function public.complete_personal_onboarding(uuid,text,text,text,text,date) to authenticated;
grant execute on function public.get_personal_onboarding_context() to authenticated;
grant execute on function public.get_personal_account_snapshot() to authenticated;
revoke all on all functions in schema private from public,anon,authenticated;
