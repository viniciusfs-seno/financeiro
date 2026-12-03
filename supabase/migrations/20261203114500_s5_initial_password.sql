-- Initial passwords are issued by an operator only. Neither the password nor
-- its fingerprint is part of a participant's financial profile or export.
create table private.m5_initial_passwords (
  user_id uuid primary key references auth.users(id) on delete cascade,
  fingerprint bytea check (octet_length(fingerprint)=32),
  expires_at timestamptz not null,
  rotated_at timestamptz,
  check ((rotated_at is null) = (fingerprint is not null))
);
alter table private.m5_initial_passwords enable row level security;
revoke all on private.m5_initial_passwords from public,anon,authenticated,service_role;

create function private.m5_arm_initial_password(p_user uuid) returns void
language plpgsql set search_path='' set statement_timeout='8s' as $$
declare stored_hash text;
begin
  perform pg_advisory_xact_lock(hashtextextended('m5:access:'||p_user::text,0));
  if not exists(select 1 from private.m5_pilot_control where singleton and hosted and enabled and suspended for share)
     or exists(select 1 from private.m5_participants where user_id=p_user) then
    raise exception 'INITIAL_PASSWORD_PROVISIONING_UNAVAILABLE' using errcode='42501';
  end if;
  select encrypted_password into stored_hash from auth.users where id=p_user and not is_anonymous;
  if nullif(stored_hash,'') is null then
    raise exception 'INITIAL_PASSWORD_UNAVAILABLE' using errcode='42501';
  end if;
  insert into private.m5_initial_passwords(user_id,fingerprint,expires_at)
  values(p_user,sha256(convert_to(stored_hash,'UTF8')),statement_timestamp()+interval '7 days')
  on conflict(user_id) do update set fingerprint=excluded.fingerprint,expires_at=excluded.expires_at,rotated_at=null;
end $$;

create function public.complete_pilot_initial_password() returns boolean
language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare actor uuid:=auth.uid(); sid uuid; stored_hash text; setup private.m5_initial_passwords;
begin
  if actor is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  begin sid:=(auth.jwt()->>'session_id')::uuid;exception when invalid_text_representation then raise exception 'AUTH_REQUIRED' using errcode='42501';end;
  if not exists(select 1 from auth.sessions where id=sid and user_id=actor and (not_after is null or not_after>statement_timestamp())) then
    raise exception 'AUTH_REQUIRED' using errcode='42501';
  end if;
  select * into setup from private.m5_initial_passwords where user_id=actor for update;
  if not found then raise exception 'INITIAL_PASSWORD_UNAVAILABLE' using errcode='42501';end if;
  if setup.rotated_at is not null then return true;end if;
  if setup.expires_at<=statement_timestamp() then raise exception 'PILOT_PASSWORD_EXPIRED' using errcode='42501';end if;
  select encrypted_password into stored_hash from auth.users where id=actor and email_confirmed_at is not null;
  if nullif(stored_hash,'') is null or setup.fingerprint=sha256(convert_to(stored_hash,'UTF8')) then
    raise exception 'PILOT_PASSWORD_CHANGE_REQUIRED' using errcode='42501';
  end if;
  update private.m5_initial_passwords set rotated_at=clock_timestamp(),fingerprint=null where user_id=actor;
  return true;
end $$;

-- The password-change RPC is the only PostgREST operation an enrolled account
-- can use before rotation. A session from before completion is also denied.
create or replace function public.m5_request_gate() returns void
language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare actor uuid:=auth.uid();control private.m5_pilot_control;p private.m5_participants;sid uuid;
  setup private.m5_initial_passwords; request_path text:=current_setting('request.path',true);
begin
  if request_path in ('/rpc/get_personal_privacy_package','/rpc/request_personal_privacy_package','/rpc/revoke_personal_privacy_package') then
    perform set_config('response.headers','[{"Cache-Control":"no-store, private"},{"Pragma":"no-cache"}]',true);
  end if;
  select * into control from private.m5_pilot_control where singleton;
  if actor is not null then
    if request_path='/rpc/accept_local_beta_invitation' then
      perform pg_advisory_xact_lock(hashtextextended('m5:pilot:capacity',0));
      perform pg_advisory_xact_lock(hashtextextended('m5:access:'||actor::text,0));
    else
      perform pg_advisory_xact_lock_shared(hashtextextended('m5:access:'||actor::text,0));
    end if;
    select * into p from private.m5_participants where user_id=actor;
    select * into setup from private.m5_initial_passwords where user_id=actor;
    if found then
      if request_path='/rpc/complete_pilot_initial_password' then return;end if;
      if setup.rotated_at is null then
        if setup.expires_at<=statement_timestamp() then raise exception 'PILOT_PASSWORD_EXPIRED' using errcode='42501';end if;
        raise exception 'PILOT_PASSWORD_CHANGE_REQUIRED' using errcode='42501';
      end if;
      begin sid:=(auth.jwt()->>'session_id')::uuid;exception when invalid_text_representation then raise exception 'AUTH_REQUIRED' using errcode='42501';end;
      if not exists(select 1 from auth.sessions where id=sid and user_id=actor and created_at>setup.rotated_at
          and (not_after is null or not_after>statement_timestamp())) then
        raise exception 'PILOT_PASSWORD_SIGN_IN_AGAIN' using errcode='42501';
      end if;
    end if;
  end if;
  if request_path in ('/rpc/get_personal_privacy_package','/rpc/request_personal_privacy_package','/rpc/revoke_personal_privacy_package') then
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
  if not exists(select 1 from auth.sessions where id=sid and user_id=actor and (not_after is null or not_after>statement_timestamp())) then
    raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  if request_path='/rpc/accept_local_beta_invitation' then return;end if;
  if p.state is distinct from 'active' then raise exception 'PILOT_ACCESS_REQUIRED' using errcode='42501';end if;
end $$;

revoke all on function private.m5_arm_initial_password(uuid), public.complete_pilot_initial_password()
  from public,anon,authenticated,service_role;
grant execute on function public.complete_pilot_initial_password() to authenticated;

insert into private.m5_export_catalog
select 'private','m5_initial_passwords',md5(string_agg(attname||':'||format_type(atttypid,atttypmod),',' order by attnum)),null,
  'Authentication credential fingerprint and first password enforcement; never export credential material'
from pg_attribute where attrelid='private.m5_initial_passwords'::regclass and attnum>0 and not attisdropped;

notify pgrst,'reload schema';
