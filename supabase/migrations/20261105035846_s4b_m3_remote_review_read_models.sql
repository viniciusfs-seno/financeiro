-- PR21 remote review: historical realization horizon and exact destination capacity.
-- Read models only; no data repair, writer, manifest, ACL or financial fact changes.
create or replace function private.m3_planned_flows(sid uuid,base date,horizon date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare flows jsonb:='[]'::jsonb;targets jsonb:='[]'::jsonb;missing jsonb:='[]'::jsonb;r public.planning_resources;b jsonb;origin jsonb;src jsonb;attendance jsonb;
 remaining numeric;entry numeric;count_parcels integer;part numeric;extra integer;day date;residual numeric;destination text;
begin
 for r in select * from public.planning_resources where space_id=sid and kind in('purchase','item') and body->'active'='true'::jsonb order by id loop
  b:=r.body;
  if r.project_id is not null and not exists(select 1 from public.planning_resources p where p.space_id=sid and p.id=r.project_id and p.kind='project' and p.body->'active'='true'::jsonb) then continue;end if;
  if b->'real_origin'<>'null'::jsonb then
   origin:=private.m3_origin(sid,b->'real_origin');
   if not(origin->>'effective')::boolean or (origin->>'effective_on')::date>horizon
    or (origin->>'gross_minor')::numeric<>(b->>'total_minor')::numeric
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
create or replace function private.m3_resource_view(sid uuid,rid uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.planning_resources;x public.planning_resources;derived jsonb:='{}'::jsonb;o jsonb;reserved numeric:=0;proven numeric:=0;gross numeric:=0;refunds numeric:=0;planned numeric:=0;invalid integer:=0;unknown_items integer:=0;
 balance numeric;total_reserved numeric;ctx jsonb:=private.s4a_context(sid);c jsonb;planned_flows jsonb;flow jsonb;covered numeric;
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
  -- Reuse the authoritative planned schedule instead of accepting an ID prefix.
  -- Outside the maximum demonstrable horizon, a destination cannot prove funding.
  planned_flows:=private.m3_planned_flows(sid,(ctx->>'financial_day')::date,((ctx->>'financial_day')::date+interval '12 months')::date)->'flows';
  for x in select rr.* from public.planning_resources rr join public.planning_resources g on g.space_id=rr.space_id and g.id=rr.goal_id
   where rr.space_id=sid and rr.kind='reserve' and g.kind='goal' and g.project_id=rid and (rr.body->>'amount_minor')::numeric>0 loop
   select coalesce(sum(l.amount_minor::numeric),0) into balance from public.journal_lines l join public.journal_entries e on e.space_id=l.space_id and e.id=l.entry_id
    where l.space_id=sid and l.account_id=x.account_id and e.effective_on<=(ctx->>'financial_day')::date;
   select coalesce(sum((res.body->>'amount_minor')::numeric),0) into total_reserved from public.planning_resources res where res.space_id=sid and res.kind='reserve' and res.account_id=x.account_id;
   if total_reserved>greatest(balance,0) or private.m3_reserve_needs_review(sid,x.body,(ctx->>'financial_day')::date) then invalid:=invalid+1;end if;
   -- A goal's project link does not override an explicit destination elsewhere.
   -- Only the project's own planned identities demonstrate that financing.
   for c in select value from jsonb_array_elements(x.body->'coverage') loop
    select f.value into flow from jsonb_array_elements(planned_flows) f(value)
     where f.value->>'identity'=c->>'identity' and exists(
      select 1 from public.planning_resources item where item.space_id=sid and item.project_id=rid
       and item.kind in('item','purchase') and item.id::text=f.value->'source'->>'id');
    if flow is null or flow->>'direction'<>'out' or flow->>'amount_minor' is null then invalid:=invalid+1;
    else
     -- Capacity belongs to the flow, not to one reserve or one linked goal.
     select coalesce(sum((cv.value->>'amount_minor')::numeric),0) into covered
      from public.planning_resources rr cross join lateral jsonb_array_elements(rr.body->'coverage') cv(value)
      where rr.space_id=sid and rr.kind='reserve' and cv.value->>'identity'=c->>'identity';
     if covered>(flow->>'amount_minor')::numeric then invalid:=invalid+1;end if;
    end if;
   end loop;
  end loop;
  derived:=jsonb_build_object('gross_cost_minor',private.m3_check_amount(gross)::text,'refunds_minor',private.m3_check_amount(refunds)::text,'net_cost_minor',private.m3_check_amount(gross-refunds)::text,
   'planned_cost_minor',case when unknown_items=0 then private.m3_check_amount(planned)::text else null end,'planned_known_minor',private.m3_check_amount(planned)::text,'unknown_items',unknown_items,
   'reserved_for_project_minor',reserved::text,'budget_remaining_minor',((r.body->>'budget_minor')::numeric-gross+refunds)::text,
   'known_funding_gap_minor',case when invalid=0 and unknown_items=0 then greatest(planned-reserved,0)::text else null end,'funding_complete',invalid=0 and unknown_items=0,'needs_review',invalid>0 or unknown_items>0,'budget_is_not_available_cash',true);
 end if;
 return jsonb_build_object('version','1','space_id',sid,'resource',private.s4a_wire(to_jsonb(r)),'derived',derived,'context',ctx);
end $$;
revoke all on function private.m3_planned_flows(uuid,date,date),private.m3_resource_view(uuid,uuid) from public,anon,authenticated,service_role;
