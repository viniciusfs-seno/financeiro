-- Operator-only local controls. No public endpoint, legal approval, erasure or beta launch.
create table private.m5_retention_settings (
 singleton boolean primary key default true check(singleton),revision bigint not null default 1 check(revision>0),
 operational_days integer not null default 14 check(operational_days>0),
 export_hours integer not null default 24 check(export_hours>0),
 formal_incident_hold boolean not null default true check(formal_incident_hold),
 legal_review_approved boolean not null default false check(not legal_review_approved)
);
insert into private.m5_retention_settings(singleton) values(true);
create table private.m5_control_receipts (
 request_id uuid primary key,operation text not null,payload jsonb not null,receipt jsonb not null,
 created_at timestamptz not null default statement_timestamp()
);
create table private.m5_incidents (
 id uuid primary key,revision bigint not null check(revision>0),
 classification text not null check(classification in ('critical','high','operational')),
 code text not null check(code in ('ACCESS_ISOLATION','DATA_INTEGRITY','ACCOUNT_COMPROMISE','BACKUP_FAILURE','OUTAGE','DATA_RIGHTS')),
 state text not null check(state in ('open','contained','recovery','closed')),
 preservation_hold boolean not null default true check(preservation_hold),
 created_at timestamptz not null default statement_timestamp(),updated_at timestamptz not null default statement_timestamp()
);
create table private.m5_incident_events (
 incident_id uuid not null references private.m5_incidents(id),revision bigint not null,
 request_id uuid not null unique references private.m5_control_receipts(request_id) deferrable initially deferred,
 classification text not null,code text not null,state text not null,created_at timestamptz not null default statement_timestamp(),
 primary key(incident_id,revision)
);
alter table private.m5_pilot_control add column revision bigint not null default 1 check(revision>0);
alter table private.m5_privacy_requests add column preservation_hold boolean not null default false;

do $$declare t text;begin
 foreach t in array array['m5_retention_settings','m5_control_receipts','m5_incidents','m5_incident_events'] loop
  execute format('alter table private.%I enable row level security',t);
  execute format('create policy m5_operator_only on private.%I as restrictive for all to anon,authenticated using(false) with check(false)',t);
  execute format('revoke all on private.%I from public,anon,authenticated,service_role',t);
 end loop;
end$$;
create function private.m5_immutable_control_record() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'M5_CONTROL_HISTORY_IMMUTABLE' using errcode='23514';end$$;
create trigger m5_receipts_immutable before update or delete on private.m5_control_receipts for each row execute function private.m5_immutable_control_record();
create trigger m5_incident_history_immutable before update or delete on private.m5_incident_events for each row execute function private.m5_immutable_control_record();

create or replace function private.m5_export_lifetime() returns interval language sql stable set search_path='' as $$
 select make_interval(hours=>export_hours) from private.m5_retention_settings where singleton;
$$;
create function private.m5_retention_plan() returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('version',1,'destructive_execution_enabled',false,'legal_review_approved',false,
  'policy_revision',p.revision::text,'operational_days',p.operational_days,'export_hours',p.export_hours,
  'expired_copy_candidates',(select count(*) from private.m5_privacy_requests where expires_at<=statement_timestamp() and not preservation_hold),
  'held_incidents',(select count(*) from private.m5_incidents where preservation_hold),
  'formal_incidents_never_follow_operational_log_window',true)
 from private.m5_retention_settings p where singleton;
$$;
create function private.m5_set_retention(p_request uuid,p_expected bigint,p_operational_days integer,p_export_hours integer) returns jsonb
language plpgsql set search_path='' set statement_timeout='8s' as $$
declare payload jsonb:=jsonb_build_object('expected',p_expected,'operational_days',p_operational_days,'export_hours',p_export_hours);
 previous private.m5_control_receipts;r private.m5_retention_settings;result jsonb;
begin
 if p_request is null or p_expected is null or p_operational_days is null or p_operational_days<1 or p_export_hours is null or p_export_hours<1 then raise exception 'INVALID_RETENTION_INPUT' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('m5:control',0));
 select * into previous from private.m5_control_receipts where request_id=p_request;
 if found then
  if previous.operation<>'retention' or previous.payload<>payload then raise exception 'CONTROL_REQUEST_CONFLICT' using errcode='PT409';end if;
  return previous.receipt||jsonb_build_object('replayed',true);
 end if;
 select * into r from private.m5_retention_settings where singleton for update;
 if r.revision<>p_expected then raise exception 'CONTROL_REVISION_CONFLICT' using errcode='PT409';end if;
 update private.m5_retention_settings set operational_days=p_operational_days,export_hours=p_export_hours,revision=revision+1 where singleton returning * into r;
 result:=jsonb_build_object('version',1,'request_id',p_request,'revision',r.revision::text,'replayed',false,'legal_review_approved',false,'destructive_execution_enabled',false);
 insert into private.m5_control_receipts values(p_request,'retention',payload,result,statement_timestamp());return result;
