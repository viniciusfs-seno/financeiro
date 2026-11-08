-- M5 C1/C2. Local foundation only; no erasure endpoint or financial writer.
create table private.m5_export_catalog (
 schema_name text not null, table_name text not null, shape_hash text not null,
 scope_column text, exclusion_reason text,
 primary key(schema_name,table_name),
 check((scope_column is null)=(exclusion_reason is not null))
);
-- Frozen 55-migration base inventory: every application table classified.
insert into private.m5_export_catalog values
('private','card_validation_cache','70df28b55a5911165be04814354aa423',null,'Ephemeral derived validation cache; not an authoritative personal record'),
('private','central_operation_manifests','ec524a500a102f6d807aebb0126c2fc1','space_id',null),
('private','central_origin_claims','31de9caec4f2629d7c2fc83843e30417','space_id',null),
('private','import_date_validation_cache','7fec18d7d03edae336b9d2789762764d',null,'Ephemeral derived validation cache; not an authoritative personal record'),
('private','planning_manifests','cabc323417e2b9afc81efd14eb50ad0b','space_id',null),
('private','recurrence_operation_manifests','094bfc09bdf6e8994e258c7035638178','space_id',null),
('private','user_experience_preference_receipts','711e66fc8768047203aeb148c5c7952b','user_id',null),
('private','user_experience_preferences','5847e4c432df2ce53bdb6fa4cef61937','user_id',null),
('public','accounts','3a7438cecb136adacf03ed85485b7b6a','space_id',null),
('public','card_classifications','20007192042f316b83df0d82644cf4ae','space_id',null),
('public','card_credit_audits','e16e3fb3f852bd246d81dbe3035f8855','space_id',null),
('public','card_cycle_versions','f8f1dd06202c12ed9847b87049756f80','space_id',null),
('public','card_invoices','47db07a47b172e1cc12c6372c12308e1','space_id',null),
('public','card_items','5990cc735238d0cf914a1e701fc90d8f','space_id',null),
('public','card_operations','da6d447375c6f9b3e6bb3429e0280180','space_id',null),
('public','card_settings','46aec48fb6a756b19586449d476e5ea6','space_id',null),
('public','card_transactions','04fd5ed10fe6c15248b39878934f4392','space_id',null),
('public','categories','fb92ffc6017415149445075f7d7c40c4','space_id',null),
('public','central_events','cfd8157fd94fb53afb69750e212a0518','space_id',null),
('public','central_operation_receipts','35e6fcb8f280c794085bdc1540413d99','space_id',null),
('public','central_reminder_preferences','c75f6287b1de02de247eb29dba521989','space_id',null),
('public','central_reminder_states','234dbae0249be8169fdca4f7a4c4d9a7','space_id',null),
('public','central_space_heads','0c7a1227fa01651eceecaff4cc5c7c67','space_id',null),
('public','classification_rule_versions','ad50ee06c3a8ab1916cb1fa3d831d6dd','space_id',null),
('public','credit_cards','2db79e91982d1d92bb9655d0f4664587','space_id',null),
('public','financial_spaces','355db0a3148729a6ee87b59e3590cfb8','id',null),
('public','import_batches','78bedbbd4f549984514d8ce04a9459f5','space_id',null),
('public','import_claim_reconciliations','f5f888e0dfdc2a9636a4bf2c6d627149','space_id',null),
('public','import_claims','847302c52c5c59993bdc030d67c1da8b','space_id',null),
('public','import_rows','b07679e6423cd5e048581007ceb2a761','space_id',null),
('public','import_undos','5b2f4e403e699fbc607b8bd1fc19111e','space_id',null),
('public','journal_entries','ea2a3618beac2d199d71f1b79d1fdf91','space_id',null),
('public','journal_lines','14c4ff601a881a7b1b4b3263d45d56ef','space_id',null),
('public','line_category_events','6e740362c7c62eb8637f9570c828438c','space_id',null),
('public','memberships','f65e04c142530ea1807e8b39f2e0ccf8','space_id',null),
('public','payable_allocation_releases','68ce00625f4bc07ddaa5831491e2c782','space_id',null),
('public','payable_allocations','546af1beb3f52f2a5a68c0c01b1c7bb7','space_id',null),
('public','payable_obligations','03b21e918b8ce5775e1813b66389a38f','space_id',null),
('public','payable_refund_proofs','610944a1e16b3f9e9213d61e950099a7','space_id',null),
('public','personal_corrections','f4263d05e64a687894f353f49ee8e01b','space_id',null),
('public','personal_operation_receipts','d28200eb747d5e9948be417995b9d135','space_id',null),
('public','personal_space_bootstraps','53e430df72551f218c90eaf2b6b50b38','space_id',null),
('public','planning_events','ed4bd442847a59fd6832c738bf1f1060','space_id',null),
('public','planning_heads','0c7a1227fa01651eceecaff4cc5c7c67','space_id',null),
('public','planning_receipts','f3f4c9164f55cc737d486db4e144378a','space_id',null),
('public','planning_resources','8695acc337e5398ef77a31a015d5b856','space_id',null),
('public','recurrence_allocation_releases','22fd5975243fc44e210c5c01c4a9befb','space_id',null),
('public','recurrence_allocations','836ce58d249ca1c076ab9052b6542c66','space_id',null),
('public','recurrence_events','53a88d2f02f9316dd80eb3ef881c7790','space_id',null),
('public','recurrence_occurrences','66a066b27a85653cba6cddeb42f8a86d','space_id',null),
('public','recurrence_operation_receipts','e1c110dbb82ea6541b60424b443a28b6','space_id',null),
('public','recurrence_origins','a7a22a84620a0140684aec0250734acc','space_id',null),
('public','recurrence_refund_proofs','ada66b6e05d39d5ffcd66581ffebc3c9','space_id',null),
('public','recurrence_segments','ffdc9a4c9b24652fa7196809ad9c75d0','space_id',null),
('public','recurrence_series','fba4c2aeec865d9ecbaeac34b60f2884','space_id',null),
('public','recurrence_space_heads','0c7a1227fa01651eceecaff4cc5c7c67','space_id',null),
('public','recurrence_version_ranges','b5b01a9f71ebaeeba3541f83184693a7','space_id',null),
('public','recurrence_versions','5ed5cff30ad9aec33f4438ba80b2099e','space_id',null),
('public','technical_accounts','77925cc1663cecae6276653fec7de875','space_id',null);

