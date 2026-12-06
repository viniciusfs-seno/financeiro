-- Categories become editable, as decided by the owner on 06/12/2026: a category can be renamed
-- and an archived one can be restored. Past movements show the current name; every rename and
-- restore is kept in private.category_events, exported with the person's data.
-- Suggested categories are created through the existing create_personal_category writer.

create table private.category_events (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null,
  category_id uuid not null,
  action text not null check (action in ('rename', 'restore')),
  previous_name text not null,
  new_name text not null,
  actor uuid not null references auth.users(id),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (space_id, category_id) references public.categories(space_id, id)
);
create index category_events_category_idx on private.category_events (space_id, category_id);
create index category_events_actor_idx on private.category_events (actor);
alter table private.category_events enable row level security;
revoke all on private.category_events from public, anon, authenticated, service_role;
create policy category_events_no_client_access on private.category_events
as restrictive for all to anon, authenticated, service_role
using (false) with check (false);
insert into private.m5_export_catalog
select 'private', 'category_events', md5(string_agg(attname||':'||format_type(atttypid,atttypmod), ',' order by attnum)), 'space_id', null
from pg_attribute where attrelid = 'private.category_events'::regclass and attnum > 0 and not attisdropped;

-- Allowed changes, one at a time: archive, restore, or rename an active category. Restore and
-- rename only through their functions below, which mark the row for this transaction.
-- Identity, kind, author and creation time stay immutable, and categories are never deleted.
create or replace function private.guard_category() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='DELETE' then
    raise exception 'Categoria não pode ser excluída' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
  end if;
  if not exists(select 1 from public.financial_spaces where id=new.space_id and owner_user_id=new.created_by) then
    raise exception 'Autor inválido' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
  end if;
  if tg_op='UPDATE' and (old.id is distinct from new.id or old.space_id is distinct from new.space_id
    or old.kind is distinct from new.kind or old.created_by is distinct from new.created_by
    or old.created_at is distinct from new.created_at
    or not ((old.archived_at is null and new.archived_at is not null and old.name = new.name)
      or (old.archived_at is not null and new.archived_at is null and old.name = new.name
        and coalesce(current_setting('financeiro.category_edit', true), '') = new.id::text)
      or (old.archived_at is null and new.archived_at is null and old.name <> new.name
        and coalesce(current_setting('financeiro.category_edit', true), '') = new.id::text))) then
    raise exception 'Alteração de categoria não permitida' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
  end if;
  return new;
end;
$$;

create function public.rename_personal_category(p_category_id uuid, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_space uuid; c public.categories; v_name text := btrim(p_name);
begin
  v_space := private.personal_operation_space();
  if p_category_id is null or v_name is null or char_length(v_name) not between 1 and 100 then
    raise exception 'Parâmetros inválidos' using errcode = '22023', detail = 'INVALID_INPUT'; end if;
  select * into c from public.categories where space_id = v_space and id = p_category_id for update;
  if not found or c.archived_at is not null then
    raise exception 'Categoria indisponível' using errcode = '22023', detail = 'RESOURCE_NOT_AVAILABLE'; end if;
  if c.name = v_name then return jsonb_build_object('version', 1, 'category_id', c.id, 'name', c.name, 'changed', false); end if;
  perform set_config('financeiro.category_edit', c.id::text, true);
  begin
    update public.categories set name = v_name where space_id = v_space and id = c.id;
  exception when unique_violation then
    raise exception 'Categoria já existe' using errcode = '23505', detail = 'CATEGORY_EXISTS';
  end;
  perform set_config('financeiro.category_edit', '', true);
  insert into private.category_events (space_id, category_id, action, previous_name, new_name, actor)
    values (v_space, c.id, 'rename', c.name, v_name, auth.uid());
  return jsonb_build_object('version', 1, 'category_id', c.id, 'name', v_name, 'changed', true);
end $$;

create function public.restore_personal_category(p_category_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_space uuid; c public.categories;
begin
  v_space := private.personal_operation_space();
  select * into c from public.categories where space_id = v_space and id = p_category_id for update;
  if not found then raise exception 'Categoria indisponível' using errcode = '22023', detail = 'RESOURCE_NOT_AVAILABLE'; end if;
  if c.archived_at is null then return jsonb_build_object('version', 1, 'category_id', c.id, 'changed', false); end if;
  perform set_config('financeiro.category_edit', c.id::text, true);
  update public.categories set archived_at = null where space_id = v_space and id = c.id;
  perform set_config('financeiro.category_edit', '', true);
  insert into private.category_events (space_id, category_id, action, previous_name, new_name, actor)
    values (v_space, c.id, 'restore', c.name, c.name, auth.uid());
  return jsonb_build_object('version', 1, 'category_id', c.id, 'changed', true);
end $$;

-- The suggested list. Names that already exist, active or archived, are skipped, so running it
-- again, or after the person renamed or archived a suggestion, never duplicates anything.
create function private.category_suggestions() returns table (kind text, name text)
language sql immutable set search_path = '' as $$
  values ('expense', 'Alimentação'), ('expense', 'Mercado'), ('expense', 'Transporte'), ('expense', 'Moradia'),
    ('expense', 'Contas da casa'), ('expense', 'Saúde'), ('expense', 'Educação'), ('expense', 'Lazer'),
    ('expense', 'Compras'), ('expense', 'Assinaturas'), ('expense', 'Outros gastos'),
    ('income', 'Salário'), ('income', 'Renda extra'), ('income', 'Rendimentos'), ('income', 'Outras receitas')
$$;

create function public.add_suggested_categories() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_space uuid; s record; v_created text[] := '{}'::text[];
begin
  v_space := private.personal_operation_space();
  perform pg_advisory_xact_lock(hashtextextended('categories:suggest:'||v_space::text, 0));
  for s in select * from private.category_suggestions() loop
    if not exists (select 1 from public.categories c where c.space_id = v_space and c.kind = s.kind
        and lower(btrim(c.name)) = lower(s.name)) then
      perform public.create_personal_category(md5('suggest:'||v_space::text||':'||s.kind||':'||s.name)::uuid, s.kind, s.name);
      v_created := v_created || s.name;
    end if;
  end loop;
  return jsonb_build_object('version', 1, 'created', to_jsonb(v_created));
end $$;

revoke all on function private.category_suggestions() from public, anon, authenticated, service_role;
revoke all on function public.rename_personal_category(uuid, text), public.restore_personal_category(uuid),
  public.add_suggested_categories() from public, anon, authenticated, service_role;
grant execute on function public.rename_personal_category(uuid, text), public.restore_personal_category(uuid),
  public.add_suggested_categories() to authenticated;
