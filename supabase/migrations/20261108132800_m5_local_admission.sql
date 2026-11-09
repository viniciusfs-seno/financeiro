-- Local-only simulated pilot control. Default preserves the synthetic harness;
-- enabling a real pilot, invitations to third parties and hosted Auth are not authorized.
create table private.m5_pilot_control (
 singleton boolean primary key default true check(singleton), enabled boolean not null default false,
 suspended boolean not null default false
);
insert into private.m5_pilot_control(singleton) values(true);
create table private.m5_invitations (
 id uuid primary key default gen_random_uuid(),email text not null check(email ~ '^[a-zA-Z0-9.+_-]+@example[.]invalid$'),
 token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null default statement_timestamp()+interval '7 days',
 state text not null default 'pending' check(state in ('pending','accepted','revoked')),
 accepted_by uuid references auth.users(id),created_at timestamptz not null default statement_timestamp()
);
create unique index m5_invitation_pending_email on private.m5_invitations(lower(email)) where state='pending';
create index m5_invitation_accepted_user on private.m5_invitations(accepted_by);
create table private.m5_participants (
 user_id uuid primary key references auth.users(id),invitation_id uuid not null unique references private.m5_invitations(id),
 state text not null check(state in ('active','revoked')),revision bigint not null default 1 check(revision>0),
 accepted_at timestamptz not null default statement_timestamp(),revoked_at timestamptz,
 constraint m5_participant_revocation_state check((state='active')=(revoked_at is null))
);
do $$declare t text;begin
 foreach t in array array['m5_pilot_control','m5_invitations','m5_participants'] loop
  execute format('alter table private.%I enable row level security',t);
  execute format('create policy m5_no_direct_client_access on private.%I as restrictive for all to anon,authenticated using(false) with check(false)',t);
  execute format('revoke all on private.%I from public,anon,authenticated,service_role',t);
 end loop;
end $$;

-- Operator-only function: never granted to a browser/API role.
create function private.m5_issue_invitation(p_email text,p_token text) returns uuid
language plpgsql set search_path='' as $$
declare id uuid;
begin
 if p_email is null or p_email !~ '^[a-zA-Z0-9.+_-]+@example[.]invalid$' or p_token is null or p_token !~ '^[a-f0-9]{64}$' then
  raise exception 'LOCAL_SYNTHETIC_INVITATION_REQUIRED' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('m5:pilot:capacity',0));
 if exists(select 1 from private.m5_participants p join auth.users u on u.id=p.user_id where p.state='active' and lower(u.email)=lower(p_email)) then
  raise exception 'PARTICIPANT_ALREADY_ACTIVE' using errcode='42501';end if;
 update private.m5_invitations set state='revoked' where lower(email)=lower(p_email) and state='pending';
 if (select count(*) from private.m5_participants where state='active')+
    (select count(*) from private.m5_invitations where state='pending' and expires_at>statement_timestamp())>=5 then
  raise exception 'PILOT_CAPACITY_LIMIT' using errcode='54000';end if;
 insert into private.m5_invitations(email,token_hash) values(lower(p_email),encode(sha256(convert_to(p_token,'UTF8')),'hex')) returning m5_invitations.id into id;
 return id;
end $$;

create function public.accept_local_beta_invitation(p_token text) returns jsonb
language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare actor uuid:=auth.uid();email text;i private.m5_invitations;sid uuid;participant private.m5_participants;
begin
 if actor is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception 'INVITATION_UNAVAILABLE' using errcode='42501';end if;
 begin sid:=(auth.jwt()->>'session_id')::uuid;exception when invalid_text_representation then raise exception 'AUTH_REQUIRED' using errcode='42501';end;
 if sid is null or not exists(select 1 from auth.sessions where id=sid and user_id=actor and (not_after is null or not_after>statement_timestamp())) then
  raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
 select lower(u.email) into email from auth.users u where u.id=actor and u.email_confirmed_at is not null;
 perform pg_advisory_xact_lock(hashtextextended('m5:pilot:capacity',0));
 perform pg_advisory_xact_lock(hashtextextended('m5:access:'||actor::text,0));
 select * into i from private.m5_invitations where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') for update;
 if not found or i.email is distinct from email or i.state='revoked' or i.expires_at<=statement_timestamp() then
  raise exception 'INVITATION_UNAVAILABLE' using errcode='42501';end if;
 select * into participant from private.m5_participants where user_id=actor;
 if i.state='accepted' then
  if i.accepted_by=actor and participant.invitation_id=i.id and participant.state='active' then
   return jsonb_build_object('version',1,'accepted',true,'replayed',true);
  end if;
  raise exception 'INVITATION_UNAVAILABLE' using errcode='42501';
 end if;
 if participant.user_id is not null or (select count(*) from private.m5_participants where state='active')>=5 then
  raise exception 'PARTICIPANT_NOT_ELIGIBLE' using errcode='42501';end if;
 insert into private.m5_participants(user_id,invitation_id,state) values(actor,i.id,'active');
 update private.m5_invitations set state='accepted',accepted_by=actor where id=i.id;
 return jsonb_build_object('version',1,'accepted',true,'replayed',false);
