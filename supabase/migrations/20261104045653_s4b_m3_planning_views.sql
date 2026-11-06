create function private.m3_resource_view(sid uuid,rid uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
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
   else o:=private.m3_origin(sid,x.body->'real_origin');if not(o->>'effective')::boolean or (o->>'gross_minor')::numeric<>(x.body->>'total_minor')::numeric then invalid:=invalid+1;end if;end if;
  end loop;
  select coalesce(sum((rr.body->>'amount_minor')::numeric),0) into reserved from public.planning_resources rr join public.planning_resources g on g.space_id=rr.space_id and g.id=rr.goal_id
   where rr.space_id=sid and rr.kind='reserve' and g.kind='goal' and g.project_id=rid;
  for x in select rr.* from public.planning_resources rr join public.planning_resources g on g.space_id=rr.space_id and g.id=rr.goal_id
   where rr.space_id=sid and rr.kind='reserve' and g.kind='goal' and g.project_id=rid and (rr.body->>'amount_minor')::numeric>0 loop
   select coalesce(sum(l.amount_minor::numeric),0) into balance from public.journal_lines l join public.journal_entries e on e.space_id=l.space_id and e.id=l.entry_id
    where l.space_id=sid and l.account_id=x.account_id and e.effective_on<=(ctx->>'financial_day')::date;
   select coalesce(sum((res.body->>'amount_minor')::numeric),0) into total_reserved from public.planning_resources res where res.space_id=sid and res.kind='reserve' and res.account_id=x.account_id;
   if total_reserved>greatest(balance,0) then invalid:=invalid+1;end if;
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
create function public.get_personal_planning_resource(p_resource_id jsonb) returns jsonb language sql stable security definer set search_path='' as $$
 select private.m3_resource_view(private.personal_operation_space(),private.s4a_uuid(p_resource_id));
$$;
create function public.get_personal_planning_children(p_parent_id jsonb,p_kind text,p_cursor jsonb default null,p_limit integer default 20) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();parent uuid:=private.s4a_uuid(p_parent_id);revision text;after_id uuid;items jsonb;more boolean;cursor jsonb;digest text;
begin
 if not exists(select 1 from public.planning_resources where space_id=sid and id=parent and kind in('goal','project')) then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
 if p_kind is null or p_kind not in('reserve','proof','item','cost','tag','goal','purchase') or p_limit is null or p_limit not between 1 and 100 then raise exception 'M3_INVALID_INPUT' using errcode='22023';end if;
 select h.revision::text into revision from public.planning_heads h where h.space_id=sid;digest:=private.m3_fingerprint(sid);
 if p_cursor is not null then
  perform private.s4a_object(p_cursor,array['parent','kind','revision','fingerprint','after']);after_id:=private.s4a_uuid(p_cursor->'after');
  if p_cursor-array['after'] is distinct from jsonb_build_object('parent',parent,'kind',p_kind,'revision',revision,'fingerprint',digest) then raise exception 'M3_CURSOR_CONFLICT' using errcode='55000';end if;
  if not exists(select 1 from public.planning_resources where space_id=sid and id=after_id and kind=p_kind and (goal_id=parent or project_id=parent)) then raise exception 'M3_CURSOR_CONFLICT' using errcode='55000';end if;
 end if;
 with selected as(select * from public.planning_resources where space_id=sid and kind=p_kind and (goal_id=parent or project_id=parent) and (after_id is null or id>after_id) order by id limit p_limit+1)
 select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(q)-'n') order by id) filter(where n<=p_limit),'[]'),count(*)>p_limit into items,more from(select s.*,row_number() over(order by id) n from selected s) q;
 if more then cursor:=jsonb_build_object('parent',parent,'kind',p_kind,'revision',revision,'fingerprint',digest,'after',items->(jsonb_array_length(items)-1)->'id');end if;
 return jsonb_build_object('version','1','space_id',sid,'items',items,'next_cursor',cursor,'coverage',jsonb_build_object('page_complete',true,'has_more',more));
end $$;

create function private.m3_purchase_candidate(u jsonb,b jsonb,rid uuid,on_date date) returns jsonb language plpgsql stable set search_path='' as $$
declare flows jsonb;identity text;offset_days integer:=on_date-(b->>'entry_on')::date;n integer:=jsonb_array_length(b->'due_dates');remaining numeric:=(b->>'total_minor')::numeric-(b->>'entry_minor')::numeric;
 entry numeric:=(b->>'entry_minor')::numeric;part numeric:=trunc(remaining/n);extra integer:=mod(remaining,n)::integer;day date;complete boolean:=true;horizon date:=(u->>'horizon_on')::date;
