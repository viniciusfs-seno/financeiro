-- Muse: optional permissions per key, off by default and switched on by the person in Ajustes
-- (owner decision, 06/12/2026): create categories, and correct or undo the movements this key
-- created. Posting also warns about possible duplicates unless the assistant confirms.

alter table private.integration_clients
  add column can_create_categories boolean not null default false,
  add column can_correct_entries boolean not null default false;
update private.m5_export_catalog set shape_hash = (
  select md5(string_agg(attname||':'||format_type(atttypid,atttypmod), ',' order by attnum))
  from pg_attribute where attrelid = 'private.integration_clients'::regclass and attnum > 0 and not attisdropped)
where schema_name = 'private' and table_name = 'integration_clients';

-- Movements created through each key; only these can be corrected through the key.
create table private.integration_movements (
  client_id uuid not null references private.integration_clients(id) on delete cascade,
  space_id uuid not null,
  entry_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (client_id, entry_id),
  foreign key (space_id, entry_id) references public.journal_entries(space_id, id)
);
create index integration_movements_entry_idx on private.integration_movements (space_id, entry_id);
alter table private.integration_movements enable row level security;
revoke all on private.integration_movements from public, anon, authenticated, service_role;
create policy integration_movements_no_client_access on private.integration_movements
as restrictive for all to anon, authenticated, service_role
using (false) with check (false);
insert into private.m5_export_catalog
select 'private', 'integration_movements', md5(string_agg(attname||':'||format_type(atttypid,atttypmod), ',' order by attnum)), 'space_id', null
from pg_attribute where attrelid = 'private.integration_movements'::regclass and attnum > 0 and not attisdropped;

-- Active category of a type, matched ignoring case and accents.
create function private.integration_category(p_space uuid, p_kind text, p_name text) returns public.categories
language sql stable set search_path = '' as $$
  select k.* from public.categories k where k.space_id = p_space and k.kind = p_kind and k.archived_at is null
    and private.integration_norm(k.name) = private.integration_norm(p_name) order by k.created_at, k.id limit 1
$$;
create function private.integration_category_names(p_space uuid, p_kind text) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(k.name order by k.name), '[]') from public.categories k
  where k.space_id = p_space and k.kind = p_kind and k.archived_at is null
$$;

drop function public.integration_post_movement(text, text, text, text, date, text, text, text);
create function public.integration_post_movement(p_token_hash text, p_idempotency_key text, p_type text,
  p_amount_minor text, p_effective_on date, p_description text, p_category text, p_account text, p_confirm_duplicate boolean default false)
returns jsonb language plpgsql security definer set search_path = '' set statement_timeout = '8s' as $$
declare c private.integration_clients; v_account public.accounts; v_category public.categories; v_zone text; v_today date;
  v_date date; v_request uuid; v_result jsonb; v_entry public.journal_entries; v_detail text; v_similar jsonb;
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
  v_category := private.integration_category(c.space_id, p_type, p_category);
  if v_category.id is null then
    return jsonb_build_object('error', 'category_invalid', 'message', case when c.can_create_categories
        then 'Categoria não encontrada. Pergunte à pessoa se deve criá-la com POST /categories ou usar uma das válidas.'
        else 'Categoria inválida para este tipo de lançamento.' end,
      'valid', private.integration_category_names(c.space_id, p_type), 'can_create_category', c.can_create_categories); end if;
  select timezone into v_zone from public.financial_spaces where id = c.space_id;
  v_today := (statement_timestamp() at time zone v_zone)::date;
  v_date := coalesce(p_effective_on, v_today);
  if v_date > v_today then
    return jsonb_build_object('error', 'date_future', 'message', 'A data não pode ser futura.'); end if;
  v_request := case when p_idempotency_key is null then gen_random_uuid()
    else md5('muse:'||c.id::text||':'||p_idempotency_key)::uuid end;
  -- A retry with the same key must replay, not be flagged as a duplicate of itself.
  if not coalesce(p_confirm_duplicate, false) and not exists (select 1 from public.personal_operation_receipts r
      where r.space_id = c.space_id and r.operation = 'movement_post' and r.request_id = v_request) then
    v_similar := public.find_similar_personal_movements(p_type, v_account.id, p_amount_minor, v_date)->'items';
    if jsonb_array_length(v_similar) > 0 then
      return jsonb_build_object('error', 'possible_duplicate',
        'message', 'Já existe um lançamento parecido. Pergunte à pessoa se é outro lançamento e, se for, repita com "confirm_duplicate": true.',
        'similar', (select jsonb_agg(jsonb_build_object('id', s->>'id', 'date', s->>'effective_on', 'description', s->>'description',
          'amount_minor', s->>'amount_minor', 'category', s->>'category_name')) from jsonb_array_elements(v_similar) s)); end if;
  end if;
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
  insert into private.integration_movements (client_id, space_id, entry_id) values (c.id, c.space_id, v_entry.id)
    on conflict do nothing;
  return jsonb_build_object('status', case when (v_result->>'replayed')::boolean then 'replayed' else 'created' end,
    'id', v_entry.id, 'type', p_type, 'amount_minor', p_amount_minor, 'description', btrim(p_description),
    'category', v_category.name, 'account', v_account.name, 'date', v_date, 'created_at', v_entry.created_at);
