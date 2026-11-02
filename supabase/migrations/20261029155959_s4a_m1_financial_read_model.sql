-- Read adapters only. S0-S3 remain the sole financial authority.
create function private.s4a_context(p_space uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare z text;
begin
 select timezone into z from public.financial_spaces where id=p_space and owner_user_id=auth.uid();
 if not found then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='42501'; end if;
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=z) then raise exception 'S4_STATE_CONFLICT' using errcode='55000'; end if;
 return jsonb_build_object('timezone',z,'financial_day',(statement_timestamp() at time zone z)::date);
end $$;

create function private.s4a_flat_override(p jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare r jsonb:='{}'::jsonb;
begin
 if p ? 'name' then r:=r||jsonb_build_object('name',p->'name'); end if;
 if p ? 'category_id' then r:=r||jsonb_build_object('category_id',p->'category_id'); end if;
 if p ? 'payment' then r:=r||jsonb_build_object('medium',p->'payment'->'medium','expected_account_id',p->'payment'->'account_id','expected_card_id',p->'payment'->'card_id'); end if;
 if p ? 'forecast' then r:=r||jsonb_build_object('value_mode',p->'forecast'->'mode','forecast_minor',p->'forecast'->'amount_minor'); end if;
 return r;
end $$;
create function private.s4a_conditions(p jsonb,p_override jsonb default '{}') returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('name',v->'name','direction',v->'direction','nature',v->'nature',
  'payment',jsonb_build_object('medium',v->'medium','account_id',v->'expected_account_id','card_id',v->'expected_card_id'),
  'category_id',v->'category_id','forecast',jsonb_build_object('mode',v->'value_mode',
   'amount_minor',case when v->'forecast_minor'='null'::jsonb then null else v->>'forecast_minor' end)) from(select p||p_override v) x;
$$;

create function private.s4a_authorize_references(p_space uuid,p_terms jsonb) returns void
language plpgsql stable security definer set search_path='' as $$
declare t jsonb:=p_terms; v_id uuid;
begin
 if t ? 'payment' then
  if t->'payment'->'account_id'<>'null'::jsonb then
   v_id:=(t->'payment'->>'account_id')::uuid;
   if not exists(select 1 from public.accounts where space_id=p_space and accounts.id=v_id and kind='asset') then
    raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023'; end if;
  end if;
  if t->'payment'->'card_id'<>'null'::jsonb then
   v_id:=(t->'payment'->>'card_id')::uuid;
   if not exists(select 1 from public.credit_cards where space_id=p_space and credit_cards.id=v_id) then
    raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023'; end if;
  end if;
 end if;
 if t ? 'category_id' and t->'category_id'<>'null'::jsonb then
  v_id:=(t->>'category_id')::uuid;
  if not exists(select 1 from public.categories where space_id=p_space and categories.id=v_id) then
   raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023'; end if;
 end if;
end $$;

create function private.s4a_slot(p_space uuid,p_key jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare s public.recurrence_segments;o public.recurrence_occurrences;v public.recurrence_versions;
 ser public.recurrence_series;n bigint;d date;intent text;
begin
 select * into ser from public.recurrence_series where space_id=p_space and id=(p_key->>'series_id')::uuid;
 if not found then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023'; end if;
 select * into s from public.recurrence_segments where space_id=p_space and series_id=ser.id and id=(p_key->>'segment_id')::uuid;
 if not found then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023'; end if;
 n:=(p_key->>'ordinal')::bigint;
 select * into o from public.recurrence_occurrences where space_id=p_space and series_id=ser.id and segment_id=s.id and ordinal=n;
 if found then
  select * into strict v from public.recurrence_versions where space_id=p_space and id=o.applied_version_id;
  return jsonb_build_object('key',p_key,'occurrence_id',o.id,'row',to_jsonb(o),'applied_version_id',v.id,
   'nominal_on',o.nominal_on,'adjusted_on',o.adjusted_on,'intent',o.intent,'conditions',private.s4a_conditions(to_jsonb(v),o.overrides),
   'due',jsonb_build_object('mode',o.due_mode,'amount_minor',o.due_minor::text),'revision',o.revision::text,
   'series_revision',ser.revision::text,'closure_event_id',o.closure_event_id,'last_event_id',o.last_event_id);
 end if;
 d:=private.recurrence_slot_date(s.frequency,s.anchor_on,s.nominal_start,s.initial_ends_before,n);
 if d is null or (s.end_ordinal is not null and n>=s.end_ordinal) then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023'; end if;
 select ver.* into v from public.recurrence_version_ranges r join public.recurrence_versions ver on ver.space_id=r.space_id and ver.id=r.version_id
 where r.space_id=p_space and r.segment_id=s.id and r.from_ordinal<=n and (r.until_ordinal is null or n<r.until_ordinal);
 if not found then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514'; end if;
 intent:=case when s.paused_ordinals @> n then 'paused' else 'active' end;
 return jsonb_build_object('key',p_key,'occurrence_id',null,'row',null,'applied_version_id',v.id,
  'nominal_on',d,'adjusted_on',d,'intent',intent,'conditions',private.s4a_conditions(to_jsonb(v)),
  'due',jsonb_build_object('mode','unknown','amount_minor',null),'revision','0','series_revision',ser.revision::text,
  'closure_event_id',null,'last_event_id',null);
end $$;

create function private.s4a_card_state(p_space uuid,p_card uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',c.id,'revision',coalesce((select max(revision)::text from public.card_operations where space_id=p_space and card_id=c.id),'0'),
  'settings',(select to_jsonb(st) from public.card_settings st join public.card_operations op on op.space_id=st.space_id and op.id=st.operation_id
   where st.space_id=p_space and st.card_id=c.id order by op.revision desc limit 1),
  'cycles',(select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(v)) order by v.effective_from),'[]') from public.card_cycle_versions v where v.space_id=p_space and v.card_id=c.id))
 from public.credit_cards c where c.space_id=p_space and c.id=p_card;
