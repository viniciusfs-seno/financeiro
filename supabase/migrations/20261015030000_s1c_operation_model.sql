-- C1 additive metadata. Money remains exclusively in the S0 journal.
alter table public.journal_lines add constraint journal_lines_space_id_unique unique(space_id,id);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.personal_space_bootstraps(space_id),
  kind text not null check(kind in ('income','expense')),
  name text not null check(name=btrim(name) and char_length(name) between 1 and 100),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  unique(space_id,id)
);
create unique index categories_name_unique on public.categories(space_id,kind,lower(btrim(name)));
create index categories_author_idx on public.categories(created_by);

create table public.line_category_events (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null,
  line_id uuid not null,
  revision bigint not null check(revision>0),
  category_id uuid,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  source text not null check(source in ('initial','reclassify')),
  reason text,
  check((source='initial' and reason is null and revision=1) or
    (source='reclassify' and reason is not null and reason=btrim(reason) and char_length(reason) between 1 and 300)),
  unique(space_id,id),
  unique(space_id,line_id,revision),
  foreign key(space_id,line_id) references public.journal_lines(space_id,id),
  foreign key(space_id,category_id) references public.categories(space_id,id)
);
create index line_category_events_category_idx on public.line_category_events(space_id,category_id);
create index line_category_events_author_idx on public.line_category_events(created_by);

create table public.personal_operation_receipts (
  space_id uuid not null references public.personal_space_bootstraps(space_id),
  operation text not null check(operation in ('account_create','movement_post','category_create','category_archive','movement_classify')),
  request_id uuid not null,
  contract_version integer not null default 1 check(contract_version=1),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  request_payload jsonb not null check(jsonb_typeof(request_payload)='object' and request_payload->>'version'='1'),
  account_id uuid,
  entry_id uuid,
  category_id uuid,
  classification_id uuid,
  primary key(space_id,operation,request_id),
  foreign key(space_id,account_id) references public.accounts(space_id,id),
  foreign key(space_id,entry_id) references public.journal_entries(space_id,id),
  foreign key(space_id,category_id) references public.categories(space_id,id),
  foreign key(space_id,classification_id) references public.line_category_events(space_id,id),
  check (
    (operation='account_create' and account_id is not null and category_id is null and classification_id is null) or
    (operation='movement_post' and account_id is null and entry_id is not null and category_id is null) or
    (operation in ('category_create','category_archive') and category_id is not null and account_id is null and entry_id is null and classification_id is null) or
    (operation='movement_classify' and entry_id is not null and classification_id is not null and account_id is null and category_id is null)
  )
);
create index personal_receipts_account_idx on public.personal_operation_receipts(space_id,account_id);
create index personal_receipts_entry_idx on public.personal_operation_receipts(space_id,entry_id);
create index personal_receipts_category_idx on public.personal_operation_receipts(space_id,category_id);
create unique index personal_receipts_classification_idx on public.personal_operation_receipts(space_id,classification_id);
create index personal_receipts_author_idx on public.personal_operation_receipts(created_by);

alter table public.categories enable row level security;
alter table public.line_category_events enable row level security;
alter table public.personal_operation_receipts enable row level security;
revoke all on public.categories,public.line_category_events,public.personal_operation_receipts from public,anon,authenticated;
grant select on public.categories,public.line_category_events,public.personal_operation_receipts to authenticated;
create policy categories_owner_read on public.categories for select to authenticated using
  (exists(select 1 from public.financial_spaces s where s.id=space_id and s.owner_user_id=(select auth.uid())));
create policy classification_owner_read on public.line_category_events for select to authenticated using
  (exists(select 1 from public.financial_spaces s where s.id=space_id and s.owner_user_id=(select auth.uid())));
create policy receipt_owner_read on public.personal_operation_receipts for select to authenticated using
  (exists(select 1 from public.financial_spaces s where s.id=space_id and s.owner_user_id=(select auth.uid())));