end$$;
create function private.m5_record_incident(p_request uuid,p_id uuid,p_expected bigint,p_class text,p_code text,p_state text) returns jsonb
language plpgsql set search_path='' set statement_timeout='8s' as $$
declare payload jsonb:=jsonb_build_object('id',p_id,'expected',p_expected,'class',p_class,'code',p_code,'state',p_state);
 previous private.m5_control_receipts;r private.m5_incidents;result jsonb;
begin
 if p_request is null or p_id is null or p_expected is null or p_expected<0
  or p_class is null or p_class not in ('critical','high','operational')
  or p_code is null or p_code not in ('ACCESS_ISOLATION','DATA_INTEGRITY','ACCOUNT_COMPROMISE','BACKUP_FAILURE','OUTAGE','DATA_RIGHTS')
  or p_state is null or p_state not in ('open','contained','recovery','closed') then raise exception 'INVALID_INCIDENT_INPUT' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('m5:control',0));
 select * into previous from private.m5_control_receipts where request_id=p_request;
 if found then
  if previous.operation<>'incident' or previous.payload<>payload then raise exception 'CONTROL_REQUEST_CONFLICT' using errcode='PT409';end if;
  return previous.receipt||jsonb_build_object('replayed',true);
 end if;
 select * into r from private.m5_incidents where id=p_id for update;
 if coalesce(r.revision,0)<>p_expected then raise exception 'CONTROL_REVISION_CONFLICT' using errcode='PT409';end if;
 if (r.id is null and p_state<>'open') or (r.id is not null and not (
  (r.state='open' and p_state='contained') or (r.state='contained' and p_state in ('open','recovery'))
   or (r.state='recovery' and p_state in ('contained','closed')) or (r.state='closed' and p_state='open'))) then
  raise exception 'INVALID_INCIDENT_TRANSITION' using errcode='22023';end if;
 insert into private.m5_incidents(id,revision,classification,code,state) values(p_id,p_expected+1,p_class,p_code,p_state)
 on conflict(id) do update set revision=excluded.revision,classification=excluded.classification,code=excluded.code,state=excluded.state,updated_at=statement_timestamp();
 result:=jsonb_build_object('version',1,'request_id',p_request,'incident_id',p_id,'revision',(p_expected+1)::text,'replayed',false);
 insert into private.m5_control_receipts values(p_request,'incident',payload,result,statement_timestamp());
 insert into private.m5_incident_events(incident_id,revision,request_id,classification,code,state) values(p_id,p_expected+1,p_request,p_class,p_code,p_state);
 return result;
end$$;
create function private.m5_set_suspension(p_request uuid,p_expected bigint,p_suspended boolean) returns jsonb
language plpgsql set search_path='' set statement_timeout='8s' as $$
declare payload jsonb:=jsonb_build_object('expected',p_expected,'suspended',p_suspended);
 previous private.m5_control_receipts;r private.m5_pilot_control;result jsonb;
begin
 if p_request is null or p_expected is null or p_suspended is null then raise exception 'INVALID_CONTROL_INPUT' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('m5:control',0));
 select * into previous from private.m5_control_receipts where request_id=p_request;
 if found then
  if previous.operation<>'suspension' or previous.payload<>payload then raise exception 'CONTROL_REQUEST_CONFLICT' using errcode='PT409';end if;
  return previous.receipt||jsonb_build_object('replayed',true);
 end if;
 select * into r from private.m5_pilot_control where singleton for update;
 if r.revision<>p_expected then raise exception 'CONTROL_REVISION_CONFLICT' using errcode='PT409';end if;
 update private.m5_pilot_control set suspended=p_suspended,revision=revision+1 where singleton returning * into r;
 result:=jsonb_build_object('version',1,'request_id',p_request,'revision',r.revision::text,'suspended',r.suspended,'pilot_enabled',r.enabled,'replayed',false);
 insert into private.m5_control_receipts values(p_request,'suspension',payload,result,statement_timestamp());return result;
end$$;

revoke all on function private.m5_immutable_control_record(),private.m5_retention_plan(),private.m5_set_retention(uuid,bigint,integer,integer),private.m5_record_incident(uuid,uuid,bigint,text,text,text),private.m5_set_suspension(uuid,bigint,boolean) from public,anon,authenticated,service_role;

-- Explicit new metadata classification. Never automatically export unknown tables.
insert into private.m5_export_catalog
 select 'private',c.relname,md5(string_agg(a.attname||':'||format_type(a.atttypid,a.atttypmod),',' order by a.attnum)),null,
 'Restricted operational incident/control metadata; no financial payloads or free-form personal content'
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped
 where n.nspname='private' and c.relname in ('m5_retention_settings','m5_control_receipts','m5_incidents','m5_incident_events') group by c.relname;
update private.m5_export_catalog set shape_hash=(select md5(string_agg(a.attname||':'||format_type(a.atttypid,a.atttypmod),',' order by a.attnum)) from pg_attribute a where a.attrelid='private.m5_pilot_control'::regclass and a.attnum>0 and not a.attisdropped)
 where schema_name='private' and table_name='m5_pilot_control';
