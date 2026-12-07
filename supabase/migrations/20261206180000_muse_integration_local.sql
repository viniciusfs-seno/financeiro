-- Muse (WhatsApp) integration, local foundation only: no hosted endpoint, no third party enabled.
-- A person creates a revocable key bound to their personal space and a default account.
-- The Edge Function muse-api presents only the key's SHA-256. The service functions below
-- resolve it, apply the same pilot access rules as public.m5_request_gate, and call the
-- existing writer public.post_personal_movement as that person. No writer is changed.
-- Reading movements is off by default and needs an explicit, versioned acknowledgement.

create table private.integration_clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  space_id uuid not null references public.financial_spaces(id) on delete cascade,
  request_id uuid not null,
  provider text not null default 'muse' check (provider = 'muse'),
  label text not null check (label = btrim(label) and char_length(label) between 1 and 60),
  default_account_id uuid not null,
  can_read_movements boolean not null default false,
  read_enabled_at timestamptz,
  read_terms_version text,
  created_at timestamptz not null default clock_timestamp(),
  last_used_at timestamptz,
  revoked_at timestamptz,
  unique (user_id, request_id),
  foreign key (space_id, default_account_id) references public.accounts(space_id, id),
  check (can_read_movements = (read_enabled_at is not null) and can_read_movements = (read_terms_version is not null))
);
-- The secret's hash lives apart from the exported metadata and is never exported.
create table private.integration_secrets (
  client_id uuid primary key references private.integration_clients(id) on delete cascade,
  token_hash bytea not null unique check (octet_length(token_hash) = 32)
);
alter table private.integration_clients enable row level security;
alter table private.integration_secrets enable row level security;
revoke all on private.integration_clients, private.integration_secrets from public, anon, authenticated, service_role;

insert into private.m5_export_catalog
select 'private', 'integration_clients', md5(string_agg(attname||':'||format_type(atttypid,atttypmod), ',' order by attnum)), 'user_id', null
from pg_attribute where attrelid = 'private.integration_clients'::regclass and attnum > 0 and not attisdropped;
insert into private.m5_export_catalog
select 'private', 'integration_secrets', md5(string_agg(attname||':'||format_type(atttypid,atttypmod), ',' order by attnum)), null,
  'Integration key hash; credential material is never exported. Key metadata is exported from integration_clients'
from pg_attribute where attrelid = 'private.integration_secrets'::regclass and attnum > 0 and not attisdropped;

-- Accent- and case-insensitive name matching for category and account names sent by the assistant.
create function private.integration_norm(p_value text) returns text
language sql immutable set search_path = '' as $$
  select lower(translate(btrim(coalesce(p_value, '')),
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
    'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'))
$$;

-- Same decision as public.m5_request_gate for a person without a session: the key never
-- outlives a revoked, suspended, unadmitted or provisional-password account.
create function private.integration_actor_allowed(p_user uuid) returns boolean
language plpgsql stable set search_path = '' as $$
declare control private.m5_pilot_control; p private.m5_participants; setup private.m5_initial_passwords;
begin
  if not exists (select 1 from auth.users where id = p_user and not is_anonymous and deleted_at is null
      and (banned_until is null or banned_until <= statement_timestamp())) then return false; end if;
  select * into setup from private.m5_initial_passwords where user_id = p_user;
  if found and setup.rotated_at is null then return false; end if;
  select * into control from private.m5_pilot_control where singleton;
  select * into p from private.m5_participants where user_id = p_user;
  if p.state = 'revoked' then return false; end if;
  if not coalesce(control.enabled, false) and p.user_id is null then return true; end if;
  if control.suspended then return false; end if;
  return coalesce(p.state = 'active', false);
end $$;

-- The asset accounts a person can name. Technical accounts are never money the person holds.
create function private.integration_accounts(p_space uuid) returns setof public.accounts
language sql stable set search_path = '' as $$
  select a.* from public.accounts a
  where a.space_id = p_space and a.kind = 'asset' and a.archived_at is null
    and not exists (select 1 from public.technical_accounts t where t.account_id = a.id)
$$;

