-- M3: planning metadata only. No journal/card writes and no financial balance cache.
create table private.planning_manifests (
 space_id uuid not null references public.personal_space_bootstraps(space_id),request_id uuid not null,
 actor_id uuid not null,transaction_id xid8 not null default pg_current_xact_id(),
 action text not null,target_id uuid not null,financial_fingerprint text not null,
 plan jsonb not null check(jsonb_typeof(plan)='array' and jsonb_array_length(plan) between 4 and 200),
 observed jsonb not null default '[]' check(jsonb_typeof(observed)='array'),receipt jsonb not null,
 primary key(space_id,request_id),unique(transaction_id),
 foreign key(space_id,actor_id) references public.financial_spaces(id,owner_user_id)
);
create table public.planning_resources (
 space_id uuid not null references public.personal_space_bootstraps(space_id),id uuid not null,
 kind text not null check(kind in('policy','goal','reserve','proof','purchase','project','item','cost','tag')),
 body jsonb not null check(jsonb_typeof(body)='object'),revision bigint not null check(revision>0),
 goal_id uuid generated always as ((body->>'goal_id')::uuid) stored,
 project_id uuid generated always as ((body->>'project_id')::uuid) stored,
 account_id uuid generated always as ((body->>'account_id')::uuid) stored,
 entry_id uuid generated always as ((body->>'entry_id')::uuid) stored,
 last_operation_id uuid not null,created_by uuid not null,created_at timestamptz not null,
 primary key(space_id,id),unique(space_id,kind,id),
 foreign key(space_id,goal_id) references public.planning_resources(space_id,id),
 foreign key(space_id,project_id) references public.planning_resources(space_id,id),
 foreign key(space_id,account_id) references public.accounts(space_id,id),
 foreign key(space_id,entry_id) references public.journal_entries(space_id,id),
 foreign key(space_id,created_by) references public.financial_spaces(id,owner_user_id),
 foreign key(space_id,last_operation_id) references private.planning_manifests(space_id,request_id)
);
create unique index planning_single_policy on public.planning_resources(space_id) where kind='policy';
create unique index planning_transfer_proof_exclusive on public.planning_resources(space_id,entry_id) where kind='proof' and body->>'active'='true';
create unique index planning_transfer_root_exclusive on public.planning_resources(space_id,(body->>'canonical_identity')) where kind='proof' and body->>'active'='true';
create unique index planning_project_cost_exclusive on public.planning_resources(space_id,(body->>'canonical_identity')) where kind='cost' and body->>'active'='true';
create unique index planning_purchase_conversion on public.planning_resources(space_id,(body->>'purchase_id')) where kind='goal' and body->>'purchase_id' is not null;
create unique index planning_target_representation on public.planning_resources(space_id,(body->'target')) where kind in('purchase','item') and body->'active'='true'::jsonb and body->>'target' is not null;
create unique index planning_realization_representation on public.planning_resources(space_id,(body->>'real_identity')) where kind in('purchase','item') and body->'active'='true'::jsonb and body->>'real_identity' is not null;
create index planning_resources_kind on public.planning_resources(space_id,kind,id);
create index planning_resources_goal on public.planning_resources(space_id,goal_id) where goal_id is not null;
create index planning_resources_project on public.planning_resources(space_id,project_id) where project_id is not null;
create index planning_resources_account on public.planning_resources(space_id,account_id) where account_id is not null;
create index planning_resources_entry on public.planning_resources(space_id,entry_id) where entry_id is not null;
create table public.planning_heads (
 space_id uuid primary key references public.personal_space_bootstraps(space_id),revision bigint not null check(revision>0),
 last_operation_id uuid not null,foreign key(space_id,last_operation_id) references private.planning_manifests(space_id,request_id)
);
create table public.planning_events (
 space_id uuid not null,id uuid not null,request_id uuid not null,resource_id uuid not null,action text not null,
 before_image jsonb,after_image jsonb not null,reason text not null check(char_length(reason) between 1 and 300 and reason=btrim(reason)),
 actor_id uuid not null,created_at timestamptz not null,primary key(space_id,id),unique(space_id,request_id,resource_id),
 foreign key(space_id,resource_id) references public.planning_resources(space_id,id),
 foreign key(space_id,request_id) references private.planning_manifests(space_id,request_id),
 foreign key(space_id,actor_id) references public.financial_spaces(id,owner_user_id)
);
create index planning_events_resource on public.planning_events(space_id,resource_id,created_at,id);
create table public.planning_receipts (
 space_id uuid not null,request_id uuid not null,request_payload jsonb not null,result jsonb not null,
 actor_id uuid not null,created_at timestamptz not null,primary key(space_id,request_id),
 foreign key(space_id,request_id) references private.planning_manifests(space_id,request_id),
 foreign key(space_id,actor_id) references public.financial_spaces(id,owner_user_id)
);

create function private.m3_key(t text,r jsonb) returns jsonb language plpgsql stable set search_path='' as $$
begin
 if t in('planning_resources','planning_events') then return jsonb_build_object('space_id',r->'space_id','id',r->'id');
 elsif t='planning_heads' then return jsonb_build_object('space_id',r->'space_id');
 elsif t='planning_receipts' then return jsonb_build_object('space_id',r->'space_id','request_id',r->'request_id');
 end if;raise exception 'M3_INVALID_PLAN' using errcode='23514';
