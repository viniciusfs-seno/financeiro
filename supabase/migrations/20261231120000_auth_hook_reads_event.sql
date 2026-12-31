-- Same behaviour as 20261230120000. Supabase passes the event to every Auth hook and this one
-- refuses all new accounts without reading it, which db lint reports as an unused parameter.
create or replace function public.hook_before_user_created(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform event;
  if exists (select 1 from private.m5_pilot_control where singleton and enabled) then
    return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'Cadastro fechado.'));
  end if;
  return '{}'::jsonb;
end $$;