end $$;

-- Bridge: create a category, only with the permission. An equal name (ignoring case and accents)
-- returns the existing category; an archived one is restored instead of duplicated.
create function public.integration_create_category(p_token_hash text, p_name text, p_type text) returns jsonb
language plpgsql security definer set search_path = '' set statement_timeout = '8s' as $$
declare c private.integration_clients; k public.categories; v_name text := btrim(p_name); v_detail text;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'INTEGRATION_SERVICE_ONLY' using errcode = '42501'; end if;
  c := private.integration_resolve(p_token_hash);
  if not c.can_create_categories then
    return jsonb_build_object('error', 'permission_denied', 'message', 'Esta chave não pode criar categorias. A pessoa pode permitir em Ajustes → Muse no WhatsApp.'); end if;
  if p_type is null or p_type not in ('income', 'expense') then
    return jsonb_build_object('error', 'type_invalid', 'message', 'Use "expense" para despesa ou "income" para receita.'); end if;
  if v_name is null or char_length(v_name) not between 1 and 60 then
    return jsonb_build_object('error', 'name_invalid', 'message', 'Informe um nome de 1 a 60 caracteres.'); end if;
  k := private.integration_category(c.space_id, p_type, v_name);
  if k.id is not null then return jsonb_build_object('status', 'existing', 'name', k.name, 'type', k.kind); end if;
  select * into k from public.categories where space_id = c.space_id and kind = p_type
    and private.integration_norm(name) = private.integration_norm(v_name) order by created_at, id limit 1;
  if k.id is not null then
    perform public.restore_personal_category(k.id);
    return jsonb_build_object('status', 'restored', 'name', k.name, 'type', k.kind); end if;
  begin
    perform public.create_personal_category(md5('muse-category:'||c.id::text||':'||p_type||':'||lower(v_name))::uuid, p_type, v_name);
  exception when sqlstate '23505' or sqlstate '22023' then
    get stacked diagnostics v_detail = pg_exception_detail;
    if v_detail in ('CATEGORY_EXISTS', 'IDEMPOTENCY_CONFLICT', 'INVALID_INPUT') then
      return jsonb_build_object('error', 'name_invalid', 'message', 'Não foi possível criar esta categoria com esse nome.'); end if;
    raise;
  end;
  return jsonb_build_object('status', 'created', 'name', v_name, 'type', p_type);
end $$;

