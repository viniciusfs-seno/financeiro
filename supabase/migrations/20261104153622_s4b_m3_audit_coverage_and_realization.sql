-- Independent audit AM3-01/02: reject demonstrated incompleteness, never rewrite cash.
create or replace function private.m3_planned_flows(sid uuid,base date,horizon date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare flows jsonb:='[]'::jsonb;targets jsonb:='[]'::jsonb;missing jsonb:='[]'::jsonb;r public.planning_resources;b jsonb;origin jsonb;src jsonb;attendance jsonb;
 remaining numeric;entry numeric;count_parcels integer;part numeric;extra integer;day date;residual numeric;destination text;
begin
 for r in select * from public.planning_resources where space_id=sid and kind in('purchase','item') and body->'active'='true'::jsonb order by id loop
  b:=r.body;
  if r.project_id is not null and not exists(select 1 from public.planning_resources p where p.space_id=sid and p.id=r.project_id and p.kind='project' and p.body->'active'='true'::jsonb) then continue;end if;
  if b->'real_origin'<>'null'::jsonb then
   origin:=private.m3_origin(sid,b->'real_origin');
   if not(origin->>'effective')::boolean or (origin->>'gross_minor')::numeric<>(b->>'total_minor')::numeric
    or (r.project_id is not null and not exists(select 1 from public.planning_resources cost where cost.space_id=sid and cost.kind='cost'
     and cost.project_id=r.project_id and cost.body->'active'='true'::jsonb and cost.body->>'canonical_identity'=origin->>'canonical_identity')) then missing:=missing||'"REALIZATION_REQUIRES_REVIEW"'::jsonb;end if;
   continue;
  end if;
  destination:=null;
  if b->'target'<>'null'::jsonb then
   src:=private.central_reminder_source(sid,b->'target',base);
   if (src->>'terminal')::boolean or src->'material'->>'intent' in('paused','cancelled','waived') then continue;end if;
   if (src->>'needs_review')::boolean then missing:=missing||'"PLANNED_TARGET_REQUIRES_REVIEW"'::jsonb;end if;
   if b->'target'->>'kind'='payable' then attendance:=private.central_payable_projection(sid,(b->'target'->>'id')::uuid,base)->'attendance';
   else attendance:=private.s4a_attendance(sid,private.s4a_slot(sid,b->'target'->'key'),base);end if;
   if exists(select 1 from jsonb_array_elements(attendance->'evidence') ev where (ev->'source'->>'effective')::boolean and (ev->'source'->>'effective_on')::date>base) then missing:=missing||'"PLANNED_TARGET_FUTURE_EVIDENCE"'::jsonb;continue;end if;
   residual:=coalesce((src->'material'->>'due_minor')::numeric,(src->'material'->'forecast'->>'amount_minor')::numeric);
   if residual is not null then residual:=greatest(residual-(src->'material'->>'gross_effective_minor')::numeric,0);end if;
   if residual is not null and residual<>(b->>'total_minor')::numeric then missing:=missing||'"PLANNED_TARGET_AMOUNT_CHANGED"'::jsonb;continue;end if;
   destination:=case when b->'target'->>'kind'='payable' then 'payable:'||(b->'target'->>'id') else 'recurrence:'||(b->'target'->'key')::text end;
   if targets @> jsonb_build_array(destination) then raise exception 'M3_DUPLICATE_REPRESENTATION' using errcode='23514';end if;
   targets:=targets||jsonb_build_array(destination);
  end if;
  if b->>'total_minor' is null then
   if (b->'due_dates'->>0)::date<=horizon then flows:=flows||jsonb_build_array(private.m3_flow('plan:'||r.id||':unknown',(b->'due_dates'->>0)::date,null,'out','unknown',jsonb_build_object('kind','item','id',r.id)));end if;
   continue;
  end if;
  entry:=(b->>'entry_minor')::numeric;remaining:=(b->>'total_minor')::numeric-entry;count_parcels:=jsonb_array_length(b->'due_dates');
  part:=trunc(remaining/count_parcels);extra:=mod(remaining,count_parcels)::integer;
  if entry>0 and (b->>'entry_on')::date<=horizon then flows:=flows||jsonb_build_array(private.m3_flow('plan:'||r.id||':entry',(b->>'entry_on')::date,entry,'out','estimated',jsonb_build_object('kind',r.kind,'id',r.id,'target',b->'target','assumption',true)));end if;
  for i in 0..count_parcels-1 loop
   day:=(b->'due_dates'->>i)::date;
   if day<=horizon then flows:=flows||jsonb_build_array(private.m3_flow('plan:'||r.id||':'||i,day,part+case when i<extra then 1 else 0 end,'out','estimated',jsonb_build_object('kind',r.kind,'id',r.id,'target',b->'target','medium',b->'medium','card_id',b->'card_id','explicit_due_date_assumption',true)));end if;
  end loop;
 end loop;
 return jsonb_build_object('flows',flows,'targets',targets,'missing',missing);
end $$;
create or replace function private.m3_universe(sid uuid,p_base date,p_horizon date,p_policy jsonb default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare policy jsonb;ctx jsonb:=private.s4a_context(sid);accounts jsonb;flows jsonb:='[]'::jsonb;missing jsonb:='[]'::jsonb;r record;x jsonb;slot jsonb;att jsonb;terms jsonb;
 base numeric:=0;amount numeric;future_covered numeric;counted bigint:=0;identity text;balances jsonb;reserves jsonb;resources jsonb;config jsonb;planned jsonb;
begin
 if p_base>(ctx->>'financial_day')::date or p_horizon<p_base or p_horizon>(p_base+interval '12 months')::date then raise exception 'M3_INVALID_RANGE' using errcode='22023';end if;
 select body into policy from public.planning_resources where space_id=sid and kind='policy';policy:=coalesce(p_policy,policy);
 if policy is null then policy:=jsonb_build_object('accounts','[]'::jsonb,'margin_minor',null,'horizon_days',90);end if;
 accounts:=policy->'accounts';
 if jsonb_array_length(accounts)=0 then missing:=missing||'"LIQUID_ACCOUNTS_REQUIRED"'::jsonb;end if;
 if policy->>'margin_minor' is null then missing:=missing||'"MARGIN_REQUIRED"'::jsonb;end if;
 if exists(select 1 from jsonb_array_elements(accounts) a where not exists(select 1 from public.accounts where space_id=sid and id=(a#>>'{}')::uuid and kind='asset')) then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('account_id',a.id,'amount_minor',b.amount::text) order by a.id),'[]'),coalesce(sum(b.amount),0)
 into balances,base from public.accounts a cross join lateral (
  select coalesce(sum(l.amount_minor::numeric),0) amount from public.journal_lines l join public.journal_entries e on e.space_id=l.space_id and e.id=l.entry_id
  where l.space_id=sid and l.account_id=a.id and e.effective_on<=p_base) b
 where a.space_id=sid and accounts @> jsonb_build_array(a.id);
 perform private.m3_check_amount(base);
 planned:=private.m3_planned_flows(sid,p_base,p_horizon);flows:=planned->'flows';missing:=missing||(planned->'missing');
 -- Net each future entry inside the selected pool, including its immutable compensation.
 for r in select e.id,e.effective_on,e.kind,sum(l.amount_minor::numeric) amount from public.journal_entries e
  join public.journal_lines l on l.space_id=e.space_id and l.entry_id=e.id
  where e.space_id=sid and e.effective_on>p_base and e.effective_on<=p_horizon and accounts @> jsonb_build_array(l.account_id)
   and private.import_entry_effective(sid,e.id)
  group by e.id,e.effective_on,e.kind having sum(l.amount_minor::numeric)<>0 order by e.effective_on,e.id loop
  flows:=flows||jsonb_build_array(private.m3_flow('ledger:'||r.id,r.effective_on,abs(r.amount),case when r.amount<0 then 'out' else 'in' end,'confirmed',jsonb_build_object('kind','ledger','id',r.id,'movement_kind',r.kind)));
 end loop;
 -- The universe includes overdue slots, not merely the visible page. Bound the
 -- expansion arithmetically before enumeration; never truncate a financial sum.
 select coalesce(sum(least(coalesce(s.end_ordinal,9223372036854775807),private.recurrence_slot_count(s.frequency,s.anchor_on,s.nominal_start,p_horizon+1))),0)
 into counted from public.recurrence_segments s where s.space_id=sid;
 if counted>5000 then raise exception 'M3_EVALUATION_BUDGET_EXCEEDED' using errcode='54000';end if;
 for slot in select u.slot from private.s4a_calendar_universe(sid,date '1900-01-01',p_horizon+1,private.s4a_filters('{}')) u loop
  if slot->>'intent' not in('active') then continue;end if;
  att:=case when slot->>'occurrence_id' is null then private.s4a_virtual_attendance(slot) else private.s4a_attendance(sid,slot,p_base) end;
  terms:=slot->'conditions';config:=private.s4a_configuration(sid,terms);
  if (att->>'needs_review')::boolean or (config->>'pending')::boolean then missing:=missing||'"OBLIGATION_REQUIRES_REVIEW"'::jsonb;end if;
  if att->>'state' in('attended','waived','closed_by_refund') then continue;end if;
  amount:=coalesce((att->>'confirmed_remaining_minor')::numeric,(att->>'estimated_remaining_minor')::numeric);
  identity:='recurrence:'||(slot->'key')::text;
  if planned->'targets' @> jsonb_build_array(identity) then continue;end if;
  if terms->'payment'->>'medium'='card' and coalesce(amount,1)>0 then missing:=missing||'"CARD_INTENT_SCHEDULE_REQUIRED"'::jsonb;continue;end if;
  select coalesce(sum((ev->>'amount_minor')::numeric),0) into future_covered from jsonb_array_elements(att->'evidence') ev
   where (ev->'source'->>'effective')::boolean and (ev->'source'->>'effective_on')::date>p_base and ev->'source'->>'kind'='bank'
    and accounts @> jsonb_build_array(ev->'source'->'account_id');
  if amount is not null then amount:=greatest(amount-future_covered,0);end if;
  if amount is distinct from 0::numeric then flows:=flows||jsonb_build_array(private.m3_flow(identity,(slot->>'adjusted_on')::date,amount,
   case when terms->>'direction'='income' then 'in' else 'out' end,case when slot->'due'->>'amount_minor' is null then 'estimated' else 'confirmed' end,jsonb_build_object('kind','recurrence','key',slot->'key','terms',terms)));end if;
 end loop;
 if (select count(*) from public.payable_obligations where space_id=sid and due_on<=p_horizon)>5000 then raise exception 'M3_EVALUATION_BUDGET_EXCEEDED' using errcode='54000';end if;
 for r in select * from public.payable_obligations where space_id=sid and due_on<=p_horizon and intent='active' order by id loop
  x:=private.central_payable_projection(sid,r.id,p_base);att:=x->'attendance';terms:=x->'obligation'->'terms';
  if (att->>'needs_review')::boolean or (x->'configuration'->>'pending')::boolean then missing:=missing||'"OBLIGATION_REQUIRES_REVIEW"'::jsonb;end if;
  if att->>'state' in('attended','waived','closed_by_refund') then continue;end if;
  if planned->'targets' @> jsonb_build_array('payable:'||r.id) then continue;end if;
  amount:=coalesce((att->>'confirmed_remaining_minor')::numeric,(att->>'estimated_remaining_minor')::numeric);
  if terms->'payment'->>'medium'='card' and coalesce(amount,1)>0 then missing:=missing||'"CARD_INTENT_SCHEDULE_REQUIRED"'::jsonb;continue;end if;
  select coalesce(sum((ev->>'amount_minor')::numeric),0) into future_covered from jsonb_array_elements(att->'evidence') ev
   where (ev->'source'->>'effective')::boolean and (ev->'source'->>'effective_on')::date>p_base and ev->'source'->>'kind'='bank'
    and accounts @> jsonb_build_array(ev->'source'->'account_id');
  if amount is not null then amount:=greatest(amount-future_covered,0);end if;
  if amount is distinct from 0::numeric then flows:=flows||jsonb_build_array(private.m3_flow('payable:'||r.id,r.due_on,amount,'out',case when r.due_minor is null then 'estimated' else 'confirmed' end,jsonb_build_object('kind','payable','id',r.id,'terms',terms)));end if;
 end loop;
 for r in select id from public.credit_cards where space_id=sid order by id loop
  -- Real S2 agenda, not card purchase gross deducted again at purchase date.
  for x in select value from jsonb_array_elements(private.card_agenda(r.id,p_base)->'invoices') loop
   if (x->>'due_on')::date<=p_horizon and (x->>'remaining_minor')::numeric>0 then
    flows:=flows||jsonb_build_array(private.m3_flow('invoice:'||(x->>'id'),(x->>'due_on')::date,(x->>'remaining_minor')::numeric,'out','confirmed',jsonb_build_object('kind','invoice','id',x->'id','card_id',r.id)));
   end if;
  end loop;
 end loop;
 if exists(select 1 from public.card_transactions where space_id=sid and effective_on>p_base and effective_on<=p_horizon) then missing:=missing||'"FUTURE_CARD_FACT_REQUIRES_REPRESENTATION"'::jsonb;end if;
 -- Past reserve state is reconstructed from its own immutable decision events.
 with current_state as (
  select distinct on(resource_id) after_image from public.planning_events where space_id=sid and (created_at at time zone(ctx->>'timezone'))::date<=p_base
  order by resource_id,created_at desc,id desc
 ) select coalesce(jsonb_agg(after_image order by after_image->>'id'),'[]') into resources from current_state;
 select coalesce(jsonb_agg(value order by value->>'id'),'[]') into reserves from jsonb_array_elements(resources)
  where value->>'kind'='reserve' and (value->'body'->>'amount_minor')::numeric>0;
 if exists(select 1 from jsonb_array_elements(reserves) z(value) where not(accounts @> jsonb_build_array(z.value->'body'->'account_id'))) then missing:=missing||'"RESERVE_OUTSIDE_LIQUID_SCOPE"'::jsonb;end if;
 -- Reconcile the historical reserve images with their own source accounts.
 -- Surplus in another selected account never silently moves a virtual reserve.
 for x in select value from jsonb_array_elements(resources) where value->>'kind'='reserve' loop
  if (x->'body'->>'amount_minor')::numeric>0 and exists(
   select 1 from jsonb_array_elements(balances) bal where bal->'account_id'=x->'body'->'account_id'
    and (select coalesce(sum((z->'body'->>'amount_minor')::numeric),0) from jsonb_array_elements(resources) z
     where z->>'kind'='reserve' and z->'body'->'account_id'=bal->'account_id')>greatest((bal->>'amount_minor')::numeric,0))
   then missing:=missing||'"RESERVE_COVERAGE_REQUIRES_REVIEW"'::jsonb;end if;
  if (x->'body'->>'amount_minor')::numeric>0 and exists(select 1 from jsonb_array_elements(coalesce(x->'body'->'consumptions','[]'::jsonb)) c
   where not(private.m3_consumption_origin(sid,c->'origin')->>'effective')::boolean
    or (private.m3_consumption_origin(sid,c->'origin')->>'effective_on')::date>p_base)
   then missing:=missing||'"RESERVE_CONSUMPTION_REQUIRES_REVIEW"'::jsonb;end if;
 end loop;
 select coalesce(jsonb_agg(value order by value->>'identity'),'[]') into flows from jsonb_array_elements(flows);
 select coalesce(jsonb_agg(to_jsonb(reason) order by reason),'[]') into missing from(select distinct value#>>'{}' reason from jsonb_array_elements(missing)) q;
 if jsonb_array_length(flows)>5000 or jsonb_array_length(resources)>1000 then raise exception 'M3_EVALUATION_BUDGET_EXCEEDED' using errcode='54000';end if;
 return jsonb_build_object('context',ctx,'base_on',p_base,'horizon_on',p_horizon,'policy',policy,'base_minor',base::text,'balances',balances,
  'flows',flows,'missing',missing,'reserves',reserves,'resources',resources,'financial_fingerprint',private.m3_fingerprint(sid));
end $$;
create or replace function private.m3_resource_view(sid uuid,rid uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.planning_resources;x public.planning_resources;derived jsonb:='{}'::jsonb;o jsonb;reserved numeric:=0;proven numeric:=0;gross numeric:=0;refunds numeric:=0;planned numeric:=0;invalid integer:=0;unknown_items integer:=0;
 balance numeric;total_reserved numeric;ctx jsonb:=private.s4a_context(sid);c jsonb;
begin
 select * into r from public.planning_resources where space_id=sid and id=rid;
 if not found then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
 if r.kind='goal' then
  select coalesce(sum((body->>'amount_minor')::numeric),0) into reserved from public.planning_resources where space_id=sid and kind='reserve' and goal_id=rid;
  for x in select * from public.planning_resources where space_id=sid and kind='proof' and goal_id=rid and body->'active'='true'::jsonb loop
   o:=private.m3_origin(sid,jsonb_build_object('kind','bank','entry_id',x.body->'entry_id'),true);
   if (o->>'effective')::boolean and (o->>'effective_on')::date<=(ctx->>'financial_day')::date then proven:=proven+(o->>'gross_minor')::numeric;else invalid:=invalid+1;end if;
  end loop;
  derived:=jsonb_build_object('reserved_minor',private.m3_check_amount(reserved)::text,'auxiliary_proven_minor',private.m3_check_amount(proven)::text,'invalid_proofs',invalid,
   'target_remaining_minor',greatest((r.body->>'target_minor')::numeric-reserved,0)::text,'target_excess_minor',greatest(reserved-(r.body->>'target_minor')::numeric,0)::text,'amounts_are_not_additive',true);
  derived:=derived||jsonb_build_object('needs_review',invalid>0 or exists(select 1 from public.planning_resources rr where rr.space_id=sid and rr.kind='reserve' and rr.goal_id=rid and private.m3_reserve_needs_review(sid,rr.body,(ctx->>'financial_day')::date)),
   'reserve_coverage_requires_review',exists(select 1 from public.planning_resources rr where rr.space_id=sid and rr.kind='reserve' and rr.goal_id=rid and private.m3_reserve_needs_review(sid,rr.body,(ctx->>'financial_day')::date)));
 elsif r.kind in('proof','cost','tag') then
  o:=private.m3_origin(sid,case when r.kind='proof' then jsonb_build_object('kind','bank','entry_id',r.body->'entry_id') else r.body->'origin' end,r.kind='proof');
  derived:=o||jsonb_build_object('valid_at_cutoff',(r.body->>'active')::boolean and (o->>'effective')::boolean and (o->>'effective_on')::date<=(ctx->>'financial_day')::date,'auxiliary_only',r.kind='proof','informational_only',r.kind='tag');
 elsif r.kind='reserve' then
  select coalesce(sum(l.amount_minor::numeric),0) into balance from public.journal_lines l join public.journal_entries e on e.space_id=l.space_id and e.id=l.entry_id
   where l.space_id=sid and l.account_id=r.account_id and e.effective_on<=(ctx->>'financial_day')::date;
  select coalesce(sum((body->>'amount_minor')::numeric),0) into total_reserved from public.planning_resources where space_id=sid and kind='reserve' and account_id=r.account_id;
  for c in select value from jsonb_array_elements(coalesce(r.body->'consumptions','[]')) loop
   o:=private.m3_consumption_origin(sid,c->'origin');if not(o->>'effective')::boolean then invalid:=invalid+1;end if;
  end loop;
  derived:=jsonb_build_object('account_balance_minor',balance::text,'account_reserved_minor',total_reserved::text,'account_coverage_insufficient',total_reserved>greatest(balance,0),'invalid_consumption_proofs',invalid,'no_bank_transfer_required',true);
 elsif r.kind='project' then
  for x in select * from public.planning_resources where space_id=sid and kind='cost' and project_id=rid and body->'active'='true'::jsonb loop
   o:=private.m3_origin(sid,x.body->'origin');
   if (o->>'effective')::boolean and (o->>'effective_on')::date<=(ctx->>'financial_day')::date then gross:=gross+(o->>'gross_minor')::numeric;refunds:=refunds+(o->>'refunds_minor')::numeric;else invalid:=invalid+1;end if;
  end loop;
  for x in select * from public.planning_resources where space_id=sid and kind in('item','purchase') and project_id=rid loop
   if x.body->'real_origin'='null'::jsonb then
    if x.body->>'total_minor' is null then unknown_items:=unknown_items+1;else planned:=planned+(x.body->>'total_minor')::numeric;end if;
   else o:=private.m3_origin(sid,x.body->'real_origin');if not(o->>'effective')::boolean or (o->>'gross_minor')::numeric<>(x.body->>'total_minor')::numeric
    or not exists(select 1 from public.planning_resources cost where cost.space_id=sid and cost.kind='cost' and cost.project_id=rid
     and cost.body->'active'='true'::jsonb and cost.body->>'canonical_identity'=o->>'canonical_identity') then invalid:=invalid+1;end if;end if;
  end loop;
  select coalesce(sum((rr.body->>'amount_minor')::numeric),0) into reserved from public.planning_resources rr join public.planning_resources g on g.space_id=rr.space_id and g.id=rr.goal_id
   where rr.space_id=sid and rr.kind='reserve' and g.kind='goal' and g.project_id=rid;
  for x in select rr.* from public.planning_resources rr join public.planning_resources g on g.space_id=rr.space_id and g.id=rr.goal_id
   where rr.space_id=sid and rr.kind='reserve' and g.kind='goal' and g.project_id=rid and (rr.body->>'amount_minor')::numeric>0 loop
   select coalesce(sum(l.amount_minor::numeric),0) into balance from public.journal_lines l join public.journal_entries e on e.space_id=l.space_id and e.id=l.entry_id
    where l.space_id=sid and l.account_id=x.account_id and e.effective_on<=(ctx->>'financial_day')::date;
   select coalesce(sum((res.body->>'amount_minor')::numeric),0) into total_reserved from public.planning_resources res where res.space_id=sid and res.kind='reserve' and res.account_id=x.account_id;
   if total_reserved>greatest(balance,0) or private.m3_reserve_needs_review(sid,x.body,(ctx->>'financial_day')::date) then invalid:=invalid+1;end if;
   -- A goal's project link does not override an explicit destination elsewhere.
   -- Only the project's own planned identities demonstrate that financing.
   for c in select value from jsonb_array_elements(x.body->'coverage') loop
    if not exists(select 1 from public.planning_resources item where item.space_id=sid and item.project_id=rid and item.kind in('item','purchase')
     and (c->>'identity') like 'plan:'||item.id||':%') then invalid:=invalid+1;end if;
   end loop;
  end loop;
  derived:=jsonb_build_object('gross_cost_minor',private.m3_check_amount(gross)::text,'refunds_minor',private.m3_check_amount(refunds)::text,'net_cost_minor',private.m3_check_amount(gross-refunds)::text,
   'planned_cost_minor',case when unknown_items=0 then private.m3_check_amount(planned)::text else null end,'planned_known_minor',private.m3_check_amount(planned)::text,'unknown_items',unknown_items,
   'reserved_for_project_minor',reserved::text,'budget_remaining_minor',((r.body->>'budget_minor')::numeric-gross+refunds)::text,
   'known_funding_gap_minor',case when invalid=0 and unknown_items=0 then greatest(planned-reserved,0)::text else null end,'funding_complete',invalid=0 and unknown_items=0,'needs_review',invalid>0 or unknown_items>0,'budget_is_not_available_cash',true);
 end if;
 return jsonb_build_object('version','1','space_id',sid,'resource',private.s4a_wire(to_jsonb(r)),'derived',derived,'context',ctx);
end $$;
revoke all on function private.m3_planned_flows(uuid,date,date),private.m3_universe(uuid,date,date,jsonb),private.m3_resource_view(uuid,uuid) from public,anon,authenticated,service_role;
