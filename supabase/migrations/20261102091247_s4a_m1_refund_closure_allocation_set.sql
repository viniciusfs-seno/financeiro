-- PR18 P2: a refund closure requires the complete historical/current allocation set.
-- Additive replacement only; financial writers, function ACL/owner and history remain unchanged.
create or replace function private.s4a_attendance(p_space uuid,p_slot jsonb,p_cutoff date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare evidence jsonb:=private.s4a_current_evidence(p_space,(p_slot->>'occurrence_id')::uuid);x jsonb;f jsonb;
 gross numeric:=0;net numeric:=0;refunded numeric;cap numeric;amount numeric;due numeric:=(p_slot->'due'->>'amount_minor')::numeric;
 estimate numeric:=(p_slot->'conditions'->'forecast'->>'amount_minor')::numeric;ids jsonb:='[]'::jsonb;invalid_ids jsonb:='[]'::jsonb;reasons text[]:=array[]::text[];
 enriched jsonb:='[]'::jsonb;valid boolean;closed boolean:=false;proof_ok boolean:=true;refund_ids jsonb;proof_ids jsonb;
 proof_count integer:=0;ack jsonb;ack_ok boolean:=false;state text;
begin
 if p_slot->'conditions'->'payment'->>'medium'<>'card' then net:=null; end if;
 for x in select value from jsonb_array_elements(evidence) loop
  f:=x->'source';cap:=(f->>'amount_minor')::numeric;amount:=(x->>'amount_minor')::numeric;
  valid:=(f->>'effective')::boolean and amount<=cap and f->>'direction'=p_slot->'conditions'->>'direction'
   and ((f->>'kind'='bank' and p_slot->'conditions'->'payment'->>'medium'='bank')
    or (f->>'kind'='card_purchase' and p_slot->'conditions'->'payment'->>'medium'='card'));
  if not valid then reasons:=array_append(reasons,'EVIDENCE_INVALID');invalid_ids:=invalid_ids||jsonb_build_array(x->'allocation_id');proof_ok:=false; end if;
  if (f->>'effective_on')::date>p_cutoff then valid:=false;proof_ok:=false; end if;
  ids:=ids||jsonb_build_array(x->'allocation_id');
  if valid then gross:=gross+amount; end if;
  if f->>'kind'='card_purchase' then
   select coalesce(sum((value->>'amount_minor')::numeric),0),coalesce(jsonb_agg(value->'id' order by value->>'id'),'[]') into refunded,refund_ids
    from jsonb_array_elements(f->'refunds') where (value->>'effective')::boolean and (value->>'effective_on')::date<=p_cutoff;
   if valid then
    if refunded>0 then reasons:=array_append(reasons,'REFUND_REVIEW'); end if;
    if refunded>cap then net:=null;reasons:=array_append(reasons,'REFUND_INVALID');
    elsif refunded>0 and amount<>cap then net:=null;
    elsif net is not null then net:=net+amount-refunded; end if;
   end if;
   select coalesce(jsonb_agg(to_jsonb(p.refund_transaction_id) order by p.refund_transaction_id),'[]') into proof_ids
    from public.recurrence_refund_proofs p where p.space_id=p_space and p.occurrence_id=(p_slot->>'occurrence_id')::uuid
     and p.closure_event_id=(p_slot->>'closure_event_id')::uuid and p.allocation_id=(x->>'allocation_id')::uuid;
   if refunded<>cap or proof_ids<>refund_ids or jsonb_array_length(proof_ids)=0 then proof_ok:=false; end if;
   proof_count:=proof_count+1;
  else proof_ok:=false;
  end if;
  enriched:=enriched||jsonb_build_array(x||jsonb_build_object('valid_at_cutoff',valid));
 end loop;
 closed:=p_slot->>'closure_event_id' is not null and proof_ok and proof_count>0 and proof_count=jsonb_array_length(evidence)
  -- Compare complete allocation SETS, not proof-row counts or only survivors.
 -- One allocation can have several legitimate refund proof rows.
 and not exists (
  with proven as (
   select distinct p.allocation_id from public.recurrence_refund_proofs p
   where p.space_id=p_space and p.occurrence_id=(p_slot->>'occurrence_id')::uuid
    and p.closure_event_id=(p_slot->>'closure_event_id')::uuid
  ), current_allocations as (
   select (item->>'allocation_id')::uuid allocation_id from jsonb_array_elements(evidence) item
  )
  (select allocation_id from proven except select allocation_id from current_allocations)
  union all
  (select allocation_id from current_allocations except select allocation_id from proven)
 )
 and exists(select 1 from public.recurrence_events ev join public.recurrence_operation_receipts r
   on r.space_id=ev.space_id and r.request_id=ev.operation_id where ev.space_id=p_space and ev.id=(p_slot->>'closure_event_id')::uuid
   and ev.event_type='refund_closed' and r.request_payload->'arguments'->>'p_obligation_closed_confirmed'='true');
 if closed then reasons:=array_remove(reasons,'REFUND_REVIEW');net:=0;
 elsif p_slot->>'closure_event_id' is not null then reasons:=array_append(reasons,'CLOSURE_PROOF_INVALID');end if;
 if p_slot->>'intent'='waived' and gross>0 then reasons:=array_append(reasons,'WAIVER_WITH_EVIDENCE'); end if;
 select coalesce(jsonb_agg(value order by value#>>'{}'),'[]') into ids from jsonb_array_elements(ids);
 if due is not null and gross>due then
  select receipt.result->'result'->'excess_acknowledgement' into ack
   from public.recurrence_events ev join public.recurrence_operation_receipts receipt on receipt.space_id=ev.space_id and receipt.request_id=ev.operation_id
   where ev.space_id=p_space and ev.occurrence_id=(p_slot->>'occurrence_id')::uuid
    and receipt.result->'result'->'excess_acknowledgement'<>'null'::jsonb order by ev.entity_revision desc limit 1;
  ack_ok:=coalesce(ack->>'due_minor'=due::text and ack->>'effective_minor'=gross::text and ack->'allocation_ids'=ids,false);
  if not ack_ok then reasons:=array_append(reasons,'EXCESS_REVIEW');end if;
 end if;
 select coalesce(array_agg(distinct z order by z),array[]::text[]) into reasons from unnest(reasons) z;
 state:=case when cardinality(reasons)>0 then case when due is not null and gross>due then 'excess' else 'needs_review' end
  when closed then 'closed_by_refund' when p_slot->>'intent'='waived' then 'waived'
  when p_slot->>'intent'<>'active' then 'pending' when due is not null and gross>=due then 'attended'
  when gross>0 then 'partial' else 'pending' end;
 return jsonb_build_object('medium',p_slot->'conditions'->'payment'->>'medium','gross_effective_minor',gross::text,
  'net_card_consumption_minor',net::text,'confirmed_remaining_minor',case when due is null then null else greatest(due-gross,0)::text end,
  'estimated_remaining_minor',case when due is null and estimate is not null then greatest(estimate-gross,0)::text else null end,
  'excess_minor',case when due is null then null else greatest(gross-due,0)::text end,
  'needs_review',cardinality(reasons)>0,'reasons',to_jsonb(reasons),'state',state,'closure_valid',closed,'evidence',enriched,'allocation_ids',ids,
  'invalid_allocation_ids',invalid_ids,'evidence_meaning',case when p_slot->'conditions'->'payment'->>'medium'='card' then 'card_consumption_not_bank_settlement' else 'bank_movement' end);
end $$;