-- Bridge: correct or undo a movement created by this key, through the correction writer:
-- the original is kept and neutralised, and the replacement (if any) is a new movement.
create function public.integration_correct_movement(p_token_hash text, p_entry_id uuid, p_idempotency_key text, p_undo boolean,
  p_amount_minor text, p_description text, p_category text, p_effective_on date, p_account text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' set statement_timeout = '8s' as $$
declare c private.integration_clients; f public.personal_movement_facts; v_account uuid; v_category uuid; v_amount text;
  v_date date; v_description text; v_reason text; v_replacement jsonb; v_result jsonb; v_detail text; v_zone text;
  a public.accounts; k public.categories;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'INTEGRATION_SERVICE_ONLY' using errcode = '42501'; end if;
  c := private.integration_resolve(p_token_hash);
  if not c.can_correct_entries then
    return jsonb_build_object('error', 'permission_denied', 'message', 'Esta chave não pode corrigir lançamentos. A pessoa pode permitir em Ajustes → Muse no WhatsApp.'); end if;
  if p_idempotency_key is not null and (char_length(p_idempotency_key) not between 1 and 200 or p_idempotency_key ~ '[[:cntrl:]]') then
    return jsonb_build_object('error', 'idempotency_key_invalid', 'message', 'Idempotency-Key deve ter de 1 a 200 caracteres.'); end if;
  if p_entry_id is null or not exists (select 1 from private.integration_movements m where m.client_id = c.id and m.entry_id = p_entry_id) then
    return jsonb_build_object('error', 'not_found', 'message', 'Só é possível corrigir lançamentos criados por esta chave.'); end if;
  select * into f from public.personal_movement_facts where space_id = c.space_id and id = p_entry_id;
  v_reason := coalesce(nullif(btrim(coalesce(p_reason, '')), ''), case when p_undo then 'Desfeito pelo Muse' else 'Corrigido pelo Muse' end);
  if char_length(v_reason) > 300 then
    return jsonb_build_object('error', 'reason_invalid', 'message', 'O motivo deve ter até 300 caracteres.'); end if;
  if not coalesce(p_undo, false) then
    select (l->>'account_id')::uuid into v_account from jsonb_array_elements(f.lines) l where l->>'account_kind' = 'asset' limit 1;
    if nullif(btrim(coalesce(p_account, '')), '') is not null then
      select * into a from private.integration_accounts(c.space_id) x
        where private.integration_norm(x.name) = private.integration_norm(p_account) order by x.created_at, x.id limit 1;
      if a.id is null then
        return jsonb_build_object('error', 'account_invalid', 'message', 'Conta inválida ou arquivada.',
          'valid', (select coalesce(jsonb_agg(x.name order by x.name), '[]') from private.integration_accounts(c.space_id) x)); end if;
      v_account := a.id;
    end if;
    v_category := f.category_id;
    if nullif(btrim(coalesce(p_category, '')), '') is not null then
      k := private.integration_category(c.space_id, f.kind, p_category);
      if k.id is null then
        return jsonb_build_object('error', 'category_invalid', 'message', 'Categoria inválida para este tipo de lançamento.',
          'valid', private.integration_category_names(c.space_id, f.kind)); end if;
      v_category := k.id;
    end if;
    if p_amount_minor is not null and p_amount_minor !~ '^[1-9][0-9]{0,13}$' then
      return jsonb_build_object('error', 'amount_invalid', 'message', 'Informe um valor maior que zero, com até 2 casas decimais.'); end if;
    v_amount := coalesce(p_amount_minor, f.amount_minor);
    if p_description is not null and char_length(btrim(p_description)) not between 1 and 200 then
      return jsonb_build_object('error', 'description_invalid', 'message', 'Informe uma descrição de 1 a 200 caracteres.'); end if;
    v_description := coalesce(btrim(p_description), f.description);
    select timezone into v_zone from public.financial_spaces where id = c.space_id;
    v_date := coalesce(p_effective_on, f.effective_on);
    if v_date > (statement_timestamp() at time zone v_zone)::date then
      return jsonb_build_object('error', 'date_future', 'message', 'A data não pode ser futura.'); end if;
    if v_amount = f.amount_minor and v_description = f.description and v_date = f.effective_on
      and v_account is not distinct from (select (l->>'account_id')::uuid from jsonb_array_elements(f.lines) l where l->>'account_kind' = 'asset' limit 1)
      and v_category is not distinct from f.category_id then
      return jsonb_build_object('error', 'nothing_to_change', 'message', 'Informe pelo menos um campo diferente do lançamento atual.'); end if;
    v_replacement := jsonb_build_object('version', 1, 'kind', f.kind, 'account_id', v_account, 'destination_account_id', null,
      'amount_minor', v_amount, 'effective_on', v_date::text, 'description', v_description, 'category_id', v_category);
  end if;
  begin
    v_result := public.correct_personal_movement(case when p_idempotency_key is null then gen_random_uuid()
        else md5('muse-correct:'||c.id::text||':'||p_idempotency_key)::uuid end, p_entry_id, v_reason, v_replacement);
  exception when sqlstate '23505' or sqlstate '22023' or sqlstate '55000' then
    get stacked diagnostics v_detail = pg_exception_detail;
    if v_detail = 'IDEMPOTENCY_CONFLICT' then
      return jsonb_build_object('error', 'idempotency_conflict', 'message', 'Esta Idempotency-Key já foi usada com outros dados.'); end if;
    if v_detail = 'ALREADY_CORRECTED' then
      return jsonb_build_object('error', 'already_corrected', 'message', 'Este lançamento já foi corrigido ou desfeito.'); end if;
    if v_detail in ('INVALID_INPUT', 'RESOURCE_NOT_AVAILABLE') then
      return jsonb_build_object('error', 'invalid_input', 'message', 'Correção recusada pelas regras do Financeiro.'); end if;
    raise;
  end;
  if v_result->>'replacement_entry_id' is not null then
    insert into private.integration_movements (client_id, space_id, entry_id)
      values (c.id, c.space_id, (v_result->>'replacement_entry_id')::uuid) on conflict do nothing;
  end if;
  return jsonb_build_object('status', case when (v_result->>'replayed')::boolean then 'replayed' else 'created' end,
    'original_id', p_entry_id, 'replacement_id', v_result->>'replacement_entry_id', 'undone', coalesce(p_undo, false));
end $$;

create or replace function public.integration_catalog(p_token_hash text) returns jsonb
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
    'read_movements', c.can_read_movements,
    'permissions', jsonb_build_object('create_categories', c.can_create_categories, 'correct_entries', c.can_correct_entries,
      'read_movements', c.can_read_movements));
