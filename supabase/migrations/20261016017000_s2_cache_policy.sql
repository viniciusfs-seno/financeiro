-- Technical proof cache is never client-readable/writable, even if a future
-- grant or permissive policy is accidentally added. Definer owner may maintain it.
create policy cache_no_client_access on private.card_validation_cache as restrictive
 for all to anon,authenticated using(false) with check(false);