create function private.deny_operation_mutation() returns trigger
language plpgsql set search_path='' as $$
begin
  raise exception 'Registro auditável é imutável' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
end;
$$;
create trigger receipt_immutable before update or delete on public.personal_operation_receipts
for each row execute function private.deny_operation_mutation();
create trigger classification_immutable before update or delete on public.line_category_events
for each row execute function private.deny_operation_mutation();

create function private.guard_category() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='DELETE' then
    raise exception 'Categoria não pode ser excluída' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
  end if;
  if not exists(select 1 from public.financial_spaces where id=new.space_id and owner_user_id=new.created_by) then
    raise exception 'Autor inválido' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
  end if;
  if tg_op='UPDATE' and (old.id is distinct from new.id or old.space_id is distinct from new.space_id
    or old.kind is distinct from new.kind or old.name is distinct from new.name
    or old.created_by is distinct from new.created_by or old.created_at is distinct from new.created_at
    or old.archived_at is not null or new.archived_at is null) then
    raise exception 'Somente arquivamento é permitido' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
  end if;
  return new;
end;
$$;
create trigger category_guard before insert or update or delete on public.categories
for each row execute function private.guard_category();

-- Shared with wrappers. S0 still locks accounts BEFORE its header INSERT.
-- No request lock here: S0 must never wait on a wrapper's request lock.
create function private.serialize_s1c_posting() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.idempotency_key like 's1c:v1:%' then
    if current_setting('role') in ('authenticated','anon') and
      (auth.uid() is null or auth.uid() is distinct from new.created_by or not exists
        (select 1 from public.financial_spaces where id=new.space_id and owner_user_id=auth.uid())) then
      raise exception 'Espaço não autorizado' using errcode='42501',detail='NOT_AUTHORIZED';
    end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
      'financeiro:s1c:posting:'||new.space_id::text||':'||new.idempotency_key,0));
  end if;
  return new;
end;
$$;
create trigger journal_entries_s1c_lock before insert on public.journal_entries
for each row execute function private.serialize_s1c_posting();

-- No UPDATE lock on immutable journal rows: serialize revisions by line ID.
create function private.guard_classification() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_kind text; v_entry uuid; v_revision bigint; v_category uuid; c public.categories;
begin
  select e.kind,e.id into v_kind,v_entry from public.journal_lines l
    join public.journal_entries e on e.space_id=l.space_id and e.id=l.entry_id
    join public.accounts a on a.space_id=l.space_id and a.id=l.account_id
    join public.financial_spaces s on s.id=l.space_id and s.owner_user_id=new.created_by
    where l.space_id=new.space_id and l.id=new.line_id and e.kind in ('income','expense') and a.kind=e.kind;
  if v_entry is null or (select count(*) from public.journal_lines l join public.accounts a
    on a.space_id=l.space_id and a.id=l.account_id where l.entry_id=v_entry and a.kind=v_kind)<>1 then
    raise exception 'Classificação não aplicável' using errcode='23514',detail='NOT_APPLICABLE';
  end if;
  -- Same category -> line ordering used by the RPC, including privileged INSERTs.
  if new.category_id is not null then
    select * into c from public.categories where space_id=new.space_id and id=new.category_id for share;
    if not found or c.kind<>v_kind or c.archived_at is not null then
      raise exception 'Categoria indisponível' using errcode='23514',detail='RESOURCE_NOT_AVAILABLE';
    end if;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s1c:line:'||new.line_id::text,0));
  select revision,category_id into v_revision,v_category from public.line_category_events
    where space_id=new.space_id and line_id=new.line_id order by revision desc limit 1;
  v_revision:=coalesce(v_revision,0);
  if new.revision<>v_revision+1 or (new.source='initial' and v_revision<>0)
    or (new.source='reclassify' and new.category_id is not distinct from v_category) then
    raise exception 'Sequência de classificação inválida' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
  end if;
  return new;
end;
$$;
create trigger classification_guard before insert on public.line_category_events
for each row execute function private.guard_classification();

revoke all on all functions in schema private from public,anon,authenticated;
