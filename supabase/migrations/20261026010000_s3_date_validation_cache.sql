-- S3's 500-row atomic batch must fit the existing Data API deadline. Cache only
-- proof that a zone name exists, never authorization, today's date or balances.
-- Refuse to optimize an unexpected S1 helper; normalize CRLF in its source body.
do $contract$
declare original record;
begin
 select p.*,l.lanname into strict original from pg_catalog.pg_proc p
  join pg_catalog.pg_language l on l.oid=p.prolang
  where p.oid='private.validate_operation_date(uuid,date)'::regprocedure;
 if original.lanname<>'plpgsql' or original.provolatile<>'s' or original.prosecdef
  or original.prorettype<>'void'::regtype or original.proconfig is distinct from array['search_path=""']::text[]
  or pg_catalog.md5(replace(original.prosrc,E'\r\n',E'\n'))<>'3d1fbf485c5ce15189b7cfac34b47547' then
  raise exception 'Contrato do validador de datas S1 mudou; revisar otimização S3' using errcode='P0001';
 end if;
end $contract$;

create unlogged table private.import_date_validation_cache(
 transaction_id xid8 not null,space_id uuid not null,zone_name text not null,
 primary key(transaction_id,space_id,zone_name)
);
alter table private.import_date_validation_cache enable row level security;
create policy import_date_validation_cache_deny_clients on private.import_date_validation_cache
 as restrictive for all to anon,authenticated using(false) with check(false);
revoke all on private.import_date_validation_cache from public,anon,authenticated;

create function private.prime_import_date_validation(p_space uuid) returns void
language plpgsql set search_path='' as $$
declare zone text;
begin
 -- Only completed transactions' proofs are visible. Concurrent cleanup must
 -- never wait for another transaction's cache rows or remove its active proof.
 delete from private.import_date_validation_cache cache where (cache.transaction_id,cache.space_id,cache.zone_name) in
  (select stale.transaction_id,stale.space_id,stale.zone_name from private.import_date_validation_cache stale
   where stale.transaction_id<>pg_catalog.pg_current_xact_id()
   order by stale.transaction_id,stale.space_id,stale.zone_name for update skip locked limit 1000);
 select timezone into zone from public.financial_spaces where id=p_space and owner_user_id=auth.uid();
 if zone is null or (position('/' in zone)=0 and zone<>'UTC') then
  raise exception 'Fuso inválido' using errcode='22023',detail='INVALID_INPUT';
 end if;
 if exists(select 1 from private.import_date_validation_cache where transaction_id=pg_catalog.pg_current_xact_id() and space_id=p_space and zone_name=zone) then return;end if;
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=zone) then
  raise exception 'Fuso inválido' using errcode='22023',detail='INVALID_INPUT';
 end if;
 insert into private.import_date_validation_cache values(pg_catalog.pg_current_xact_id(),p_space,zone) on conflict do nothing;
end $$;
revoke all on function private.prime_import_date_validation(uuid) from public,anon,authenticated;

-- The signature, stability, owner predicate and financial-day rule stay intact.
-- Standalone S1 calls without a private proof use the original catalog check.
create or replace function private.validate_operation_date(p_space uuid,p_date date) returns void
language plpgsql stable set search_path='' as $$
declare v_zone text;
begin
 select timezone into v_zone from public.financial_spaces where id=p_space and owner_user_id=auth.uid();
 if v_zone is null or (position('/' in v_zone)=0 and v_zone<>'UTC') then
  raise exception 'Fuso inválido' using errcode='22023',detail='INVALID_INPUT';
 end if;
 if not exists(select 1 from private.import_date_validation_cache
  where transaction_id=pg_catalog.pg_current_xact_id_if_assigned() and space_id=p_space and zone_name=v_zone) then
  if not exists(select 1 from pg_catalog.pg_timezone_names where name=v_zone) then
   raise exception 'Fuso inválido' using errcode='22023',detail='INVALID_INPUT';
  end if;
 end if;
 if p_date>(statement_timestamp() at time zone v_zone)::date then
  raise exception 'Data futura não permitida' using errcode='22023',detail='INVALID_INPUT';
 end if;
end $$;
