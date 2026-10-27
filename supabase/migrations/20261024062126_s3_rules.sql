create table public.classification_rule_versions (
 space_id uuid not null references public.personal_space_bootstraps(space_id), rule_id uuid not null, revision bigint not null check(revision>0),
 request_id uuid not null, payload jsonb not null, direction text not null check(direction in('income','expense')),
 operator text not null check(operator in('contains','equals')), pattern text not null check(char_length(btrim(pattern)) between 1 and 100),
 category_id uuid not null, priority integer not null check(priority between 0 and 10000), active boolean not null, removed boolean not null,
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 primary key(space_id,rule_id,revision), unique(space_id,request_id),
 foreign key(space_id,category_id) references public.categories(space_id,id)
);
create index classification_rules_category_idx on public.classification_rule_versions(space_id,category_id);
create index classification_rules_author_idx on public.classification_rule_versions(created_by);
alter table public.import_rows add constraint import_rule_version_fk foreign key(space_id,rule_id,rule_revision) references public.classification_rule_versions(space_id,rule_id,revision);
create index import_rows_rule_idx on public.import_rows(space_id,rule_id,rule_revision);
alter table public.classification_rule_versions enable row level security;
revoke all on public.classification_rule_versions from public,anon,authenticated;
grant select on public.classification_rule_versions to authenticated;
create policy owner_read on public.classification_rule_versions for select to authenticated using
 (exists(select 1 from public.financial_spaces s where s.id=space_id and s.owner_user_id=(select auth.uid())));
create trigger immutable before update or delete on public.classification_rule_versions for each row execute function private.deny_operation_mutation();

create function public.personal_import_rules(p_request_id uuid default null,p_rule_id uuid default null,p_data jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare sid uuid; r public.classification_rule_versions; current_revision bigint; payload jsonb; result jsonb;
begin
 sid:=private.personal_operation_space();
 if p_data is null then
  select coalesce(jsonb_agg(jsonb_build_object('id',x.rule_id,'revision',x.revision::text,'direction',x.direction,'operator',x.operator,
   'pattern',x.pattern,'categoryId',x.category_id,'priority',x.priority,'active',x.active and c.archived_at is null,'removed',x.removed) order by x.priority,x.rule_id),'[]') into result
  from (select distinct on(rule_id) * from public.classification_rule_versions where space_id=sid order by rule_id,revision desc) x
   join public.categories c on c.space_id=sid and c.id=x.category_id where not x.removed;
  return jsonb_build_object('version',1,'space_id',sid,'items',result);
 end if;
 if p_request_id is null or p_rule_id is null or jsonb_typeof(p_data)<>'object'
  or (p_data-array['revision','direction','operator','pattern','category_id','priority','active','removed'])<>'{}'
  or p_data->>'revision' !~ '^(0|[1-9][0-9]{0,14})$' or p_data->>'revision' is null
  or p_data->>'direction' not in('income','expense') or p_data->>'direction' is null
  or p_data->>'operator' not in('contains','equals') or p_data->>'operator' is null
  or jsonb_typeof(p_data->'pattern') is distinct from 'string' or char_length(btrim(p_data->>'pattern')) not between 1 and 100 or p_data->>'pattern' !~ '[^[:space:]]'
  or jsonb_typeof(p_data->'priority') is distinct from 'number' or (p_data->>'priority') !~ '^[0-9]{1,5}$' or (p_data->>'priority')::integer>10000
  or jsonb_typeof(p_data->'active') is distinct from 'boolean' or jsonb_typeof(p_data->'removed') is distinct from 'boolean'
  or p_data->>'category_id' is null then raise exception 'Regra inválida' using errcode='22023',detail='INVALID_INPUT';end if;
 payload:=jsonb_build_object('rule_id',p_rule_id,'data',p_data);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s3:rule-request:'||sid||':'||p_request_id,0));
 select * into r from public.classification_rule_versions where space_id=sid and request_id=p_request_id;
 if found then
  if r.payload is distinct from payload then raise exception 'Pedido divergente' using errcode='23505',detail='IDEMPOTENCY_CONFLICT';end if;
  return jsonb_build_object('version',1,'space_id',sid,'id',r.rule_id,'revision',r.revision::text,'replayed',true);end if;
 perform 1 from public.categories where space_id=sid and id=(p_data->>'category_id')::uuid and kind=p_data->>'direction' and (archived_at is null or (p_data->>'removed')::boolean) for share;
 if not found then raise exception 'Categoria indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s3:rule:'||sid||':'||p_rule_id,0));
 select max(revision) into current_revision from public.classification_rule_versions where space_id=sid and rule_id=p_rule_id;
 if coalesce(current_revision,0)::text<>p_data->>'revision' then raise exception 'Regra mudou' using errcode='55000',detail='IMPORT_REVIEW_CONFLICT';end if;
 if exists(select 1 from public.classification_rule_versions where space_id=sid and rule_id=p_rule_id and removed) then raise exception 'Regra removida' using errcode='55000',detail='RESOURCE_NOT_AVAILABLE';end if;
 insert into public.classification_rule_versions(space_id,rule_id,revision,request_id,payload,direction,operator,pattern,category_id,priority,active,removed,created_by)
 values(sid,p_rule_id,coalesce(current_revision,0)+1,p_request_id,payload,p_data->>'direction',p_data->>'operator',btrim(p_data->>'pattern'),(p_data->>'category_id')::uuid,
  (p_data->>'priority')::integer,(p_data->>'active')::boolean,(p_data->>'removed')::boolean,auth.uid());
 return jsonb_build_object('version',1,'space_id',sid,'id',p_rule_id,'revision',(coalesce(current_revision,0)+1)::text,'replayed',false);
end $$;
revoke all on function public.personal_import_rules(uuid,uuid,jsonb),private.guard_import_claim(),private.require_import_integrity() from public,anon,authenticated;
grant execute on function public.personal_import_rules(uuid,uuid,jsonb) to authenticated;
