-- Individual access control. The list of authorized people already exists:
-- private.m5_participants (at most two in hosted mode), enforced on every API request by
-- public.m5_request_gate. This migration closes the two places left around that list.

-- 1. The privacy-package RPCs returned from the gate before looking at the list, so any
-- account with a recent sign-in could call them. Leaving the pilot still keeps the right to
-- obtain own data (revoked participants have a row); never admitted accounts do not.
do $$
declare d text := pg_get_functiondef('public.m5_request_gate()'::regprocedure);
  old_text text := 'perform private.m5_recent_actor();';
begin
  if strpos(d, old_text) = 0 then raise exception 'm5_request_gate: trecho não encontrado'; end if;
  execute replace(d, old_text,
    'if control.enabled and p.user_id is null then raise exception ''PILOT_ACCESS_REQUIRED'' using errcode=''42501'';end if;
    ' || old_text);
end $$;

-- 2. Defense in depth for public sign-up being switched on by mistake: while the pilot control
-- is enabled, Auth creates no new account. Inert until the hook is turned on in Auth settings.
-- Verified locally: the hook covers sign-up, OTP and invitations, not admin "create user",
-- so the operator can still create an account on purpose and admit it.
create function public.hook_before_user_created(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.m5_pilot_control where singleton and enabled) then
    return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'Cadastro fechado.'));
  end if;
  return '{}'::jsonb;
end $$;
revoke all on function public.hook_before_user_created(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
