-- The table has no client grants. Keep an explicit restrictive policy as a
-- second boundary even if a future migration accidentally grants table access.
create policy m5_initial_passwords_no_client_access on private.m5_initial_passwords
as restrictive for all to anon, authenticated, service_role
using (false) with check (false);