end $$;

create function private.m5_revoke_participant(p_user uuid) returns void language plpgsql set search_path='' as $$
begin
 -- Exclusive lock waits for already authorized API transactions to finish.
 perform pg_advisory_xact_lock(hashtextextended('m5:access:'||p_user::text,0));
 update private.m5_participants set state='revoked',revoked_at=coalesce(revoked_at,statement_timestamp()),revision=revision+1 where user_id=p_user and state='active';
end $$;

create function public.m5_request_gate() returns void language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare actor uuid:=auth.uid();control private.m5_pilot_control;p private.m5_participants;sid uuid;
begin
 if current_setting('request.path',true) in ('/rpc/get_personal_privacy_package','/rpc/request_personal_privacy_package','/rpc/revoke_personal_privacy_package') then
  perform set_config('response.headers','[{"Cache-Control":"no-store, private"},{"Pragma":"no-cache"}]',true);
 end if;
 select * into control from private.m5_pilot_control where singleton;
 if actor is not null then
  perform pg_advisory_xact_lock_shared(hashtextextended('m5:access:'||actor::text,0));
  -- VOLATILE: read again after lock wait, not from a pre-wait stable snapshot.
  select * into p from private.m5_participants where user_id=actor;
 end if;
 -- Leaving the pilot does not remove the right to obtain own data. This
 -- narrow channel still requires fresh proof; a pre-revocation session fails.
 if current_setting('request.path',true) in ('/rpc/get_personal_privacy_package','/rpc/request_personal_privacy_package','/rpc/revoke_personal_privacy_package') then
  perform private.m5_recent_actor();
  if p.state='revoked' and not exists(select 1 from auth.sessions s
    where s.id=(auth.jwt()->>'session_id')::uuid and s.user_id=actor and s.created_at>p.revoked_at) then
   raise exception 'NEW_RIGHTS_AUTHENTICATION_REQUIRED' using errcode='42501';end if;
  return;
 end if;
 if p.state='revoked' then raise exception 'PILOT_ACCESS_REVOKED' using errcode='42501';end if;
 if not control.enabled and p.user_id is null then return;end if;
 if control.suspended then raise exception 'PILOT_SUSPENDED' using errcode='42501';end if;
 if actor is null then raise exception 'PILOT_ACCESS_REQUIRED' using errcode='42501';end if;
 begin sid:=(auth.jwt()->>'session_id')::uuid;exception when invalid_text_representation then raise exception 'AUTH_REQUIRED' using errcode='42501';end;
 if sid is null or not exists(select 1 from auth.sessions where id=sid and user_id=actor and (not_after is null or not_after>statement_timestamp())) then
  raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
 if current_setting('request.path',true)='/rpc/accept_local_beta_invitation' then return;end if;
 if p.state is distinct from 'active' then raise exception 'PILOT_ACCESS_REQUIRED' using errcode='42501';end if;
end $$;
revoke all on function private.m5_issue_invitation(text,text),private.m5_revoke_participant(uuid) from public,anon,authenticated,service_role;
revoke all on function public.accept_local_beta_invitation(text),public.m5_request_gate() from public,anon,authenticated,service_role;
grant execute on function public.accept_local_beta_invitation(text) to authenticated;
-- This hook reveals no data and writes nothing. Anon has no EXECUTE and thus
-- fails before any API resource. Existing RLS/ACL remains mandatory.
grant execute on function public.m5_request_gate() to authenticated;
alter role authenticator set pgrst.db_pre_request='public.m5_request_gate';
notify pgrst,'reload config';

create or replace function private.m5_security_metadata(actor uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('participant',(select jsonb_build_object('state',p.state,'revision',p.revision::text,
  'accepted_at',p.accepted_at,'revoked_at',p.revoked_at) from private.m5_participants p where p.user_id=actor),
 'invitations',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'state',i.state,'created_at',i.created_at,'expires_at',i.expires_at)
  order by i.created_at,i.id),'[]'::jsonb) from private.m5_invitations i
  where lower(i.email)=(select lower(u.email) from auth.users u where u.id=actor)));
$$;

-- Credentials and pilot control are not part of a personal financial export.
insert into private.m5_export_catalog
 select 'private',c.relname,md5(string_agg(a.attname||':'||format_type(a.atttypid,a.atttypmod),',' order by a.attnum)),null,
 'Restricted admission/security ledger; export own admission metadata explicitly, never invitation credentials'
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped
 where n.nspname='private' and c.relname in ('m5_pilot_control','m5_invitations','m5_participants') group by c.relname;
