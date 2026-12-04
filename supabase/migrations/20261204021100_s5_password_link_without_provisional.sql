-- Email verification can clear an unconfirmed user's provisional password.
-- A verified identity can start setup without it, but completion still needs a new password.
create or replace function public.manage_pilot_password_link(p_user uuid,p_fingerprint text default null)
returns text language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare setup private.m5_initial_passwords; stored_hash text;
begin
  if auth.role() is distinct from 'service_role' then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('m5:access:'||p_user::text,0));
  select * into setup from private.m5_initial_passwords where user_id=p_user for update;
  if not found or not setup.link_required or setup.rotated_at is not null or setup.expires_at<=statement_timestamp() then return null; end if;
  if not exists(select from private.m5_pilot_control where singleton and hosted and enabled)
     or exists(select from private.m5_participants where user_id=p_user and state='revoked') then return null; end if;
  select encrypted_password into stored_hash from auth.users where id=p_user and email_confirmed_at is not null and not is_anonymous for update;
  if not found then return null; end if;
  if p_fingerprint is null then return coalesce(stored_hash,''); end if;
  if nullif(stored_hash,'') is null then return null; end if;
  if p_fingerprint !~ '^[0-9a-f]{64}$' or sha256(convert_to(stored_hash,'UTF8')) <> decode(p_fingerprint,'hex')
     or setup.fingerprint = decode(p_fingerprint,'hex') then return null; end if;
  update private.m5_initial_passwords set rotated_at=clock_timestamp(),fingerprint=null where user_id=p_user;
  return 'completed';
end $$;
