-- Owner decisions of 06/12/2026: habits (streak, last month summary, first steps), an emoji per
-- category, and menu areas the person can hide. Presentation and reads only; no financial writer
-- changes. Written to be re-runnable by the upgrade test.

-- Emoji per category, changed only through set_personal_category_icon.
alter table public.categories add column if not exists icon text;
alter table public.categories drop constraint if exists categories_icon_check;
alter table public.categories add constraint categories_icon_check
  check (icon is null or (char_length(icon) between 1 and 8 and icon !~ '[[:alnum:][:space:]<>"''&]'));
update private.m5_export_catalog set shape_hash = (
  select md5(string_agg(attname||':'||format_type(atttypid,atttypmod), ',' order by attnum))
  from pg_attribute where attrelid = 'public.categories'::regclass and attnum > 0 and not attisdropped)
where schema_name = 'public' and table_name = 'categories';

-- One change at a time: archive, restore, rename, or icon. Restore, rename and icon only through
-- their functions, which mark the row for this transaction.
create or replace function private.guard_category() returns trigger
language plpgsql security definer set search_path='' as $$
declare marked boolean;
begin
  if tg_op='DELETE' then
    raise exception 'Categoria não pode ser excluída' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
  end if;
  if not exists(select 1 from public.financial_spaces where id=new.space_id and owner_user_id=new.created_by) then
    raise exception 'Autor inválido' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
  end if;
  if tg_op='INSERT' then return new; end if;
  marked := coalesce(current_setting('financeiro.category_edit', true), '') = new.id::text;
  if old.id is distinct from new.id or old.space_id is distinct from new.space_id
    or old.kind is distinct from new.kind or old.created_by is distinct from new.created_by
    or old.created_at is distinct from new.created_at
    or not ((old.archived_at is null and new.archived_at is not null and old.name = new.name and old.icon is not distinct from new.icon)
      or (marked and old.archived_at is not null and new.archived_at is null and old.name = new.name and old.icon is not distinct from new.icon)
      or (marked and old.archived_at is null and new.archived_at is null and old.name <> new.name and old.icon is not distinct from new.icon)
      or (marked and old.archived_at is null and new.archived_at is null and old.name = new.name and old.icon is distinct from new.icon)) then
    raise exception 'Alteração de categoria não permitida' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
  end if;
  return new;
end;
$$;

create or replace function public.set_personal_category_icon(p_category_id uuid, p_icon text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_space uuid; c public.categories; v_icon text := nullif(btrim(coalesce(p_icon, '')), '');
begin
  v_space := private.personal_operation_space();
  if p_category_id is null or (v_icon is not null and (char_length(v_icon) > 8 or v_icon ~ '[[:alnum:][:space:]<>"''&]')) then
    raise exception 'Parâmetros inválidos' using errcode = '22023', detail = 'INVALID_INPUT'; end if;
  select * into c from public.categories where space_id = v_space and id = p_category_id for update;
  if not found or c.archived_at is not null then
    raise exception 'Categoria indisponível' using errcode = '22023', detail = 'RESOURCE_NOT_AVAILABLE'; end if;
  if c.icon is not distinct from v_icon then
    return jsonb_build_object('version', 1, 'category_id', c.id, 'icon', c.icon, 'changed', false); end if;
  perform set_config('financeiro.category_edit', c.id::text, true);
  update public.categories set icon = v_icon where space_id = v_space and id = c.id;
  perform set_config('financeiro.category_edit', '', true);
  return jsonb_build_object('version', 1, 'category_id', c.id, 'icon', v_icon, 'changed', true);
end $$;

-- The category list now carries the icon; everything else is unchanged.
create or replace function public.list_personal_categories(p_kind text default null,p_include_archived boolean default false,
  p_limit integer default 30,p_cursor jsonb default null) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare ctx jsonb; sid uuid; filters jsonb; ck text; cn text; ci uuid; items jsonb; last_item jsonb; next_cursor jsonb;
begin
  ctx:=public.get_personal_onboarding_context();
  if ctx->>'state' is distinct from 'ready' then raise exception 'Contexto indisponível' using errcode='55000',detail='CONTEXT_NOT_READY'; end if;
  sid:=(ctx->>'space_id')::uuid;
  if p_limit is null or p_limit not between 1 and 100 or p_include_archived is null
    or (p_kind is not null and p_kind not in ('income','expense')) then
    raise exception 'Filtros inválidos' using errcode='22023',detail='INVALID_INPUT'; end if;
  filters:=jsonb_build_object('space_id',sid,'kind',p_kind,'include_archived',p_include_archived);
  if p_cursor is not null then
    begin
      if jsonb_typeof(p_cursor) is distinct from 'object' or p_cursor->>'version' is distinct from '1'
        or p_cursor->'filters' is distinct from filters or jsonb_typeof(p_cursor->'name') is distinct from 'string'
        or p_cursor->>'kind' not in ('income','expense') or p_cursor->>'kind' is null then raise exception 'cursor'; end if;
      ck:=p_cursor->>'kind';cn:=p_cursor->>'name';ci:=(p_cursor->>'id')::uuid;
      if ci is null then raise exception 'cursor'; end if;
    exception when others then raise exception 'Cursor inválido' using errcode='22023',detail='INVALID_CURSOR'; end;
  end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.kind,lower(r.name),r.id),'[]') into items from (
    select c.id,c.space_id,c.kind,c.name,c.archived_at,c.icon from public.categories c where c.space_id=sid
      and (p_kind is null or c.kind=p_kind) and (p_include_archived or c.archived_at is null)
      and (ci is null or (c.kind,lower(c.name),c.id)>(ck,cn,ci)) order by c.kind,lower(c.name),c.id limit p_limit+1
  ) r;
  if jsonb_array_length(items)>p_limit then
    items:=items-p_limit;last_item:=items->(p_limit-1);
    next_cursor:=jsonb_build_object('version',1,'filters',filters,'kind',last_item->>'kind','name',lower(last_item->>'name'),'id',last_item->>'id');
  end if;
  return jsonb_build_object('version',1,'space_id',sid,'items',items,'next_cursor',next_cursor);
