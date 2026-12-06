-- The integration tables have no client grants. As with private.m5_initial_passwords, keep an
-- explicit restrictive policy as a second boundary in case a future migration grants access.
create policy integration_clients_no_client_access on private.integration_clients
as restrictive for all to anon, authenticated, service_role
using (false) with check (false);
create policy integration_secrets_no_client_access on private.integration_secrets
as restrictive for all to anon, authenticated, service_role
using (false) with check (false);

-- Covers both the space and the (space, default account) foreign keys.
create index integration_clients_space_account_idx on private.integration_clients (space_id, default_account_id);
