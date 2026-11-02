-- Semantic checks are shared by the read-only preview and locked execution.
create function private.s4a_decide(p_space uuid,c text,a jsonb,d jsonb,ctx jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare slot jsonb:=d->'slot';terms jsonb;att jsonb;seg jsonb;x jsonb;src jsonb;control jsonb;prev jsonb;
 day date:=(ctx->>'financial_day')::date;n bigint;u bigint;cut date;base jsonb;gross numeric;newgross numeric;due numeric;
 evidence jsonb;releases jsonb:='[]'::jsonb;adds jsonb:='[]'::jsonb;old jsonb;refunds jsonb;requested jsonb;cap numeric;refunded numeric;
begin
 if c<>'C01' and d->'series'->>'lifecycle'='cancelled' and c in('C02','C03','C04') then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
 if a ? 'p_terms' then
  terms:=a->'p_terms';
  if c<>'C01' and terms->>'direction' is distinct from d->'versions'->0->>'direction' then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
  if terms->>'category_id' is not null and not exists(select 1 from public.categories where space_id=p_space and id=(terms->>'category_id')::uuid and kind=terms->>'direction') then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
 end if;
 if c in('C02','C03','C04') then
  select value into seg from jsonb_array_elements(d->'segments') where value->>'id'=a->>'p_segment_id';
  if c='C03' then
   cut:=(a->>'p_cutoff_on')::date;
   if cut<day or cut<(seg->>'nominal_start')::date or (seg->>'nominal_end' is not null and cut>=(seg->>'nominal_end')::date)
    or (a->'p_schedule'->>'starts_on')::date<cut then raise exception 'S4_RANGE_INVALID' using errcode='22023';end if;
   n:=private.recurrence_slot_count(seg->>'frequency',(seg->>'anchor_on')::date,(seg->>'nominal_start')::date,cut);
   if exists(select 1 from jsonb_array_elements(d->'protected') o where o->>'segment_id'=seg->>'id' and (o->>'ordinal')::bigint>=n) then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
   if exists(select 1 from jsonb_array_elements(d->'segments') s where s->>'id'<>seg->>'id'
    and daterange((s->>'nominal_start')::date,(s->>'nominal_end')::date,'[)') && daterange((a->'p_schedule'->>'starts_on')::date,(a->'p_schedule'->>'ends_before')::date,'[)')) then raise exception 'S4_RANGE_INVALID' using errcode='22023';end if;
  else
   n:=(a->>'p_from_ordinal')::bigint;
   cut:=private.recurrence_slot_date(seg->>'frequency',(seg->>'anchor_on')::date,(seg->>'nominal_start')::date,(seg->>'initial_ends_before')::date,n);
   if cut is null or cut<day or (seg->>'end_ordinal' is not null and n>=(seg->>'end_ordinal')::bigint) then raise exception 'S4_RANGE_INVALID' using errcode='22023';end if;
  end if;
  if c='C03' then
   select ver.value into base from jsonb_array_elements(d->'ranges') r join jsonb_array_elements(d->'versions') ver on ver.value->>'id'=r.value->>'version_id'
    where r.value->>'segment_id'=seg->>'id' and (r.value->>'from_ordinal')::bigint<=n and (r.value->>'until_ordinal' is null or n<(r.value->>'until_ordinal')::bigint);
   if base is null then select ver.value into base from jsonb_array_elements(d->'ranges') r join jsonb_array_elements(d->'versions') ver on ver.value->>'id'=r.value->>'version_id'
    where r.value->>'segment_id'=seg->>'id' order by (r.value->>'from_ordinal')::bigint desc limit 1;end if;
   if terms->>'nature' is distinct from base->>'nature' then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
  end if;
  if c='C04' then
   u:=(a->>'p_until_ordinal')::bigint;
   if a->>'p_action'='cancel' then
    if u is not null then raise exception 'S4_RANGE_INVALID' using errcode='22023';end if;
   elsif u is null or u<=n or u>private.recurrence_slot_count(seg->>'frequency',(seg->>'anchor_on')::date,(seg->>'nominal_start')::date,(seg->>'initial_ends_before')::date)
    or (seg->>'end_ordinal' is not null and u>(seg->>'end_ordinal')::bigint) then raise exception 'S4_RANGE_INVALID' using errcode='22023';end if;
  end if;
  return jsonb_build_object('segment',seg,'from_ordinal',n::text,'cutoff_on',cut,'terms',terms,
   'free_domain',jsonb_build_object('segment_id',seg->'id','from_ordinal',n::text,'until_ordinal',case when c='C04' then a->'p_until_ordinal' else seg->'end_ordinal' end),
   'protected_preserved',d->'protected','previous_ranges',d->'ranges','schedule_after',a->'p_schedule','lifecycle_action',a->'p_action',
   'affected_free_domains',(select coalesce(jsonb_agg(jsonb_build_object('segment_id',domains.value->'id','from_ordinal',case when domains.value->>'id'=seg->>'id' then n::text else '0' end,
    'until_ordinal',case when c='C04' and a->>'p_action'<>'cancel' then a->'p_until_ordinal' else domains.value->'end_ordinal' end) order by domains.value->>'id'),'[]') from jsonb_array_elements(d->'segments') domains
    where domains.value->>'id'=seg->>'id' or (c='C04' and a->>'p_action'='cancel' and (domains.value->>'nominal_start')::date>=cut)));
 end if;
 if c='C01' then return jsonb_build_object('terms',terms,'schedule',a->'p_schedule',
  'first_nominal_on',private.recurrence_slot_date(a->'p_schedule'->>'frequency',(a->'p_schedule'->>'anchor_on')::date,(a->'p_schedule'->>'starts_on')::date,(a->'p_schedule'->>'ends_before')::date,0),
  'finite_slot_count',case when a->'p_schedule'->>'ends_before' is null then null else private.recurrence_slot_count(a->'p_schedule'->>'frequency',(a->'p_schedule'->>'anchor_on')::date,(a->'p_schedule'->>'starts_on')::date,(a->'p_schedule'->>'ends_before')::date)::text end);end if;
 att:=private.s4a_attendance(p_space,slot,day);evidence:=att->'evidence';gross:=(att->>'gross_effective_minor')::numeric;newgross:=gross;
 terms:=slot->'conditions';due:=(slot->'due'->>'amount_minor')::numeric;
 if c in('C10','C12','C14') then
  terms:=private.s4a_conditions(jsonb_build_object('name',terms->'name','direction',terms->'direction','nature',terms->'nature',
   'medium',terms->'payment'->'medium','expected_account_id',terms->'payment'->'account_id','expected_card_id',terms->'payment'->'card_id',
   'category_id',terms->'category_id','value_mode',terms->'forecast'->'mode','forecast_minor',terms->'forecast'->'amount_minor'),private.s4a_flat_override(a->'p_override'));
  perform private.s4a_authorize_references(p_space,terms);
  if terms->'payment'->>'medium'='card' and terms->>'direction'<>'expense' then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
  if terms->>'category_id' is not null and not exists(select 1 from public.categories where space_id=p_space and id=(terms->>'category_id')::uuid and kind=terms->>'direction') then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
  for x in select value from jsonb_array_elements(evidence) loop
   if (x->'source'->>'kind'='bank') is distinct from (terms->'payment'->>'medium'='bank') then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
  end loop;
 end if;
 if c in('C06','C07','C08','C09','C10','C12','C13') and slot->>'intent'<>'active' and not(c='C09' and slot->>'intent'='waived') then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
 if (att->>'closure_valid')::boolean and (c in('C06','C07','C08','C09','C10','C12')
  or (c='C14' and a->>'p_intent' is not null and a->>'p_intent'<>slot->>'intent')) then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
 if c='C05' and (a->>'p_adjusted_on')::date<day then raise exception 'S4_RANGE_INVALID' using errcode='22023';end if;
 if c='C06' and ((a->>'p_mode'='confirm' and due is not null) or (a->>'p_mode'='revise' and due is null)) then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
 if c='C07' and (a->>'p_supplier_waiver_confirmed'<>'true' or gross<>0) then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
 if c='C08' and (a->>'p_supplier_reduction_confirmed'<>'true' or due is null or (a->>'p_due_minor')::numeric>=due) then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
 if c='C09' and slot->>'intent'<>'waived' then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
 if c in('C06','C08') then due:=(a->>'p_due_minor')::numeric;
 elsif c='C07' then due:=null;
 elsif c='C09' then due:=(a->'p_due'->>'amount_minor')::numeric;end if;
 if c='C14' and a->>'p_intent' is not null and ((slot->>'intent'='waived') or (a->>'p_intent'='active' and slot->>'intent'='cancelled')) then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
 if c='C11' then releases:=a->'p_allocation_ids';end if;
 if c='C12' then
  select value into prev from jsonb_array_elements(evidence) where value->>'allocation_id'=a->>'p_previous_allocation_id';
  if prev is null then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
  releases:=jsonb_build_array(prev->'allocation_id');adds:=jsonb_build_array(a->'p_replacement');
 elsif c='C10' then adds:=a->'p_allocations';end if;
 for x in select value from jsonb_array_elements(adds) loop
  if c='C12' then
   if x->>'replaces_allocation_id' is not null and x->>'replaces_allocation_id'<>a->>'p_previous_allocation_id' then raise exception 'S4_INVALID_INPUT' using errcode='22023';end if;
  elsif x->>'replaces_allocation_id' is not null then releases:=releases||jsonb_build_array(x->'replaces_allocation_id');end if;
 end loop;
 if (select count(distinct value) from jsonb_array_elements(releases))<>jsonb_array_length(releases) then raise exception 'S4_INVALID_INPUT' using errcode='22023';end if;
 for x in select value from jsonb_array_elements(releases) loop
  select value into old from jsonb_array_elements(evidence) where value->'allocation_id'=x;
  if old is null then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
  if (old->>'valid_at_cutoff')::boolean then newgross:=newgross-(old->>'amount_minor')::numeric;end if;
 end loop;
 for x in select value from jsonb_array_elements(adds) loop
  select value into src from jsonb_array_elements(d->'sources') where value->'ref'=x->'origin';control:=src->'control';
  if not coalesce((src->>'effective')::boolean,false) or (src->>'effective_on')::date>day or src->>'direction'<>terms->>'direction'
    or (src->>'kind'='bank') is distinct from (terms->'payment'->>'medium'='bank') then raise exception 'S4_EVIDENCE_INVALID' using errcode='55000';end if;
  if coalesce(control->>'revision','0')<>x->>'expected_origin_revision' then raise exception 'S4_REVIEW_CONFLICT' using errcode='55000';end if;
  if control->>'current_allocation_id' is not null and not releases @> jsonb_build_array(control->'current_allocation_id') then raise exception 'S4_ORIGIN_OCCUPIED' using errcode='55000';end if;
  if (x->>'amount_minor')::numeric>(src->>'amount_minor')::numeric then raise exception 'S4_CAPACITY_EXCEEDED' using errcode='55000';end if;
  if (terms->'payment'->>'account_id' is not null and src->>'account_id'<>terms->'payment'->>'account_id')
   or (terms->'payment'->>'card_id' is not null and src->>'card_id'<>terms->'payment'->>'card_id') then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
  if c='C10' and x->>'replaces_allocation_id' is not null and control->>'current_allocation_id' is distinct from x->>'replaces_allocation_id' then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;
  if c='C12' and (prev->'source'->>'canonical_id'=src->>'canonical_id' or not exists(
   select 1 from jsonb_array_elements(prev->'source'->'descendants') child where
    (src->>'kind'='bank' and child->>'line_id'=src->>'canonical_id') or (src->>'kind'='card_purchase' and child->>'id'=src->>'canonical_id'))) then raise exception 'S4_EVIDENCE_INVALID' using errcode='55000';end if;
  newgross:=newgross+(x->>'amount_minor')::numeric;
 end loop;
 if c='C10' and a->'p_due_confirmation'<>'null'::jsonb then
  if due is not null then raise exception 'S4_STATE_CONFLICT' using errcode='55000';end if;due:=(a->'p_due_confirmation'->>'amount_minor')::numeric;
 end if;
 if c='C13' then
  if a->>'p_obligation_closed_confirmed'<>'true' or jsonb_array_length(evidence)=0 or jsonb_array_length(a->'p_proofs')<>jsonb_array_length(evidence) then raise exception 'S4_EVIDENCE_INVALID' using errcode='55000';end if;
  for x in select value from jsonb_array_elements(evidence) loop
   src:=x->'source';cap:=(src->>'amount_minor')::numeric;
   select coalesce(jsonb_agg(value->'id' order by value->>'id'),'[]'),coalesce(sum((value->>'amount_minor')::numeric),0) into refunds,refunded
    from jsonb_array_elements(src->'refunds') where (value->>'effective')::boolean and (value->>'effective_on')::date<=day;
   select value->'refund_transaction_ids' into requested from jsonb_array_elements(a->'p_proofs') where value->>'allocation_id'=x->>'allocation_id';
   if src->>'kind'<>'card_purchase' or not (x->>'valid_at_cutoff')::boolean or refunded<>cap or refunds is distinct from requested or jsonb_array_length(refunds)=0 then raise exception 'S4_EVIDENCE_INVALID' using errcode='55000';end if;
  end loop;
 end if;
 return jsonb_build_object('slot',slot,'terms',terms,'attendance_before',att,'releases',releases,'additions',adds,
  'effective_after_minor',newgross::text,'due_after_minor',due::text,
  'adjusted_after_on',case when c='C05' then a->'p_adjusted_on' else slot->'adjusted_on' end,
  'intent_after',case when c='C07' then to_jsonb('waived'::text) when c='C09' then to_jsonb('active'::text)
   when c='C14' and a->>'p_intent' is not null then a->'p_intent' else slot->'intent' end);
end $$;

revoke all on function private.s4a_decide(uuid,text,jsonb,jsonb,jsonb) from public,anon,authenticated,service_role;
