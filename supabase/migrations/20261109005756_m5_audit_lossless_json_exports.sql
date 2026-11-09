-- AM5-07: JSON/JSONB columns travel as exact PostgreSQL JSON text, never JS Number.
create or replace function private.m5_safe_json_text(p_text text) returns text
language plpgsql immutable strict set search_path='' as $$
begin
 if jsonb_path_exists(p_text::jsonb,'$.** ? (@.type() == "object").keyvalue() ? (@.key == "access_token" || @.key == "refresh_token" || @.key == "encrypted_password" || @.key == "password" || @.key == "service_role_key" || @.key == "secret_key")') then
  raise exception 'EXPORT_FORBIDDEN_FIELD' using errcode='55000';end if;
 return p_text;
end$$;
revoke all on function private.m5_safe_json_text(text) from public,anon,authenticated,service_role;
create or replace function private.m5_export_snapshot(actor uuid,scope_id uuid) returns jsonb
language plpgsql stable set search_path='' as $$
declare spec record;columns_sql text;predicate text;items jsonb;datasets jsonb:='{}'::jsonb;
 expected text;observed text;identity jsonb;spaces uuid[];timezones jsonb;total integer:=0;schemas jsonb:='{}'::jsonb;columns_meta jsonb;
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
   case when a.atttypid in ('json'::regtype,'jsonb'::regtype) then format('private.m5_safe_json_text(t.%I::text)',a.attname)
    when a.atttypid in ('bigint'::regtype,'numeric'::regtype,'xid8'::regtype)
    then format('t.%I::text',a.attname) else format('t.%I',a.attname) end),',' order by a.attnum)
   into columns_sql from pg_attribute a where a.attrelid=to_regclass(format('%I.%I',spec.schema_name,spec.table_name))
   and a.attnum>0 and not a.attisdropped;
  select jsonb_object_agg(a.attname,jsonb_build_object('postgres_type',format_type(a.atttypid,a.atttypmod),
   'encoding',case when a.atttypid in ('json'::regtype,'jsonb'::regtype) then 'json-document-string'
    when a.atttypid in ('bigint'::regtype,'numeric'::regtype,'xid8'::regtype) then 'decimal-string' else 'native-json' end))
   into columns_meta from pg_attribute a where a.attrelid=to_regclass(format('%I.%I',spec.schema_name,spec.table_name)) and a.attnum>0 and not a.attisdropped;
  schemas:=schemas||jsonb_build_object(spec.schema_name||'.'||spec.table_name,columns_meta);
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
 return jsonb_build_object('format','financeiro-personal-export','version',2,'complete',true,
  'actor_id',actor,'scope_ids',spaces,'scope_kind',case when scope_id is null then 'personal' else 'space' end,'captured_at',statement_timestamp(),
  'financial_date_basis','effective_on is a civil date; created_at is an instant; balances are derived',
  'timezones',timezones,'currency','BRL','money_encoding','integer-centavo-string',
  'schema_versions',(select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
  'identity',identity,'datasets',datasets,'dataset_schema',schemas,'json_document_encoding','postgres-json-text','rows',total,
  'exclusions',(select jsonb_agg(jsonb_build_object('dataset',schema_name||'.'||table_name,'reason',exclusion_reason))
   from private.m5_export_catalog where exclusion_reason is not null),
  'privacy_protocols',(select coalesce(jsonb_agg(jsonb_build_object('request_id',request_id,'kind',kind,'scope_id',r.scope_id,
    'status',status,'created_at',created_at,'expires_at',expires_at,'revoked',revoked_at is not null) order by created_at,request_id),'[]'::jsonb)
   from private.m5_privacy_requests r where r.actor_id=actor and (m5_export_snapshot.scope_id is null or r.scope_id=m5_export_snapshot.scope_id)),
  'security_metadata',private.m5_security_metadata(actor),
  'not_a_backup',true,'not_a_bank_statement',true);
end $$;


create or replace function public.get_personal_privacy_package(p_request_id uuid) returns jsonb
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
 if r.kind='export' and r.snapshot_body->>'version' is distinct from '2' then
  -- Preserve the original snapshot/receipt. Never silently recapture a later cut.
  raise exception 'PRIVACY_PACKAGE_LEGACY_FORMAT' using errcode='55000';end if;
 return jsonb_build_object('version',1,'request_id',p_request_id,'expires_at',r.expires_at,'package',r.snapshot_body);
end $$;