end $$;
create function private.m3_image(t text,k jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;predicate text;
begin
 if k is distinct from private.m3_key(t,k) or exists(select 1 from jsonb_each(k) where value='null'::jsonb) then raise exception 'M3_INVALID_PLAN' using errcode='23514';end if;
 select string_agg(format('r.%I=s.%I',key,key),' and ') into predicate from jsonb_object_keys(k) key;
 execute format('select to_jsonb(r) from public.%I r cross join jsonb_populate_record(null::public.%I,$1) s where %s',t,t,predicate) into result using k;
 return result;
end $$;
create function private.m3_plan_row(plan jsonb,t text,b jsonb,a jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare normalized jsonb;k jsonb;
begin
 k:=private.m3_key(t,a);
 execute format('select to_jsonb(jsonb_populate_record(null::public.%I,$1))',t) into normalized using a;
 -- Generated columns are derived by PostgreSQL and included in the exact image.
 if t='planning_resources' then normalized:=normalized||jsonb_build_object('goal_id',a->'body'->'goal_id','project_id',a->'body'->'project_id','account_id',a->'body'->'account_id','entry_id',a->'body'->'entry_id');end if;
 if exists(select 1 from jsonb_array_elements(plan) x where x->>'table'=t and x->'key'=k) then raise exception 'M3_DUPLICATE_WRITE' using errcode='23514';end if;
 return plan||jsonb_build_array(jsonb_build_object('table',t,'key',k,'before',b,'after',normalized));
end $$;
create function private.m3_row_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare m private.planning_manifests;b jsonb:=case when TG_OP<>'INSERT' then to_jsonb(old) end;a jsonb:=to_jsonb(new);k jsonb;item jsonb;
begin
 if TG_OP='DELETE' or (TG_OP='UPDATE' and TG_TABLE_NAME not in('planning_heads','planning_resources')) then raise exception 'M3_HISTORY_IMMUTABLE' using errcode='23514';end if;
 k:=private.m3_key(TG_TABLE_NAME,a);
 select * into m from private.planning_manifests where transaction_id=pg_current_xact_id() for update;
 if not found or m.actor_id is distinct from auth.uid() or m.space_id::text is distinct from k->>'space_id'
  or not exists(select 1 from public.financial_spaces where id=m.space_id and owner_user_id=m.actor_id) then raise exception 'M3_MANIFEST_REQUIRED' using errcode='23514';end if;
 select value into item from jsonb_array_elements(m.plan) where value->>'table'=TG_TABLE_NAME and value->'key'=k;
 if item is null or item->'before' is distinct from coalesce(b,'null'::jsonb) or item->'after' is distinct from a
  or exists(select 1 from jsonb_array_elements(m.observed) x where x->>'table'=TG_TABLE_NAME and x->'key'=k)
 then raise exception 'M3_PLAN_MISMATCH' using errcode='23514';end if;
 update private.planning_manifests set observed=observed||jsonb_build_array(item) where space_id=m.space_id and request_id=m.request_id;
 return new;
end $$;
create function private.m3_apply(plan jsonb) returns void language plpgsql volatile security definer set search_path='' as $$
declare x jsonb;t text;cols text;vals text;assigns text;predicate text;
begin
 for x in select value from jsonb_array_elements(plan) loop
  t:=x->>'table';perform private.m3_key(t,x->'key');
  select string_agg(format('%I',key),','),string_agg(format('s.%I',key),',') into cols,vals
   from jsonb_object_keys(x->'after') key where not(t='planning_resources' and key in('goal_id','project_id','account_id','entry_id'));
  if x->'before'='null'::jsonb then
   execute format('insert into public.%I(%s) select %s from jsonb_populate_record(null::public.%I,$1) s',t,cols,vals,t) using x->'after';
  else
   select string_agg(format('%I=s.%I',key,key),',') into assigns from jsonb_object_keys(x->'after') key
    where not(x->'key')?key and not(t='planning_resources' and key in('goal_id','project_id','account_id','entry_id'));
   select string_agg(format('r.%I=s.%I',key,key),' and ') into predicate from jsonb_object_keys(x->'key') key;
   execute format('update public.%I r set %s from jsonb_populate_record(null::public.%I,$1) s where %s',t,assigns,t,predicate) using x->'after';
  end if;
 end loop;
end $$;
do $$ declare t text;r record;begin
 foreach t in array array['planning_resources','planning_heads','planning_events','planning_receipts'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy owner_read on public.%I for select to authenticated using(exists(select 1 from public.financial_spaces s where s.id=%I.space_id and s.owner_user_id=(select auth.uid())))',t,t);
  execute format('create trigger m3_write_plan after insert or update or delete on public.%I for each row execute function private.m3_row_guard()',t);
 end loop;
 alter table private.planning_manifests enable row level security;
 create policy client_deny on private.planning_manifests for all using(false) with check(false);
 revoke all on private.planning_manifests from public,anon,authenticated,service_role;
 for r in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and left(p.proname,3)='m3_' loop
  execute format('revoke all on function %s from public,anon,authenticated,service_role',r.signature);end loop;
end $$;