$$;

create function private.s4a_origin_projection(p_space uuid,p_ref jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare e public.journal_entries;l public.journal_lines;t public.card_transactions;
 valid boolean;children jsonb;refunds jsonb;cat jsonb;identity uuid;card_state jsonb;classification_line uuid;
begin
 if p_ref->>'kind'='bank' then
  select * into e from public.journal_entries where space_id=p_space and id=(p_ref->>'entry_id')::uuid;
  if not found then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023'; end if;
  select * into l from public.journal_lines where space_id=p_space and entry_id=e.id and account_id=(p_ref->>'account_id')::uuid;
  if not found then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023'; end if;
  identity:=l.id;
  valid:=e.kind in('income','expense') and exists(select 1 from public.accounts where space_id=p_space and id=l.account_id and kind='asset')
   and ((e.kind='income' and l.amount_minor>0) or (e.kind='expense' and l.amount_minor<0)) and private.import_entry_effective(p_space,e.id);
  select coalesce(jsonb_agg(jsonb_build_object('entry_id',x.entry_id,'account_id',jl.account_id,'line_id',jl.id,
    'amount_minor',abs(jl.amount_minor::numeric)::text,'effective_on',en.effective_on,
    'classification_line_id',(select cl.id from public.journal_lines cl join public.accounts ca on ca.space_id=cl.space_id and ca.id=cl.account_id
      where cl.space_id=p_space and cl.entry_id=en.id and ca.kind=en.kind),
    'effective',private.import_entry_effective(p_space,en.id)) order by x.entry_id,jl.id),'[]') into children
   from private.import_entry_lineage(p_space,e.id) x join public.journal_entries en on en.space_id=p_space and en.id=x.entry_id
   join public.journal_lines jl on jl.space_id=p_space and jl.entry_id=en.id
   join public.accounts ac on ac.space_id=p_space and ac.id=jl.account_id and ac.kind='asset';
  select cl.id into classification_line from public.journal_lines cl join public.accounts ca on ca.space_id=cl.space_id and ca.id=cl.account_id
   where cl.space_id=p_space and cl.entry_id=e.id and ca.kind=e.kind;
  select private.s4a_wire(to_jsonb(c)) into cat from public.line_category_events c where c.space_id=p_space and c.line_id=classification_line order by c.revision desc limit 1;
  return jsonb_build_object('ref',p_ref,'kind','bank','canonical_id',identity,'entry_id',e.id,'account_id',l.account_id,
   'card_id',null,'line_id',l.id,'classification_line_id',classification_line,'direction',e.kind,'amount_minor',abs(l.amount_minor::numeric)::text,'effective_on',e.effective_on,
   'effective',valid,'classification',cat,'descendants',children,'refunds','[]'::jsonb,'card_state',null);
 end if;
 select * into t from public.card_transactions where space_id=p_space and id=(p_ref->>'transaction_id')::uuid;
 if not found then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023'; end if;
 valid:=t.kind='purchase' and not exists(select 1 from public.card_transactions rev where rev.space_id=p_space and rev.reversal_of=t.id);
 with recursive chain(id) as (
  select t.id union select next.id from chain x
  join public.card_transactions inverse on inverse.space_id=p_space and inverse.reversal_of=x.id
  join public.card_transactions next on next.space_id=p_space and next.operation_id=inverse.operation_id and next.kind=t.kind
 ) select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(tx)) order by tx.id),'[]') into children
 from chain x join public.card_transactions tx on tx.space_id=p_space and tx.id=x.id;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'amount_minor',r.amount_minor::text,'effective_on',r.effective_on,
   'effective',not exists(select 1 from public.card_transactions rev where rev.space_id=p_space and rev.reversal_of=r.id)) order by r.id),'[]')
  into refunds from public.card_transactions r where r.space_id=p_space and r.purchase_root_id=t.purchase_root_id and r.kind='refund';
 card_state:=private.s4a_card_state(p_space,t.card_id);
 return jsonb_build_object('ref',p_ref,'kind','card_purchase','canonical_id',t.id,'entry_id',t.entry_id,'account_id',t.account_id,
  'card_id',t.card_id,'line_id',null,'direction','expense','amount_minor',t.amount_minor::text,'effective_on',t.effective_on,
  'effective',valid,'descendants',children,'refunds',refunds,'card_state',card_state,'classification',null);