-- Resolves a key and acts as its owner for the rest of the transaction.
create function private.integration_resolve(p_token_hash text) returns private.integration_clients
language plpgsql set search_path = '' as $$
declare c private.integration_clients;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'INTEGRATION_UNAUTHORIZED' using errcode = '28000'; end if;
  select k.* into c from private.integration_secrets s join private.integration_clients k on k.id = s.client_id
    where s.token_hash = decode(p_token_hash, 'hex') and k.revoked_at is null;
  if not found then raise exception 'INTEGRATION_UNAUTHORIZED' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock_shared(hashtextextended('m5:access:'||c.user_id::text, 0));
  if not private.integration_actor_allowed(c.user_id) then
    raise exception 'INTEGRATION_ACCESS_DENIED' using errcode = '42501'; end if;
  perform set_config('request.jwt.claim.sub', c.user_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', c.user_id, 'role', 'authenticated',
    'integration_client_id', c.id)::text, true);
  if (public.get_personal_onboarding_context()->>'space_id') is distinct from c.space_id::text then
    raise exception 'INTEGRATION_ACCESS_DENIED' using errcode = '42501'; end if;
  update private.integration_clients set last_used_at = clock_timestamp() where id = c.id;
  return c;
end $$;

-- Bridge: create one income or expense. Validation errors come back as {error, message, valid}
-- with nothing written; the edge maps them to HTTP status codes.
create function public.integration_post_movement(p_token_hash text, p_idempotency_key text, p_type text,
  p_amount_minor text, p_effective_on date, p_description text, p_category text, p_account text)
returns jsonb language plpgsql security definer set search_path = '' set statement_timeout = '8s' as $$
declare c private.integration_clients; v_account public.accounts; v_category public.categories; v_zone text; v_today date;
  v_date date; v_request uuid; v_result jsonb; v_entry public.journal_entries; v_detail text;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'INTEGRATION_SERVICE_ONLY' using errcode = '42501'; end if;
  c := private.integration_resolve(p_token_hash);
  if p_type is null or p_type not in ('income', 'expense') then
    return jsonb_build_object('error', 'type_invalid', 'message', 'Use "expense" para despesa ou "income" para receita.'); end if;
  if p_amount_minor is null or p_amount_minor !~ '^[1-9][0-9]{0,13}$' then
    return jsonb_build_object('error', 'amount_invalid', 'message', 'Informe um valor maior que zero, com até 2 casas decimais.'); end if;
  if p_description is null or char_length(btrim(p_description)) not between 1 and 200 then
    return jsonb_build_object('error', 'description_invalid', 'message', 'Informe uma descrição de 1 a 200 caracteres.'); end if;
  if p_idempotency_key is not null and (char_length(p_idempotency_key) not between 1 and 200 or p_idempotency_key ~ '[[:cntrl:]]') then
    return jsonb_build_object('error', 'idempotency_key_invalid', 'message', 'Idempotency-Key deve ter de 1 a 200 caracteres.'); end if;
  if nullif(btrim(coalesce(p_account, '')), '') is null then
    select * into v_account from private.integration_accounts(c.space_id) a where a.id = c.default_account_id;
  else
    select * into v_account from private.integration_accounts(c.space_id) a
      where private.integration_norm(a.name) = private.integration_norm(p_account) order by a.created_at, a.id limit 1;
  end if;
  if v_account.id is null then
    return jsonb_build_object('error', 'account_invalid', 'message', 'Conta inválida ou arquivada.',
      'valid', (select coalesce(jsonb_agg(a.name order by a.name), '[]') from private.integration_accounts(c.space_id) a)); end if;
  select * into v_category from public.categories k where k.space_id = c.space_id and k.kind = p_type and k.archived_at is null
    and private.integration_norm(k.name) = private.integration_norm(p_category) order by k.created_at, k.id limit 1;
  if v_category.id is null then
    return jsonb_build_object('error', 'category_invalid', 'message', 'Categoria inválida para este tipo de lançamento.',
      'valid', (select coalesce(jsonb_agg(k.name order by k.name), '[]') from public.categories k
        where k.space_id = c.space_id and k.kind = p_type and k.archived_at is null)); end if;
  select timezone into v_zone from public.financial_spaces where id = c.space_id;
  v_today := (statement_timestamp() at time zone v_zone)::date;
  v_date := coalesce(p_effective_on, v_today);
  if v_date > v_today then
    return jsonb_build_object('error', 'date_future', 'message', 'A data não pode ser futura.'); end if;
  v_request := case when p_idempotency_key is null then gen_random_uuid()
    else md5('muse:'||c.id::text||':'||p_idempotency_key)::uuid end;
  begin
    v_result := public.post_personal_movement(v_request, p_type, v_account.id, null, p_amount_minor, v_date,
      btrim(p_description), v_category.id);
  exception when sqlstate '23505' or sqlstate '22023' then
    get stacked diagnostics v_detail = pg_exception_detail;
    if v_detail = 'IDEMPOTENCY_CONFLICT' then
      return jsonb_build_object('error', 'idempotency_conflict', 'message', 'Esta Idempotency-Key já foi usada com outros dados.'); end if;
    if v_detail in ('INVALID_INPUT', 'RESOURCE_NOT_AVAILABLE') then
      return jsonb_build_object('error', 'invalid_input', 'message', 'Lançamento recusado pelas regras do Financeiro.'); end if;
    raise;
  end;
  select * into v_entry from public.journal_entries where id = (v_result->>'entry_id')::uuid;
  return jsonb_build_object('status', case when (v_result->>'replayed')::boolean then 'replayed' else 'created' end,
    'id', v_entry.id, 'type', p_type, 'amount_minor', p_amount_minor, 'description', btrim(p_description),
    'category', v_category.name, 'account', v_account.name, 'date', v_date, 'created_at', v_entry.created_at);
