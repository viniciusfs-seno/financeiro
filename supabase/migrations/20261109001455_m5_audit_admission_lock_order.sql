-- AM5-01: admission hook and writer use one lock order.
create or replace function public.m5_request_gate() returns void language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare actor uuid:=auth.uid();control private.m5_pilot_control;p private.m5_participants;sid uuid;
begin
 if current_setting('request.path',true) in ('/rpc/get_personal_privacy_package','/rpc/request_personal_privacy_package','/rpc/revoke_personal_privacy_package') then
  perform set_config('response.headers','[{"Cache-Control":"no-store, private"},{"Pragma":"no-cache"}]',true);
 end if;
 select * into control from private.m5_pilot_control where singleton;
 if actor is not null then
  if current_setting('request.path',true)='/rpc/accept_local_beta_invitation' then
   -- Match the writer order; never upgrade a shared actor lock.
   perform pg_advisory_xact_lock(hashtextextended('m5:pilot:capacity',0));
   perform pg_advisory_xact_lock(hashtextextended('m5:access:'||actor::text,0));
  else
   perform pg_advisory_xact_lock_shared(hashtextextended('m5:access:'||actor::text,0));
  end if;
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
