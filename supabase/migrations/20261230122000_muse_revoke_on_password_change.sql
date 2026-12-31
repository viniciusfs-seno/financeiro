-- Changing or resetting the password revokes that person's Muse keys: a key created with a
-- stolen session must not survive the recovery. Only future changes; nothing is revoked now.
-- Kept apart from the expiry migration so it can be applied or skipped on its own.
create function private.integration_revoke_on_password_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update private.integration_clients set revoked_at = clock_timestamp(),
      can_read_movements = false, read_enabled_at = null, read_terms_version = null
    where user_id = new.id and revoked_at is null;
  return null;
end $$;
revoke all on function private.integration_revoke_on_password_change() from public, anon, authenticated, service_role;
create trigger financeiro_revoke_integration_keys after update of encrypted_password on auth.users
  for each row when (old.encrypted_password is distinct from new.encrypted_password)
  execute function private.integration_revoke_on_password_change();
