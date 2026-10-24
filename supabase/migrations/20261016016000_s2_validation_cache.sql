-- Revalidate each dirty graph once, not once per deferred row. This is an
-- private, transaction-keyed proof cache, never a user-set GUC or balance.
-- Unlogged contents are disposable proofs; losing them only forces revalidation.
create unlogged table private.card_validation_cache(
 transaction_id xid8 not null, card_id uuid not null,
 dirty_epoch bigint not null, validated_epoch bigint,
 primary key(transaction_id,card_id)
);
alter table private.card_validation_cache enable row level security;
revoke all on private.card_validation_cache from public,anon,authenticated;

create function private.ensure_card_validation_cache() returns void
language plpgsql security definer set search_path='' as $$
begin
 -- No external cleanup service. Other active transactions' uncommitted proofs
 -- are invisible; SKIP LOCKED avoids contention between concurrent cleaners.
 delete from private.card_validation_cache cache where (cache.transaction_id,cache.card_id) in
  (select stale.transaction_id,stale.card_id from private.card_validation_cache stale
   where stale.transaction_id<>pg_catalog.pg_current_xact_id()
   order by stale.transaction_id,stale.card_id for update skip locked limit 1000);
end $$;

create function private.dirty_card_integrity() returns trigger
language plpgsql security definer set search_path='' as $$
declare card uuid;
begin
 if tg_table_name='journal_lines' then
  select id into card from public.credit_cards where liability_account_id=new.account_id;
  if card is null then select card_id into card from public.card_transactions where entry_id=new.entry_id;end if;
 elsif tg_table_name='journal_entries' then
  select card_id into card from public.card_transactions where entry_id=new.id;
 elsif tg_table_name in('card_items','card_classifications') then
  select card_id into card from public.card_transactions where id=new.transaction_id;
 elsif tg_table_name='credit_cards' then card:=new.id;
 else card:=new.card_id;end if;
 if card is not null then
  perform private.ensure_card_validation_cache();
  insert into private.card_validation_cache(transaction_id,card_id,dirty_epoch) values(pg_catalog.pg_current_xact_id(),card,1)
   on conflict(transaction_id,card_id) do update set dirty_epoch=private.card_validation_cache.dirty_epoch+1;
 end if;
 return new;
end $$;
do $migration$
declare t text; definition text; source_body text;
 before_marker text:=' select * into strict c from public.credit_cards where id=card;';
 after_marker text:=E' return null;\nend';
begin
 foreach t in array array['credit_cards','card_operations','card_settings','card_cycle_versions','card_invoices',
  'card_transactions','card_items','card_classifications','card_credit_audits','journal_entries','journal_lines'] loop
  -- BEFORE is essential: invalidation must precede even an immediate constraint.
  execute format('create trigger card_integrity_dirty before insert on public.%I for each row execute function private.dirty_card_integrity()',t);
 end loop;
 -- pg_get_functiondef preserves CRLF inside the dollar-quoted body. Normalize
 -- only CRLF, not arbitrary whitespace or SQL, before checking and patching.
 definition:=replace(pg_catalog.pg_get_functiondef('private.require_card_integrity()'::regprocedure),E'\r\n',E'\n');
 select replace(prosrc,E'\r\n',E'\n') into strict source_body from pg_catalog.pg_proc
  where oid='private.require_card_integrity()'::regprocedure;
 -- Pin the ENTIRE reviewed body from migration 120, not the deparser's header.
 -- A changed guard must be reviewed even when both insertion markers survive.
 if pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(source_body,'UTF8')),'hex')
    <> '09bcb7002e8ec80c15f355ed4eea1da7ea3d2fd09cf29ea9744de4bae40fd67c'
  or (length(definition)-length(replace(definition,before_marker,'')))/length(before_marker)<>1
  or (length(definition)-length(replace(definition,after_marker,'')))/length(after_marker)<>1 then
  raise exception 'Contrato da guarda S2 mudou; revisar otimização antes de aplicar';
 end if;
 definition:=replace(definition,before_marker,$patch$
 perform private.ensure_card_validation_cache();
 insert into private.card_validation_cache(transaction_id,card_id,dirty_epoch) values(pg_catalog.pg_current_xact_id(),card,1) on conflict(transaction_id,card_id) do nothing;
 if exists(select 1 from private.card_validation_cache where transaction_id=pg_catalog.pg_current_xact_id() and card_id=card and validated_epoch=dirty_epoch) then return null;end if;
$patch$||before_marker);
 definition:=replace(definition,after_marker,$patch$
 update private.card_validation_cache set validated_epoch=dirty_epoch where transaction_id=pg_catalog.pg_current_xact_id() and card_id=card;
$patch$||after_marker);
 execute definition;
end $migration$;
revoke all on all functions in schema private from public,anon,authenticated;
