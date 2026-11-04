-- AM3-06/P2: evidence outside the evaluated horizon cannot replace a flow inside it.
-- Retain AM3-01/03 reserve reconciliation; this only narrows actual-flow substitution.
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
   where (ev->'source'->>'effective')::boolean and (ev->'source'->>'effective_on')::date>p_base and (ev->'source'->>'effective_on')::date<=p_horizon and ev->'source'->>'kind'='bank'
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
   where (ev->'source'->>'effective')::boolean and (ev->'source'->>'effective_on')::date>p_base and (ev->'source'->>'effective_on')::date<=p_horizon and ev->'source'->>'kind'='bank'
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
revoke all on function private.m3_universe(uuid,date,date,jsonb) from public,anon,authenticated,service_role;