create function private.m5_export_lifetime() returns interval language sql stable set search_path='' as $$select interval '24 hours';$$;
revoke all on function private.m5_export_lifetime() from public,anon,authenticated,service_role;
create table private.m5_privacy_requests (
 actor_id uuid not null references auth.users(id), request_id uuid not null,
 kind text not null check(kind in ('export','erasure_simulation')),
 scope_id uuid, status text not null check(status in ('ready','simulated')),
 snapshot_body jsonb not null, created_at timestamptz not null default statement_timestamp(),
 expires_at timestamptz not null default statement_timestamp()+private.m5_export_lifetime(),
 revoked_at timestamptz,
 primary key(actor_id,request_id)
);
alter table private.m5_export_catalog enable row level security;
alter table private.m5_privacy_requests enable row level security;
create policy m5_catalog_denied on private.m5_export_catalog as restrictive for all to anon,authenticated using(false) with check(false);
create policy m5_requests_denied on private.m5_privacy_requests as restrictive for all to anon,authenticated using(false) with check(false);
revoke all on private.m5_export_catalog,private.m5_privacy_requests from public,anon,authenticated,service_role;

-- AMR is taken only from the JWT verified by Auth/PostgREST, never an RPC field.
-- A recent JWT refresh is NOT a recent authentication.
create function private.m5_recent_actor() returns uuid language plpgsql stable
set search_path='' as $$
declare actor uuid:=auth.uid();claims jsonb:=auth.jwt();sid uuid;proof boolean;
begin
 if actor is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
 begin sid:=(claims->>'session_id')::uuid;exception when invalid_text_representation then
  raise exception 'REAUTH_REQUIRED' using errcode='42501';end;
 if sid is null or not exists(select 1 from auth.sessions s where s.id=sid and s.user_id=actor
   and (s.not_after is null or s.not_after>statement_timestamp()))
  or not exists(select 1 from auth.users u where u.id=actor and u.email_confirmed_at is not null) then
  raise exception 'REAUTH_REQUIRED' using errcode='42501';end if;
 if jsonb_typeof(claims->'amr') is distinct from 'array' then
  raise exception 'REAUTH_REQUIRED' using errcode='42501';end if;
 select exists(select 1 from jsonb_array_elements(claims->'amr') a
  where a->>'method' in ('password','otp','totp','oauth')
  and jsonb_typeof(a->'timestamp')='number'
  and case when a->>'timestamp' ~ '^[0-9]{1,12}$' then
   (a->>'timestamp')::numeric between extract(epoch from statement_timestamp())-300
    and extract(epoch from statement_timestamp())+30 else false end) into proof;
 if not proof then raise exception 'REAUTH_REQUIRED' using errcode='42501';end if;
 return actor;
end $$;

create function private.m5_security_metadata(actor uuid) returns jsonb language sql stable set search_path='' as $$ select '{}'::jsonb; $$;
revoke all on function private.m5_security_metadata(uuid) from public,anon,authenticated,service_role;
create function private.m5_export_snapshot(actor uuid,scope_id uuid) returns jsonb
language plpgsql stable set search_path='' as $$
declare spec record;columns_sql text;predicate text;items jsonb;datasets jsonb:='{}'::jsonb;
 expected text;observed text;identity jsonb;spaces uuid[];timezones jsonb;total integer:=0;