end $$;

-- Bridge: names the assistant may use. No amounts, balances or movements.
create function public.integration_catalog(p_token_hash text) returns jsonb
language plpgsql security definer set search_path = '' set statement_timeout = '8s' as $$
declare c private.integration_clients;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'INTEGRATION_SERVICE_ONLY' using errcode = '42501'; end if;
  c := private.integration_resolve(p_token_hash);
  return jsonb_build_object(
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('name', k.name, 'type', k.kind) order by k.kind, k.name), '[]')
      from public.categories k where k.space_id = c.space_id and k.archived_at is null),
    'accounts', (select coalesce(jsonb_agg(jsonb_build_object('name', a.name, 'default', a.id = c.default_account_id) order by a.name), '[]')
      from private.integration_accounts(c.space_id) a),
    'timezone', (select timezone from public.financial_spaces where id = c.space_id),
    'read_movements', c.can_read_movements);
end $$;

-- Bridge: movements in a period, only when the person enabled reading for this key.
create function public.integration_list_movements(p_token_hash text, p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path = '' set statement_timeout = '8s' as $$
declare c private.integration_clients; v_page jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'INTEGRATION_SERVICE_ONLY' using errcode = '42501'; end if;
  c := private.integration_resolve(p_token_hash);
  if not c.can_read_movements then
    return jsonb_build_object('error', 'reading_disabled', 'message', 'A leitura de lançamentos está desligada para esta chave.'); end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 92 then
    return jsonb_build_object('error', 'range_invalid', 'message', 'Informe from e to, com no máximo 93 dias.'); end if;
  v_page := public.list_personal_movements(p_from, p_to, null, null, null, false, null, 100, null);
  return jsonb_build_object('items', (select coalesce(jsonb_agg(jsonb_build_object('id', i->>'id', 'date', i->>'effective_on',
      'type', i->>'kind', 'amount_minor', i->>'amount_minor', 'description', i->>'description', 'category', i->>'category_name')), '[]')
      from jsonb_array_elements(v_page->'items') i),
    'truncated', coalesce(v_page->'next_cursor', 'null'::jsonb) <> 'null'::jsonb);
end $$;

-- Person-facing: create a key. The raw key is returned once and only its hash is stored.
create function public.create_integration_client(p_request_id uuid, p_label text, p_default_account_id uuid) returns jsonb
language plpgsql security definer set search_path = '' set statement_timeout = '8s' as $$
declare v_space uuid; v_actor uuid := auth.uid(); c private.integration_clients; v_token text;
begin
  v_space := private.personal_operation_space();
  if p_request_id is null or p_label is null or char_length(btrim(p_label)) not between 1 and 60 or p_default_account_id is null then
    raise exception 'Parâmetros inválidos' using errcode = '22023', detail = 'INVALID_INPUT'; end if;
  perform pg_advisory_xact_lock(hashtextextended('integration:'||v_actor::text, 0));
  select * into c from private.integration_clients where user_id = v_actor and request_id = p_request_id;
  if found then return jsonb_build_object('version', 1, 'client_id', c.id, 'token', null, 'replayed', true); end if;
  if not exists (select 1 from private.integration_accounts(v_space) a where a.id = p_default_account_id) then
    raise exception 'Conta indisponível' using errcode = '22023', detail = 'RESOURCE_NOT_AVAILABLE'; end if;
  if (select count(*) from private.integration_clients where user_id = v_actor and revoked_at is null) >= 3 then
    raise exception 'Limite de chaves ativas' using errcode = '22023', detail = 'INTEGRATION_LIMIT'; end if;
  v_token := 'fin_muse_'||encode(extensions.gen_random_bytes(32), 'hex');
  insert into private.integration_clients(user_id, space_id, request_id, label, default_account_id)
    values (v_actor, v_space, p_request_id, btrim(p_label), p_default_account_id) returning * into c;
  insert into private.integration_secrets values (c.id, sha256(convert_to(v_token, 'UTF8')));
  perform set_config('response.headers', '[{"Cache-Control":"no-store, private"},{"Pragma":"no-cache"}]', true);
  return jsonb_build_object('version', 1, 'client_id', c.id, 'token', v_token, 'replayed', false);
end $$;

create function public.list_integration_clients() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_space uuid; v_actor uuid := auth.uid();
begin
  v_space := private.personal_operation_space();
  return jsonb_build_object('version', 1, 'space_id', v_space, 'items', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'label', c.label, 'provider', c.provider, 'default_account_id', c.default_account_id,
      'default_account_name', a.name, 'can_read_movements', c.can_read_movements, 'read_enabled_at', c.read_enabled_at,
      'read_terms_version', c.read_terms_version, 'created_at', c.created_at, 'last_used_at', c.last_used_at,
      'revoked_at', c.revoked_at) order by c.revoked_at nulls first, c.created_at desc), '[]')
    from private.integration_clients c join public.accounts a on a.space_id = c.space_id and a.id = c.default_account_id
    where c.user_id = v_actor and c.space_id = v_space));