end $$;

create or replace function public.list_integration_clients() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_space uuid; v_actor uuid := auth.uid();
begin
  v_space := private.personal_operation_space();
  return jsonb_build_object('version', 1, 'space_id', v_space, 'items', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'label', c.label, 'provider', c.provider, 'default_account_id', c.default_account_id,
      'default_account_name', a.name, 'can_read_movements', c.can_read_movements, 'read_enabled_at', c.read_enabled_at,
      'read_terms_version', c.read_terms_version, 'can_create_categories', c.can_create_categories,
      'can_correct_entries', c.can_correct_entries, 'created_at', c.created_at, 'last_used_at', c.last_used_at,
      'revoked_at', c.revoked_at) order by c.revoked_at nulls first, c.created_at desc), '[]')
    from private.integration_clients c join public.accounts a on a.space_id = c.space_id and a.id = c.default_account_id
    where c.user_id = v_actor and c.space_id = v_space));
end $$;

create function public.set_integration_client_permissions(p_client_id uuid, p_create_categories boolean, p_correct_entries boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_space uuid; v_actor uuid := auth.uid(); c private.integration_clients;
begin
  v_space := private.personal_operation_space();
  if p_create_categories is null or p_correct_entries is null then
    raise exception 'Parâmetros inválidos' using errcode = '22023', detail = 'INVALID_INPUT'; end if;
  update private.integration_clients set can_create_categories = p_create_categories, can_correct_entries = p_correct_entries
    where id = p_client_id and user_id = v_actor and space_id = v_space and revoked_at is null returning * into c;
  if not found then raise exception 'Chave indisponível' using errcode = '22023', detail = 'RESOURCE_NOT_AVAILABLE'; end if;
  return jsonb_build_object('version', 1, 'client_id', c.id, 'can_create_categories', c.can_create_categories,
    'can_correct_entries', c.can_correct_entries);
end $$;

revoke all on function private.integration_category(uuid, text, text), private.integration_category_names(uuid, text)
  from public, anon, authenticated, service_role;
revoke all on function public.integration_post_movement(text, text, text, text, date, text, text, text, boolean),
  public.integration_create_category(text, text, text),
  public.integration_correct_movement(text, uuid, text, boolean, text, text, text, date, text, text),
  public.set_integration_client_permissions(uuid, boolean, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.integration_post_movement(text, text, text, text, date, text, text, text, boolean),
  public.integration_create_category(text, text, text),
  public.integration_correct_movement(text, uuid, text, boolean, text, text, text, date, text, text) to service_role;
grant execute on function public.set_integration_client_permissions(uuid, boolean, boolean) to authenticated;

-- The request gate admits the service role only on named RPCs; add the two new bridge RPCs.
do $$
declare d text := pg_get_functiondef('public.m5_request_gate()'::regprocedure);
  old_text text := $s$'/rpc/integration_list_movements') then return; end if;$s$;
begin
  if strpos(d, old_text) = 0 then raise exception 'm5_request_gate: trecho não encontrado'; end if;
  execute replace(d, old_text, $s$'/rpc/integration_list_movements','/rpc/integration_create_category','/rpc/integration_correct_movement') then return; end if;$s$);
end $$;
