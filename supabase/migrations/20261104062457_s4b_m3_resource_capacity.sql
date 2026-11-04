-- M3-IA05: do not commit the row that makes the published read universe
-- permanently exceed its capacity. Existing rows/receipts remain usable.
create function private.m3_assert_resource_capacity(sid uuid,additional integer) returns void language plpgsql stable security definer set search_path='' as $$
begin
 if additional is null or additional<0 or (select count(*) from public.planning_resources where space_id=sid)+additional>1000 then
  raise exception 'M3_RESOURCE_CAPACITY_EXCEEDED' using errcode='54000';end if;
end $$;
create function private.m3_resource_capacity_guard() returns trigger language plpgsql volatile security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('financeiro:m3:space:'||new.space_id,0));
 perform private.m3_assert_resource_capacity(new.space_id,1);return new;
end $$;
create trigger m3_resource_capacity before insert on public.planning_resources for each row execute function private.m3_resource_capacity_guard();
create or replace function private.m3_review(sid uuid,action text,rid uuid,kind text,b jsonb,expected jsonb,reason text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare revision text;entity text;body jsonb;old public.planning_resources;ctx jsonb:=private.s4a_context(sid);u jsonb;proposal jsonb;policy jsonb;base date:=(ctx->>'financial_day')::date;horizon date;delta numeric;balance numeric;reserved numeric;reserve_account uuid;reserve_goal uuid;named_project uuid;
begin
 perform private.s4a_object(expected,array['space_revision','resource_revision']);perform private.s4a_natural(expected->'space_revision');perform private.s4a_natural(expected->'resource_revision');
 if action not in('save_policy','save_goal','save_project','save_purchase','save_item','reserve','release','consume','proof','release_proof','assign_cost','release_cost','tag','convert_purchase') then raise exception 'M3_INVALID_ACTION' using errcode='22023';end if;
 if kind is distinct from (case action when 'save_policy' then 'policy' when 'save_goal' then 'goal' when 'save_project' then 'project' when 'save_purchase' then 'purchase' when 'save_item' then 'item' when 'reserve' then 'reserve' when 'release' then 'reserve' when 'consume' then 'reserve' when 'proof' then 'proof' when 'release_proof' then 'proof' when 'assign_cost' then 'cost' when 'release_cost' then 'cost' when 'tag' then 'tag' when 'convert_purchase' then 'goal' end) then raise exception 'M3_INVALID_KIND' using errcode='22023';end if;
 if rid is not null then select * into old from public.planning_resources where space_id=sid and id=rid and planning_resources.kind=m3_review.kind;
  if not found and not(action='save_policy' and rid=sid) then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;end if;
 select coalesce((select h.revision::text from public.planning_heads h where h.space_id=sid),'0') into revision;entity:=coalesce(old.revision::text,'0');
 if expected is distinct from jsonb_build_object('space_revision',revision,'resource_revision',entity) then raise exception 'M3_REVISION_CONFLICT' using errcode='55000';end if;
 body:=private.m3_body(sid,kind,b);
 if old.id is null then perform private.m3_assert_resource_capacity(sid,1);end if;
 if kind='goal' then
  if old.id is not null and body->'purchase_id' is distinct from old.body->'purchase_id' then raise exception 'M3_CONVERSION_IDENTITY_IMMUTABLE' using errcode='55000';end if;
  if old.id is null and body->>'purchase_id' is not null and action<>'convert_purchase' then raise exception 'M3_EXPLICIT_CONVERSION_REQUIRED' using errcode='22023';end if;
 end if;
 if action='convert_purchase' and (rid is not null or body->>'purchase_id' is null) then raise exception 'M3_INVALID_CONVERSION' using errcode='22023';end if;
 if old.id is not null and kind in('proof','cost','tag') and body-array['active'] is distinct from old.body-array['active'] then raise exception 'M3_HISTORICAL_REFERENCE_IMMUTABLE' using errcode='55000';end if;
 if action in('release_proof','release_cost') and (old.id is null or body->'active'<>'false'::jsonb) then raise exception 'M3_EXPLICIT_RELEASE_REQUIRED' using errcode='22023';end if;
 if action in('proof','assign_cost') then
  proposal:=private.m3_origin(sid,case when kind='proof' then jsonb_build_object('kind','bank','entry_id',body->'entry_id') else body->'origin' end,kind='proof');
  if not (proposal->>'effective')::boolean or (proposal->>'effective_on')::date>base or body->'active'<>'true'::jsonb then raise exception 'M3_EVIDENCE_NOT_EFFECTIVE' using errcode='55000';end if;
 end if;
 if action='release' then
  if old.id is null or body-array['amount_minor','coverage'] is distinct from old.body-array['amount_minor','coverage'] or (body->>'amount_minor')::numeric>=(old.body->>'amount_minor')::numeric then raise exception 'M3_EXPLICIT_RELEASE_REQUIRED' using errcode='22023';end if;
 end if;
 if kind='reserve' then
  if old.id is not null and body-array['amount_minor','coverage','consumptions'] is distinct from old.body-array['amount_minor','coverage','consumptions'] then raise exception 'M3_RESERVE_IDENTITY_IMMUTABLE' using errcode='55000';end if;
  if action<>'consume' and body->'consumptions' is distinct from coalesce(old.body->'consumptions','[]'::jsonb) then raise exception 'M3_CONSUMPTION_HISTORY_IMMUTABLE' using errcode='55000';end if;
  if action='consume' then
   if old.id is null or jsonb_array_length(body->'consumptions')<>jsonb_array_length(coalesce(old.body->'consumptions','[]'))+1
    or (body->'consumptions')- (jsonb_array_length(body->'consumptions')-1) is distinct from coalesce(old.body->'consumptions','[]')
   then raise exception 'M3_CONSUMPTION_HISTORY_IMMUTABLE' using errcode='55000';end if;
   proposal:=body->'consumptions'->(jsonb_array_length(body->'consumptions')-1);
   u:=private.m3_consumption_origin(sid,proposal->'origin');
   if not(u->>'effective')::boolean or (u->>'effective_on')::date>base or u->'account_id' is distinct from body->'account_id'
    or (old.body->>'amount_minor')::numeric-(body->>'amount_minor')::numeric<>private.m3_amount(proposal->'amount_minor',true)
   then raise exception 'M3_VALID_CONSUMPTION_REQUIRED' using errcode='55000';end if;
   select coalesce(sum((c.value->>'amount_minor')::numeric),0) into reserved from public.planning_resources r
    cross join lateral jsonb_array_elements(coalesce(r.body->'consumptions','[]')) c(value)
    where r.space_id=sid and r.kind='reserve' and private.m3_consumption_origin(sid,c.value->'origin')->>'canonical_identity'=u->>'canonical_identity';
   if reserved+private.m3_amount(proposal->'amount_minor',true)>(u->>'gross_minor')::numeric then raise exception 'M3_CONSUMPTION_CAPACITY_EXCEEDED' using errcode='55000';end if;
  end if;
 end if;
 select r.body into policy from public.planning_resources r where r.space_id=sid and r.kind='policy';
 horizon:=least(base+coalesce((policy->>'horizon_days')::integer,90),(base+interval '12 months')::date);
 u:=private.m3_universe(sid,base,horizon,case when kind='policy' then body end);
 if kind='reserve' then
  delta:=(body->>'amount_minor')::numeric-coalesce((old.body->>'amount_minor')::numeric,0);
  if action='reserve' and delta<=0 then raise exception 'M3_INVALID_RESERVE_INCREASE' using errcode='22023';end if;
  if delta>0 then
   -- Validate the proposed covered curve, rather than charging an already
   -- represented obligation a second time as unrelated new commitment.
   select coalesce(jsonb_agg(z.value),'[]') into proposal from jsonb_array_elements(u->'reserves') z(value) where z.value->>'id' is distinct from rid::text;
   proposal:=private.m3_curve(jsonb_set(u,'{reserves}',proposal||jsonb_build_array(jsonb_build_object('body',body))),false);
   if proposal->>'budget_minor' is null or (proposal->>'minimum_minor')::numeric<0 then raise exception 'M3_CONSERVATIVE_COVERAGE_REQUIRED' using errcode='55000';end if;
   if not(u->'policy'->'accounts' @> jsonb_build_array(body->'account_id')) then raise exception 'M3_RESERVE_OUTSIDE_SCOPE' using errcode='55000';end if;
   select (a->>'amount_minor')::numeric into balance from jsonb_array_elements(u->'balances') a where a->'account_id'=body->'account_id';
   reserve_account:=(body->>'account_id')::uuid;reserve_goal:=(body->>'goal_id')::uuid;
   select coalesce(sum((r.body->>'amount_minor')::numeric),0) into reserved from public.planning_resources r where r.space_id=sid and r.kind='reserve' and r.account_id=reserve_account;
   if delta>greatest(balance-reserved,0) then raise exception 'M3_ACCOUNT_COVERAGE_REQUIRED' using errcode='55000';end if;
   select (g.body->>'target_minor')::numeric-coalesce((select sum((r.body->>'amount_minor')::numeric) from public.planning_resources r where r.space_id=sid and r.kind='reserve' and r.goal_id=g.id),0)
    into balance from public.planning_resources g where g.space_id=sid and g.id=reserve_goal and g.kind='goal' and g.body->'paused'='false'::jsonb;
   if balance is null or delta>balance then raise exception 'M3_GOAL_CAPACITY_EXCEEDED' using errcode='55000';end if;
  end if;
 end if;
 reserve_account:=(body->>'account_id')::uuid;reserve_goal:=(body->>'goal_id')::uuid;named_project:=(body->>'project_id')::uuid;
 return jsonb_build_object('version','1','action',action,'resource_id',rid,'kind',kind,'body',body,'expected',expected,'reason',reason,'context',ctx,
  'financial_fingerprint',u->'financial_fingerprint','coverage',jsonb_build_object('base_on',u->'base_on','horizon_on',u->'horizon_on','conservative',private.m3_curve(u,false)-'points'),'before',case when old.id is null then null else old.body end,
  'names',jsonb_build_object('account',(select a.name from public.accounts a where a.space_id=sid and a.id=reserve_account),
   'goal',(select g.body->>'name' from public.planning_resources g where g.space_id=sid and g.id=reserve_goal),
   'project',(select pr.body->>'name' from public.planning_resources pr where pr.space_id=sid and pr.id=named_project),
   'accounts',(select jsonb_agg(a.name order by a.id) from public.accounts a where a.space_id=sid and body->'accounts' @> jsonb_build_array(a.id))));
end $$;
create or replace function private.m3_distribution_review(sid uuid,account uuid,suggestion jsonb,expected jsonb,reason text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actual jsonb:=public.suggest_personal_goal_distribution();ctx jsonb:=private.s4a_context(sid);revision text;amount numeric;cash numeric;reserved numeric;
begin
 perform private.s4a_object(expected,array['space_revision']);perform private.s4a_natural(expected->'space_revision');
 select coalesce((select h.revision::text from public.planning_heads h where h.space_id=sid),'0') into revision;
 if expected is distinct from jsonb_build_object('space_revision',revision) then raise exception 'M3_REVISION_CONFLICT' using errcode='55000';end if;
 if not exists(select 1 from public.accounts where space_id=sid and id=account and kind='asset') then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
 if suggestion is distinct from actual or suggestion->>'scenario'<>'conservative' or suggestion->'conditional'<>'false'::jsonb then raise exception 'M3_CONSERVATIVE_REVIEW_REQUIRED' using errcode='55000';end if;
 if not(actual->'projection'->'policy'->'accounts' @> jsonb_build_array(account)) then raise exception 'M3_RESERVE_OUTSIDE_SCOPE' using errcode='55000';end if;
 select coalesce(sum((value->>'amount_minor')::numeric),0) into amount from jsonb_array_elements(actual->'allocations');
 if amount<=0 then raise exception 'M3_NO_DISTRIBUTION_CAPACITY' using errcode='55000';end if;
 perform private.m3_assert_resource_capacity(sid,(select count(*)::integer from jsonb_array_elements(actual->'allocations') where (value->>'amount_minor')::numeric>0));
 select (value->>'amount_minor')::numeric into cash from jsonb_array_elements(actual->'projection'->'balances') where value->>'account_id'=account::text;
 select coalesce(sum((r.body->>'amount_minor')::numeric),0) into reserved from public.planning_resources r where r.space_id=sid and r.kind='reserve' and r.account_id=account;
 if amount>greatest(cash-reserved,0) then raise exception 'M3_ACCOUNT_COVERAGE_REQUIRED' using errcode='55000';end if;
 if (select count(*) from jsonb_array_elements(actual->'allocations') where (value->>'amount_minor')::numeric>0)>99 then raise exception 'M3_MANIFEST_BUDGET_EXCEEDED' using errcode='54000';end if;
 return jsonb_build_object('version','1','action','accept_distribution','account_id',account,'suggestion',actual,'expected',expected,'reason',reason,'context',ctx);
end $$;
revoke all on function private.m3_assert_resource_capacity(uuid,integer),private.m3_resource_capacity_guard(),private.m3_review(uuid,text,uuid,text,jsonb,jsonb,text),private.m3_distribution_review(uuid,uuid,jsonb,jsonb,text) from public,anon,authenticated,service_role;