begin
 identity:=case when b->'target'->>'kind'='payable' then 'payable:'||(b->'target'->>'id') when b->'target'->>'kind'='recurrence' then 'recurrence:'||(b->'target'->'key')::text else null end;
 select coalesce(jsonb_agg(z.value order by z.value->>'identity'),'[]') into flows from jsonb_array_elements(u->'flows') z(value)
  where z.value->>'identity' not like 'plan:'||rid||':%' and z.value->>'identity' is distinct from identity;
 if entry>0 then if on_date>horizon then complete:=false;else flows:=flows||jsonb_build_array(private.m3_flow('plan:'||rid||':entry',on_date,entry,'out','estimated','{}'));end if;end if;
 for i in 0..n-1 loop
  day:=(b->'due_dates'->>i)::date+offset_days;
  if day>horizon then complete:=false;else flows:=flows||jsonb_build_array(private.m3_flow('plan:'||rid||':'||i,day,part+case when i<extra then 1 else 0 end,'out','estimated','{}'));end if;
 end loop;
 return jsonb_build_object('schedule_complete',complete,'conservative',private.m3_curve(jsonb_set(u,'{flows}',flows),false),'estimated',private.m3_curve(jsonb_set(u,'{flows}',flows),true));
end $$;
create function public.simulate_personal_planned_purchase(p_purchase_id jsonb,p_from jsonb default null,p_to jsonb default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();rid uuid:=private.s4a_uuid(p_purchase_id);r public.planning_resources;p jsonb:=public.get_personal_financial_projection();u jsonb;
 lo date;hi date;d date;conservative date;estimated date;candidate jsonb;partial boolean:=false;evaluation_complete boolean:=true;
begin
 select * into r from public.planning_resources where space_id=sid and id=rid and kind in('purchase','item');
 if not found then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
 if r.body->'real_origin'<>'null'::jsonb then raise exception 'M3_PURCHASE_ALREADY_REALIZED' using errcode='55000';end if;
 lo:=case when p_from is null then (p->>'base_on')::date else private.s4a_date(p_from) end;
 hi:=case when p_to is null then (p->>'horizon_on')::date else private.s4a_date(p_to) end;
 if lo<(p->>'base_on')::date or hi<lo or hi>(p->>'horizon_on')::date then raise exception 'M3_INVALID_RANGE' using errcode='22023';end if;
 u:=private.m3_universe(sid,(p->>'base_on')::date,(p->>'horizon_on')::date);
 if (hi-lo+1)*(jsonb_array_length(u->'flows')+jsonb_array_length(r.body->'due_dates')+1)>20000 then raise exception 'M3_SIMULATION_BUDGET_EXCEEDED' using errcode='54000';end if;
 for d in select generate_series(lo,hi,interval '1 day')::date loop
  candidate:=private.m3_purchase_candidate(u,r.body,rid,d);partial:=partial or not(candidate->>'schedule_complete')::boolean;
  evaluation_complete:=evaluation_complete and (candidate->>'schedule_complete')::boolean and (candidate->'conservative'->>'complete')::boolean and (candidate->'estimated'->>'complete')::boolean;
  if (candidate->>'schedule_complete')::boolean then
   if conservative is null and (candidate->'conservative'->>'complete')::boolean and (candidate->'conservative'->>'minimum_minor')::numeric>=0 then conservative:=d;end if;
   if estimated is null and (candidate->'estimated'->>'complete')::boolean and (candidate->'estimated'->>'minimum_minor')::numeric>=0 then estimated:=d;end if;
  end if;
  if conservative is not null and estimated is not null then exit;end if;
 end loop;
 return jsonb_build_object('version','1','space_id',sid,'purchase_id',rid,'conservative_on',conservative,'estimated_on',estimated,'conditional',estimated is not null and conservative is null,
  'from',lo,'to',hi,'horizon_on',p->'horizon_on','partial_candidates',partial,'evaluation_complete',evaluation_complete,'no_date_is_not_permanent_impossibility',true,'date_shift_assumption','whole explicit schedule shifted by civil days from entry_on',
  'no_financial_writes',true,'projection',p);
end $$;
revoke all on function private.m3_resource_view(uuid,uuid),private.m3_purchase_candidate(jsonb,jsonb,uuid,date) from public,anon,authenticated,service_role;
revoke all on function public.get_personal_planning_resource(jsonb),public.simulate_personal_planned_purchase(jsonb,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.get_personal_planning_resource(jsonb),public.simulate_personal_planned_purchase(jsonb,jsonb,jsonb) to authenticated;
revoke all on function public.get_personal_planning_children(jsonb,text,jsonb,integer) from public,anon,authenticated,service_role;
grant execute on function public.get_personal_planning_children(jsonb,text,jsonb,integer) to authenticated;