end $$;

create function private.s4a_current_evidence(p_space uuid,p_occurrence uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select private.s4a_wire(coalesce(jsonb_agg(jsonb_build_object('allocation_id',a.id,'origin_id',o.id,'origin_revision',o.revision::text,
  'amount_minor',a.amount_minor::text,'source',private.s4a_origin_projection(p_space,
   case when o.kind='bank' then jsonb_build_object('kind','bank','entry_id',l.entry_id,'account_id',l.account_id)
    else jsonb_build_object('kind','card_purchase','transaction_id',o.card_transaction_id) end)) order by o.id),'[]'))
 from public.recurrence_allocations a join public.recurrence_origins o on o.space_id=a.space_id and o.id=a.origin_id and o.current_allocation_id=a.id
 left join public.journal_lines l on l.space_id=o.space_id and l.id=o.bank_line_id
 where a.space_id=p_space and a.occurrence_id=p_occurrence;
$$;

create function private.s4a_configuration(p_space uuid,p_terms jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare pending boolean:=false;r text:=null;
begin
 if p_terms->'payment'->>'account_id' is not null then
  select archived_at is not null into pending from public.accounts where space_id=p_space and id=(p_terms->'payment'->>'account_id')::uuid;
 elsif p_terms->'payment'->>'card_id' is not null then
  pending:=(private.s4a_card_state(p_space,(p_terms->'payment'->>'card_id')::uuid)->'settings'->>'archived')::boolean;
 end if;
 if coalesce(pending,false) then r:='RESOURCE_ARCHIVED'; end if;
 return jsonb_build_object('pending',coalesce(pending,false),'reason',r);
end $$;

-- No status/amount E is stored. Current financial effectiveness is reevaluated.
create function private.s4a_attendance(p_space uuid,p_slot jsonb,p_cutoff date) returns jsonb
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

do $$ declare r record;begin
 for r in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='private' and left(p.proname,4)='s4a_' loop
  execute format('revoke all on function %s from public,anon,authenticated,service_role',r.signature);
 end loop;
end $$;
