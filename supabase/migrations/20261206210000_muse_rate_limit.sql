-- Muse: per-key rate limit. A leaked key can create at most 30 requests per minute and 500 per
-- day before the owner revokes it. Requests are counted per key in one-minute windows; a refused
-- request rolls back with its transaction, so it never consumes quota.

create table private.integration_usage (
  client_id uuid not null references private.integration_clients(id) on delete cascade,
  window_start timestamptz not null,
  requests integer not null check (requests > 0),
  primary key (client_id, window_start)
);
alter table private.integration_usage enable row level security;
revoke all on private.integration_usage from public, anon, authenticated, service_role;
create policy integration_usage_no_client_access on private.integration_usage
as restrictive for all to anon, authenticated, service_role
using (false) with check (false);

insert into private.m5_export_catalog
select 'private', 'integration_usage', md5(string_agg(attname||':'||format_type(atttypid,atttypmod), ',' order by attnum)), null,
  'Operational request counters for the integration rate limit, kept for two days'
from pg_attribute where attrelid = 'private.integration_usage'::regclass and attnum > 0 and not attisdropped;

-- Same resolution as before, plus the rate limit after the key and the person are accepted.
create or replace function private.integration_resolve(p_token_hash text) returns private.integration_clients
language plpgsql set search_path = '' as $$
declare c private.integration_clients; v_window timestamptz := date_trunc('minute', clock_timestamp()); v_minute integer; v_day bigint;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'INTEGRATION_UNAUTHORIZED' using errcode = '28000'; end if;
  select k.* into c from private.integration_secrets s join private.integration_clients k on k.id = s.client_id
    where s.token_hash = decode(p_token_hash, 'hex') and k.revoked_at is null;
  if not found then raise exception 'INTEGRATION_UNAUTHORIZED' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock_shared(hashtextextended('m5:access:'||c.user_id::text, 0));
  if not private.integration_actor_allowed(c.user_id) then
    raise exception 'INTEGRATION_ACCESS_DENIED' using errcode = '42501'; end if;
  insert into private.integration_usage as u (client_id, window_start, requests) values (c.id, v_window, 1)
    on conflict (client_id, window_start) do update set requests = u.requests + 1 returning u.requests into v_minute;
  select sum(requests) into v_day from private.integration_usage
    where client_id = c.id and window_start > v_window - interval '1 day';
  if v_minute > 30 or v_day > 500 then
    raise exception 'INTEGRATION_RATE_LIMITED' using errcode = '54000'; end if;
  delete from private.integration_usage where client_id = c.id and window_start < v_window - interval '2 days';
  perform set_config('request.jwt.claim.sub', c.user_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', c.user_id, 'role', 'authenticated',
    'integration_client_id', c.id)::text, true);
  if (public.get_personal_onboarding_context()->>'space_id') is distinct from c.space_id::text then
    raise exception 'INTEGRATION_ACCESS_DENIED' using errcode = '42501'; end if;
  update private.integration_clients set last_used_at = clock_timestamp() where id = c.id;
  return c;
end $$;
revoke all on function private.integration_resolve(text) from public, anon, authenticated, service_role;
