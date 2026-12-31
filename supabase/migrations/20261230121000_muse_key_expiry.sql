-- Muse keys created from now on expire after 90 days. Keys that already exist keep
-- expires_at null (no expiry), so the key in use keeps working until the person replaces it.
alter table private.integration_clients add column expires_at timestamptz;
alter table private.integration_clients alter column expires_at set default clock_timestamp() + interval '90 days';

-- The export catalog pins each table's shape.
update private.m5_export_catalog set shape_hash = (
  select md5(string_agg(attname||':'||format_type(atttypid,atttypmod), ',' order by attnum))
  from pg_attribute where attrelid = 'private.integration_clients'::regclass and attnum > 0 and not attisdropped)
where schema_name = 'private' and table_name = 'integration_clients';

do $$
declare d text; old_text text;
begin
  d := pg_get_functiondef('private.integration_resolve(text)'::regprocedure);
  old_text := 'and k.revoked_at is null;';
  if strpos(d, old_text) = 0 then raise exception 'integration_resolve: trecho não encontrado'; end if;
  execute replace(d, old_text, 'and k.revoked_at is null and (k.expires_at is null or k.expires_at > statement_timestamp());');

  d := pg_get_functiondef('public.list_integration_clients()'::regprocedure);
  old_text := '''revoked_at'', c.revoked_at)';
  if strpos(d, old_text) = 0 then raise exception 'list_integration_clients: trecho não encontrado'; end if;
  execute replace(d, old_text, '''revoked_at'', c.revoked_at, ''expires_at'', c.expires_at)');
end $$;