end $$;

create function public.revoke_integration_client(p_client_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_space uuid; v_actor uuid := auth.uid(); c private.integration_clients;
begin
  v_space := private.personal_operation_space();
  update private.integration_clients set revoked_at = coalesce(revoked_at, clock_timestamp()),
      can_read_movements = false, read_enabled_at = null, read_terms_version = null
    where id = p_client_id and user_id = v_actor and space_id = v_space returning * into c;
  if not found then raise exception 'Chave indisponível' using errcode = '22023', detail = 'RESOURCE_NOT_AVAILABLE'; end if;
  return jsonb_build_object('version', 1, 'client_id', c.id, 'revoked_at', c.revoked_at);
end $$;

-- Enabling reading records which explanation the person accepted ('leitura-v1').
create function public.set_integration_client_reading(p_client_id uuid, p_enabled boolean, p_terms_version text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_space uuid; v_actor uuid := auth.uid(); c private.integration_clients;
begin
  v_space := private.personal_operation_space();
  if p_enabled is null or (p_enabled and p_terms_version is distinct from 'leitura-v1') then
    raise exception 'Parâmetros inválidos' using errcode = '22023', detail = 'INVALID_INPUT'; end if;
  update private.integration_clients set can_read_movements = p_enabled,
      read_enabled_at = case when p_enabled then coalesce(read_enabled_at, clock_timestamp()) end,
      read_terms_version = case when p_enabled then p_terms_version end
    where id = p_client_id and user_id = v_actor and space_id = v_space and revoked_at is null returning * into c;
  if not found then raise exception 'Chave indisponível' using errcode = '22023', detail = 'RESOURCE_NOT_AVAILABLE'; end if;
  return jsonb_build_object('version', 1, 'client_id', c.id, 'can_read_movements', c.can_read_movements,
    'read_enabled_at', c.read_enabled_at);
end $$;

revoke all on function private.integration_norm(text), private.integration_actor_allowed(uuid),
  private.integration_accounts(uuid), private.integration_resolve(text) from public, anon, authenticated, service_role;
revoke all on function public.integration_post_movement(text, text, text, text, date, text, text, text),
  public.integration_catalog(text), public.integration_list_movements(text, date, date),
  public.create_integration_client(uuid, text, uuid), public.list_integration_clients(),
  public.revoke_integration_client(uuid), public.set_integration_client_reading(uuid, boolean, text)
  from public, anon, authenticated, service_role;
grant execute on function public.integration_post_movement(text, text, text, text, date, text, text, text),
  public.integration_catalog(text), public.integration_list_movements(text, date, date) to service_role;
grant execute on function public.create_integration_client(uuid, text, uuid), public.list_integration_clients(),
  public.revoke_integration_client(uuid), public.set_integration_client_reading(uuid, boolean, text) to authenticated;

-- The request gate admits the service role only on its named RPCs; add the three bridge RPCs.
do $$
declare d text := pg_get_functiondef('public.m5_request_gate()'::regprocedure);
  old_text text := $s$if request_path='/rpc/manage_pilot_password_link' then return; end if;$s$;
begin
  if strpos(d, old_text) = 0 then raise exception 'm5_request_gate: trecho não encontrado'; end if;
  execute replace(d, old_text, $s$if request_path in ('/rpc/manage_pilot_password_link','/rpc/integration_post_movement','/rpc/integration_catalog','/rpc/integration_list_movements') then return; end if;$s$);
end $$;
