-- Q01/receipts must describe the D actually planned for create/waive/reopen/restore.
-- Only the proposal projection changes; command rules, writes and ACL remain.
create or replace function private.central_decide(sid uuid,c text,a jsonb,d jsonb,ctx jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p jsonb:=a->'data';o jsonb:=d->'row';terms jsonb:=coalesce(p->'terms',o->'terms');att jsonb:=d->'attendance';
 day date:=(ctx->>'financial_day')::date;gross numeric:=coalesce((att->>'gross_effective_minor')::numeric,0);newgross numeric;
 due numeric:=(o->>'due_minor')::numeric;intent text:=o->>'intent';
 adds jsonb:='[]'::jsonb;releases jsonb:='[]'::jsonb;evidence jsonb:=coalesce(att->'evidence','[]');x jsonb;old jsonb;source jsonb;previous jsonb;
 after_fields jsonb:='{}'::jsonb;token text;proofs jsonb;refunds jsonb;refund_total numeric;active_ids jsonb;proof_ids jsonb;
begin
 if c='preferences' then return jsonb_build_object('fields',p-array['reason'],'additions',adds,'releases',releases);end if;
 if c='reminder' then
  token:=d->'reminder_source'->>'situation_token';
  if p->>'situation_token' is distinct from token then raise exception 'CENTRAL_REVIEW_CONFLICT' using errcode='55000';end if;
  if (p->>'action'='seen' and p->'until'<>'null'::jsonb) or (p->>'action'='snooze' and (p->>'until' is null or (p->>'until')::date<=day)) then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
  return jsonb_build_object('fields',jsonb_build_object('source_kind',p->'target'->'kind','target_key',(p->'target')::text,'target',p->'target',
   'situation_token',token,'seen',p->>'action'='seen','snoozed_until',p->'until'),'additions',adds,'releases',releases);
 end if;
 if c='create' then
  after_fields:=jsonb_build_object('terms',terms,'due_on',p->'due_on','due_minor',p->'due'->'amount_minor','intent','active','closure_event_id',null);
 else
  if c not in('release','revise','reschedule','reopen','restore') and intent<>'active' then raise exception 'CENTRAL_STATE_CONFLICT' using errcode='55000';end if;
  if (att->>'closure_valid')::boolean and c not in('release','revise','reschedule') then raise exception 'CENTRAL_CLOSURE_REQUIRES_REVIEW' using errcode='55000';end if;
  if c='revise' then
   if jsonb_array_length(evidence)>0 and terms->'payment' is distinct from o->'terms'->'payment' then raise exception 'CENTRAL_RELEASE_REQUIRED' using errcode='55000';end if;
   after_fields:=jsonb_build_object('terms',terms);
  elsif c='reschedule' then after_fields:=jsonb_build_object('due_on',p->'due_on');
  elsif c='due' then
   if (p->>'mode'='confirm') is distinct from (due is null) then raise exception 'CENTRAL_STATE_CONFLICT' using errcode='55000';end if;due:=(p->>'due_minor')::numeric;after_fields:=jsonb_build_object('due_minor',p->'due_minor');
  elsif c='rebate' then
   if p->>'supplier_confirmed'<>'true' or due is null or (p->>'due_minor')::numeric>=due then raise exception 'CENTRAL_STATE_CONFLICT' using errcode='55000';end if;
   due:=(p->>'due_minor')::numeric;after_fields:=jsonb_build_object('due_minor',p->'due_minor');
  elsif c in('waive','cancel') then
   if gross<>0 or exists(select 1 from jsonb_array_elements_text(att->'reasons') r where r<>'CLOSURE_PROOF_INVALID') or (c='waive' and p->>'supplier_confirmed'<>'true') then raise exception 'CENTRAL_E0_REQUIRED' using errcode='55000';end if;
   after_fields:=jsonb_build_object('intent',case when c='waive' then 'waived' else 'cancelled' end,'closure_event_id',null);
   if c='waive' then after_fields:=after_fields||jsonb_build_object('due_minor',null);end if;
  elsif c in('reopen','restore') then
   if intent<>(case when c='reopen' then 'waived' else 'cancelled' end) then raise exception 'CENTRAL_STATE_CONFLICT' using errcode='55000';end if;
   after_fields:=jsonb_build_object('intent','active','due_minor',p->'due'->'amount_minor');
  end if;
 end if;
 if c in('create','revise','allocate','rebind') and (private.s4a_configuration(sid,terms)->>'pending')::boolean then raise exception 'CENTRAL_CONFIGURATION_PENDING' using errcode='55000';end if;
 if c='allocate' then adds:=p->'allocations';elsif c='release' then releases:=p->'allocation_ids';
 elsif c='rebind' then
  select value into previous from jsonb_array_elements(evidence) where value->>'allocation_id'=p->>'previous_allocation_id';
  if previous is null then raise exception 'CENTRAL_ALLOCATION_NOT_CURRENT' using errcode='55000';end if;releases:=jsonb_build_array(previous->'allocation_id');adds:=jsonb_build_array(p->'replacement');
 end if;
 for x in select value from jsonb_array_elements(adds) loop
  if c='rebind' then
   if x->>'replaces_allocation_id' is not null and x->>'replaces_allocation_id'<>p->>'previous_allocation_id' then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
  elsif x->>'replaces_allocation_id' is not null then releases:=releases||jsonb_build_array(x->'replaces_allocation_id');end if;
 end loop;
 if (select count(distinct value) from jsonb_array_elements(releases))<>jsonb_array_length(releases) then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
 newgross:=gross;
 for x in select value from jsonb_array_elements(releases) loop
  select value into old from jsonb_array_elements(evidence) where value->'allocation_id'=x;
  if old is null then raise exception 'CENTRAL_ALLOCATION_NOT_CURRENT' using errcode='55000';end if;
  if (old->>'valid_at_cutoff')::boolean then newgross:=newgross-(old->>'amount_minor')::numeric;end if;
 end loop;
 for x in select value from jsonb_array_elements(adds) loop
  select value into source from jsonb_array_elements(d->'sources') where value->'ref'=x->'origin';
  if not coalesce((source->>'effective')::boolean,false) or (source->>'effective_on')::date>day or source->>'direction'<>'expense'
   or (source->>'kind'='bank') is distinct from (terms->'payment'->>'medium'='bank') then raise exception 'CENTRAL_EVIDENCE_INVALID' using errcode='55000';end if;
  if coalesce(source->'control'->>'revision','0')<>x->>'expected_origin_revision' then raise exception 'CENTRAL_REVIEW_CONFLICT' using errcode='55000';end if;
  if source->'claim'<>'null'::jsonb and source->'claim' is not null and not(source->'claim'->>'source_kind'='payable' and releases @> jsonb_build_array(source->'claim'->'allocation_id')) then raise exception 'CENTRAL_ORIGIN_OCCUPIED' using errcode='55000';end if;
  if (x->>'amount_minor')::numeric>(source->>'amount_minor')::numeric then raise exception 'CENTRAL_CAPACITY_EXCEEDED' using errcode='55000';end if;
  if (terms->'payment'->>'account_id' is not null and terms->'payment'->>'account_id'<>source->>'account_id') or (terms->'payment'->>'card_id' is not null and terms->'payment'->>'card_id'<>source->>'card_id') then raise exception 'CENTRAL_RESOURCE_MISMATCH' using errcode='55000';end if;
  if c='rebind' and (source->>'canonical_id'=previous->'source'->>'canonical_id' or not exists(select 1 from jsonb_array_elements(previous->'source'->'descendants') child where coalesce(child->>'line_id',child->>'id')=source->>'canonical_id')) then raise exception 'CENTRAL_REPLACEMENT_CHAIN_REQUIRED' using errcode='55000';end if;
  newgross:=newgross+(x->>'amount_minor')::numeric;
 end loop;
 if c='allocate' and due is not null and newgross>due and p->>'accept_excess'<>'true' then raise exception 'CENTRAL_EXCESS_CONFIRMATION_REQUIRED' using errcode='55000';end if;
 if c='close_refund' then
  if p->>'obligation_closed_confirmed'<>'true' or terms->'payment'->>'medium'<>'card' or jsonb_array_length(evidence)=0 then raise exception 'CENTRAL_REFUND_PROOF_REQUIRED' using errcode='55000';end if;
  select jsonb_agg(value->'allocation_id' order by value->>'allocation_id') into active_ids from jsonb_array_elements(evidence);
  select jsonb_agg(value->'allocation_id' order by value->>'allocation_id') into proof_ids from jsonb_array_elements(p->'proofs');
  if active_ids is distinct from proof_ids then raise exception 'CENTRAL_REFUND_PROOF_REQUIRED' using errcode='55000';end if;
  for x in select value from jsonb_array_elements(evidence) loop
   source:=x->'source';if not(x->>'valid_at_cutoff')::boolean then raise exception 'CENTRAL_REFUND_PROOF_REQUIRED' using errcode='55000';end if;
   select coalesce(sum((value->>'amount_minor')::numeric),0),coalesce(jsonb_agg(value->'id' order by value->>'id'),'[]') into refund_total,refunds from jsonb_array_elements(source->'refunds') where (value->>'effective')::boolean and (value->>'effective_on')::date<=day;
   select value->'refund_transaction_ids' into proofs from jsonb_array_elements(p->'proofs') where value->'allocation_id'=x->'allocation_id';
   if refund_total<>(source->>'amount_minor')::numeric or refunds is distinct from proofs then raise exception 'CENTRAL_REFUND_PROOF_REQUIRED' using errcode='55000';end if;
  end loop;
 end if;
 return jsonb_build_object('fields',after_fields,'additions',adds,'releases',releases,'effective_after_minor',newgross::text,'due_after_minor',case when after_fields ? 'due_minor' then after_fields->'due_minor' else to_jsonb(due::text) end,'close_refund',c='close_refund');
end $$;
