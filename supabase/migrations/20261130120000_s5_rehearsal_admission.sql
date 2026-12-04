-- Compatibility guard for the synthetic HTTPS profile. The existing
-- PostgREST hook still enforces finance access on every individual request.
create function public.confirm_beta_financial_access() returns boolean
language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare actor uuid:=auth.uid();control private.m5_pilot_control;p private.m5_participants;
begin
 if actor is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
 perform public.m5_request_gate();
 select * into control from private.m5_pilot_control where singleton;
 if control.enabled is distinct from true or control.suspended is distinct from false then
  raise exception 'PILOT_PROFILE_UNAVAILABLE' using errcode='42501';end if;
 select * into p from private.m5_participants where user_id=actor;
 if p.state is distinct from 'active' then raise exception 'PILOT_ACCESS_REQUIRED' using errcode='42501';end if;
 return true;
end $$;
revoke all on function public.confirm_beta_financial_access() from public,anon,authenticated,service_role;
grant execute on function public.confirm_beta_financial_access() to authenticated;