end;
$$;

-- Menu areas the person can hide. Stored with the other presentation preferences; a stored value
-- without the key (older rows and older app versions) means nothing hidden.
create or replace function private.m4_default_preferences() returns jsonb
language sql immutable set search_path='' as $$
 select '{"theme":"system","discreet":false,"motion":"system","density":"comfortable","motivation":false,"shortcuts":["central","movement","panorama","planning","calendar","recurrence","payable"],"hidden_areas":[]}'::jsonb;
$$;

create or replace function private.m4_preferences(p jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
begin
 if jsonb_typeof(p) is distinct from 'object' then
  raise exception 'Preferências inválidas' using errcode='22023',detail='PREFERENCES_INVALID_INPUT';
 end if;
 if (select count(*) from jsonb_object_keys(p))<>(case when p ? 'hidden_areas' then 7 else 6 end)
  or not p ?& array['theme','discreet','motion','density','motivation','shortcuts']
  or jsonb_typeof(p->'theme') is distinct from 'string' or p->>'theme' not in ('system','light','dark')
  or jsonb_typeof(p->'discreet') is distinct from 'boolean'
  or jsonb_typeof(p->'motion') is distinct from 'string' or p->>'motion' not in ('system','reduced')
  or jsonb_typeof(p->'density') is distinct from 'string' or p->>'density' not in ('comfortable','compact')
  or jsonb_typeof(p->'motivation') is distinct from 'boolean'
  or jsonb_typeof(p->'shortcuts') is distinct from 'array' then
  raise exception 'Preferências inválidas' using errcode='22023',detail='PREFERENCES_INVALID_INPUT';
 end if;
 if jsonb_array_length(p->'shortcuts')<>7
  or exists(select 1 from jsonb_array_elements(p->'shortcuts') x where jsonb_typeof(x) is distinct from 'string')
  or (select count(distinct x) from jsonb_array_elements_text(p->'shortcuts') x)<>7
  or exists(select 1 from jsonb_array_elements_text(p->'shortcuts') x where x not in ('central','movement','panorama','planning','calendar','recurrence','payable')) then
  raise exception 'Atalhos inválidos' using errcode='22023',detail='PREFERENCES_INVALID_INPUT';
 end if;
 if p ? 'hidden_areas' and (jsonb_typeof(p->'hidden_areas') is distinct from 'array'
  or exists(select 1 from jsonb_array_elements(p->'hidden_areas') x where jsonb_typeof(x) is distinct from 'string')
  or (select count(distinct x) from jsonb_array_elements_text(p->'hidden_areas') x)<>jsonb_array_length(p->'hidden_areas')
  or exists(select 1 from jsonb_array_elements_text(p->'hidden_areas') x where x not in ('payables','accounts','cards','planning'))) then
  raise exception 'Áreas inválidas' using errcode='22023',detail='PREFERENCES_INVALID_INPUT';
 end if;
 return p;
end $$;

create or replace function public.get_personal_experience_preferences() returns jsonb
language plpgsql stable security definer set search_path='' set statement_timeout='8s' as $$
declare actor uuid:=auth.uid();r private.user_experience_preferences;
begin
 if actor is null then raise exception 'Autenticação necessária' using errcode='42501';end if;
 perform private.personal_operation_space();
 select * into r from private.user_experience_preferences where user_id=actor;
 return jsonb_build_object('version',1,'user_id',actor,'revision',coalesce(r.revision,0)::text,
  'preferences',private.m4_default_preferences()||coalesce(r.preferences,'{}'::jsonb));
end $$;

-- Habits, for the optional visual support: days in a row with something registered (by the day
-- it was registered, in the space's time zone), last month's cash income and expenses with the
-- three largest expense categories, and the first steps. Counts habits, never judges amounts.
create or replace function public.get_personal_habits() returns jsonb
language plpgsql stable security definer set search_path = '' set statement_timeout = '8s' as $$
declare v_space uuid; v_zone text; v_today date; v_day date; v_days date[]; v_streak int := 0; v_from date; v_to date; v_month jsonb;
begin
  v_space := private.personal_operation_space();
  select timezone into v_zone from public.financial_spaces where id = v_space;
  v_today := (statement_timestamp() at time zone v_zone)::date;
  v_days := array(select distinct (f.created_at at time zone v_zone)::date from public.personal_movement_facts f
    where f.space_id = v_space and f.kind <> 'opening' and f.created_at >= statement_timestamp() - interval '400 days');
  v_day := case when v_today = any(v_days) then v_today else v_today - 1 end;
  while v_day = any(v_days) loop v_streak := v_streak + 1; v_day := v_day - 1; end loop;

  v_from := (date_trunc('month', v_today) - interval '1 month')::date; v_to := (date_trunc('month', v_today) - interval '1 day')::date;
  with facts as (select f.kind, f.amount_minor::numeric amount, coalesce(f.category_name, 'Sem categoria') category
      from public.personal_movement_facts f
      where f.space_id = v_space and f.kind in ('income', 'expense') and f.effective_on between v_from and v_to
        and not exists (select 1 from public.personal_corrections pc where pc.space_id = v_space and pc.original_entry_id = f.id))
  select jsonb_build_object('from', v_from, 'to', v_to, 'movements', count(*),
      'income_minor', coalesce(sum(amount) filter (where kind = 'income'), 0)::text,
      'expense_minor', coalesce(sum(amount) filter (where kind = 'expense'), 0)::text,
      'top_expenses', (select coalesce(jsonb_agg(jsonb_build_object('category', category, 'amount_minor', total::text) order by total desc, category), '[]')
        from (select category, sum(amount) total from facts where kind = 'expense' group by category order by total desc, category limit 3) t))
    into v_month from facts;

  return jsonb_build_object('version', 1, 'today', v_today, 'streak_days', v_streak,
    'registered_today', v_today = any(v_days), 'last_month', v_month,
    'first_steps', jsonb_build_object(
      'custom_category', exists (select 1 from public.categories c where c.space_id = v_space
        and not exists (select 1 from private.category_suggestions() s where s.kind = c.kind and lower(s.name) = lower(c.name))),
      'movement', exists (select 1 from public.personal_movement_facts f where f.space_id = v_space and f.kind <> 'opening'),
      'payable', exists (select 1 from public.recurrence_series r where r.space_id = v_space)
        or exists (select 1 from public.payable_obligations p where p.space_id = v_space),
      'muse', exists (select 1 from private.integration_clients i where i.space_id = v_space and i.revoked_at is null)));
end $$;

revoke all on function public.set_personal_category_icon(uuid, text), public.get_personal_habits()
  from public, anon, authenticated, service_role;
grant execute on function public.set_personal_category_icon(uuid, text), public.get_personal_habits() to authenticated;