begin
 select array_agg(id order by id),jsonb_object_agg(id::text,timezone) into spaces,timezones
 from public.financial_spaces where owner_user_id=actor and (scope_id is null or id=scope_id);
 if spaces is null and scope_id is not null then raise exception 'EXPORT_SCOPE_DENIED' using errcode='42501';end if;
 spaces:=coalesce(spaces,'{}'::uuid[]);timezones:=coalesce(timezones,'{}'::jsonb);
 if exists(select 1 from public.memberships where space_id=any(spaces)
  and (user_id<>actor or role<>'owner')) then
  raise exception 'SHARED_EXPORT_REQUIRES_CONTRACT' using errcode='42501';end if;
 -- Future tables/columns are not silently omitted or automatically exported.
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where c.relkind in ('r','p') and n.nspname in ('public','private')
  and not (n.nspname='private' and c.relname in ('m5_export_catalog','m5_privacy_requests'))
  and not exists(select 1 from private.m5_export_catalog e where e.schema_name=n.nspname and e.table_name=c.relname)) then
  raise exception 'EXPORT_UNCLASSIFIED_SCHEMA' using errcode='55000';end if;
 for spec in select * from private.m5_export_catalog order by schema_name,table_name loop
  select md5(string_agg(a.attname||':'||format_type(a.atttypid,a.atttypmod),',' order by a.attnum)) into observed
   from pg_attribute a where a.attrelid=to_regclass(format('%I.%I',spec.schema_name,spec.table_name))
    and a.attnum>0 and not a.attisdropped;
  expected:=spec.shape_hash;
  if observed is distinct from expected then raise exception 'EXPORT_SCHEMA_CHANGED' using errcode='55000';end if;
  if spec.exclusion_reason is not null then continue;end if;
  select string_agg(format('%L,%s',a.attname,
   case when a.atttypid in ('bigint'::regtype,'numeric'::regtype,'xid8'::regtype)
    then format('t.%I::text',a.attname) else format('t.%I',a.attname) end),',' order by a.attnum)
   into columns_sql from pg_attribute a where a.attrelid=to_regclass(format('%I.%I',spec.schema_name,spec.table_name))
   and a.attnum>0 and not a.attisdropped;
  predicate:=case spec.scope_column when 'space_id' then 't.space_id=any($1)'
    when 'id' then 't.id=any($1)' when 'user_id' then 't.user_id=$2' else null end;
  if predicate is null then raise exception 'EXPORT_INVALID_CATALOG' using errcode='55000';end if;
  execute format('select coalesce(jsonb_agg(row_data order by row_data::text),''[]''::jsonb) from
    (select jsonb_build_object(%s) row_data from %I.%I t where %s limit 10001) selected',
    columns_sql,spec.schema_name,spec.table_name,predicate) into items using spaces,actor;
  if jsonb_array_length(items)>10000 then raise exception 'EXPORT_INCOMPLETE_LIMIT' using errcode='54000';end if;
  total:=total+jsonb_array_length(items);
  datasets:=datasets||jsonb_build_object(spec.schema_name||'.'||spec.table_name,items);
  if total>30000 or octet_length(datasets::text)>8388608 then
   raise exception 'EXPORT_INCOMPLETE_LIMIT' using errcode='54000';end if;
 end loop;
 select jsonb_build_object('id',id,'email',email,'email_confirmed_at',email_confirmed_at,'created_at',created_at)
  into identity from auth.users where id=actor;
 return jsonb_build_object('format','financeiro-personal-export','version',1,'complete',true,
  'actor_id',actor,'scope_ids',spaces,'scope_kind',case when scope_id is null then 'personal' else 'space' end,'captured_at',statement_timestamp(),
  'financial_date_basis','effective_on is a civil date; created_at is an instant; balances are derived',
  'timezones',timezones,'currency','BRL','money_encoding','integer-centavo-string',
  'schema_versions',(select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
  'identity',identity,'datasets',datasets,'rows',total,
  'exclusions',(select jsonb_agg(jsonb_build_object('dataset',schema_name||'.'||table_name,'reason',exclusion_reason))
   from private.m5_export_catalog where exclusion_reason is not null),
  'privacy_protocols',(select coalesce(jsonb_agg(jsonb_build_object('request_id',request_id,'kind',kind,'scope_id',r.scope_id,
    'status',status,'created_at',created_at,'expires_at',expires_at,'revoked',revoked_at is not null) order by created_at,request_id),'[]'::jsonb)
   from private.m5_privacy_requests r where r.actor_id=actor and (m5_export_snapshot.scope_id is null or r.scope_id=m5_export_snapshot.scope_id)),
  'security_metadata',private.m5_security_metadata(actor),
  'not_a_backup',true,'not_a_bank_statement',true);
end $$;

create function public.request_personal_privacy_package(p_request_id uuid,p_kind text,p_space_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare actor uuid:=private.m5_recent_actor();previous private.m5_privacy_requests;body jsonb;
begin
 perform set_config('response.headers','[{"Cache-Control":"no-store, private"},{"Pragma":"no-cache"}]',true);
 if p_request_id is null or p_kind not in ('export','erasure_simulation') or p_kind is null then
  raise exception 'INVALID_PRIVACY_REQUEST' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('m5:privacy:'||actor::text,0));
 select * into previous from private.m5_privacy_requests where actor_id=actor and request_id=p_request_id;
 if found then
  if previous.kind<>p_kind or previous.scope_id is distinct from p_space_id then
   raise exception 'PRIVACY_REQUEST_CONFLICT' using errcode='PT409';end if;
  return jsonb_build_object('version',1,'request_id',p_request_id,'status',previous.status,'replayed',true,
   'expires_at',previous.expires_at,'destructive_execution_enabled',false);
 end if;
 if (select count(*) from private.m5_privacy_requests where actor_id=actor and expires_at>statement_timestamp())>=10 then
  raise exception 'PRIVACY_ACTIVE_REQUEST_LIMIT' using errcode='54000';end if;
 body:=private.m5_export_snapshot(actor,p_space_id);
 if p_kind='erasure_simulation' then
  body:=jsonb_build_object('version',1,'simulation_only',true,'destructive_execution_enabled',false,
   'actor_id',actor,'scope_ids',body->'scope_ids','captured_at',body->'captured_at',
   'dataset_counts',(select jsonb_object_agg(key,jsonb_array_length(value)) from jsonb_each(body->'datasets')),
   'requires_separate_audit',jsonb_build_array('journal immutability','cross-module references','authorship',
    'privileged execution','concurrent and uncertain operations','revocation','backup replay of exclusions','legal retention','partial failure'));
 end if;
 insert into private.m5_privacy_requests(actor_id,request_id,kind,scope_id,status,snapshot_body)
 values(actor,p_request_id,p_kind,p_space_id,case when p_kind='export' then 'ready' else 'simulated' end,body)
 returning * into previous;
 return jsonb_build_object('version',1,'request_id',p_request_id,'status',previous.status,'replayed',false,
  'expires_at',previous.expires_at,'destructive_execution_enabled',false);
end $$;

create function public.get_personal_privacy_package(p_request_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' set statement_timeout='8s' as $$
declare actor uuid:=private.m5_recent_actor();r private.m5_privacy_requests;
begin
 select * into r from private.m5_privacy_requests where actor_id=actor and request_id=p_request_id;
 if not found or r.revoked_at is not null or r.expires_at<=statement_timestamp() then
  raise exception 'PRIVACY_PACKAGE_UNAVAILABLE' using errcode='42501';end if;
 if r.scope_id is not null and not exists(select 1 from public.financial_spaces where id=r.scope_id and owner_user_id=actor) then
  raise exception 'PRIVACY_PACKAGE_UNAVAILABLE' using errcode='42501';end if;
 if exists(select 1 from jsonb_array_elements_text(r.snapshot_body->'scope_ids') s
   where not exists(select 1 from public.financial_spaces f where f.id=s::uuid and f.owner_user_id=actor)
    or exists(select 1 from public.memberships m where m.space_id=s::uuid and m.user_id<>actor)) then
  raise exception 'PRIVACY_PACKAGE_UNAVAILABLE' using errcode='42501';end if;
 return jsonb_build_object('version',1,'request_id',p_request_id,'expires_at',r.expires_at,'package',r.snapshot_body);
end $$;

create function public.revoke_personal_privacy_package(p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare actor uuid:=private.m5_recent_actor();
begin
 update private.m5_privacy_requests set revoked_at=coalesce(revoked_at,statement_timestamp())
 where actor_id=actor and request_id=p_request_id;
 if not found then raise exception 'PRIVACY_PACKAGE_UNAVAILABLE' using errcode='42501';end if;
 return jsonb_build_object('version',1,'request_id',p_request_id,'revoked',true);
end $$;
revoke all on function private.m5_recent_actor(),private.m5_export_snapshot(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.request_personal_privacy_package(uuid,text,uuid),public.get_personal_privacy_package(uuid),public.revoke_personal_privacy_package(uuid) from public,anon,authenticated,service_role;
grant execute on function public.request_personal_privacy_package(uuid,text,uuid),public.get_personal_privacy_package(uuid),public.revoke_personal_privacy_package(uuid) to authenticated;
