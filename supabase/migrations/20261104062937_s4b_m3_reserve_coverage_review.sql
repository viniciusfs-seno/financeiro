-- M3-IA06: reserved metadata is not proof of current liquid coverage.
-- Later legacy writes remain legal; read models expose review, never repair cash.
create function private.m3_reserve_needs_review(sid uuid,b jsonb,cut date) returns boolean language plpgsql stable security definer set search_path='' as $$
declare balance numeric;reserved numeric;c jsonb;o jsonb;
begin
 if (b->>'amount_minor')::numeric>0 then
  select coalesce(sum(l.amount_minor::numeric),0) into balance from public.journal_lines l join public.journal_entries e on e.space_id=l.space_id and e.id=l.entry_id
   where l.space_id=sid and l.account_id=(b->>'account_id')::uuid and e.effective_on<=cut;
  select coalesce(sum((r.body->>'amount_minor')::numeric),0) into reserved from public.planning_resources r where r.space_id=sid and r.kind='reserve' and r.account_id=(b->>'account_id')::uuid;
  if reserved>greatest(balance,0) or not exists(select 1 from public.planning_resources p where p.space_id=sid and p.kind='policy' and p.body->'accounts' @> jsonb_build_array(b->'account_id')) then return true;end if;
 end if;
 for c in select value from jsonb_array_elements(coalesce(b->'consumptions','[]'::jsonb)) loop
  o:=private.m3_consumption_origin(sid,c->'origin');if not(o->>'effective')::boolean or (o->>'effective_on')::date>cut then return true;end if;
 end loop;
 return false;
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
   else o:=private.m3_origin(sid,x.body->'real_origin');if not(o->>'effective')::boolean or (o->>'gross_minor')::numeric<>(x.body->>'total_minor')::numeric then invalid:=invalid+1;end if;end if;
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
revoke all on function private.m3_reserve_needs_review(uuid,jsonb,date),private.m3_resource_view(uuid,uuid) from public,anon,authenticated,service_role;
