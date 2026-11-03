-- The initial backfill precedes CREATE TRIGGER. A pre-Central M1 transaction
-- can commit while that DDL waits, after the initial snapshot was collected.
-- Reconcile AFTER all synchronizers are installed, with both projection tables
-- and the derived index closed to concurrent DML for this transaction.
-- No financial facts, allocations, releases, receipts or history are changed.
do $$ begin
lock table public.recurrence_origins, public.payable_allocations,
 public.payable_allocation_releases, private.central_origin_claims
 in share row exclusive mode;

delete from private.central_origin_claims c
where not exists (
 select 1 from public.recurrence_origins o
 where c.source_kind='recurrence' and o.space_id=c.space_id and o.kind=c.kind
  and coalesce(o.bank_line_id,o.card_transaction_id)=c.canonical_id
  and o.current_allocation_id=c.allocation_id
) and not exists (
 select 1 from public.payable_allocations a
 where c.source_kind='payable' and a.space_id=c.space_id and a.kind=c.kind
  and a.canonical_id=c.canonical_id and a.id=c.allocation_id
  and not exists(select 1 from public.payable_allocation_releases r
   where r.space_id=a.space_id and r.allocation_id=a.id)
);

-- No ON CONFLICT suppression: conflicting projection destinations must fail the
-- installation atomically, not pick one obligation or silently hide corruption.
insert into private.central_origin_claims(space_id,kind,canonical_id,source_kind,allocation_id)
select e.space_id,e.kind,e.canonical_id,e.source_kind,e.allocation_id
from (
 select space_id,kind,coalesce(bank_line_id,card_transaction_id) canonical_id,
  'recurrence'::text source_kind,current_allocation_id allocation_id
 from public.recurrence_origins where current_allocation_id is not null
 union all
 select a.space_id,a.kind,a.canonical_id,'payable',a.id
 from public.payable_allocations a
 where not exists(select 1 from public.payable_allocation_releases r
  where r.space_id=a.space_id and r.allocation_id=a.id)
) e
where not exists(select 1 from private.central_origin_claims c
 where (c.space_id,c.kind,c.canonical_id,c.source_kind,c.allocation_id)=
       (e.space_id,e.kind,e.canonical_id,e.source_kind,e.allocation_id));

-- Existing exact-set constraint triggers validate each inserted/deleted key at
-- COMMIT. Locks are released only after that successful COMMIT.
end $$;
