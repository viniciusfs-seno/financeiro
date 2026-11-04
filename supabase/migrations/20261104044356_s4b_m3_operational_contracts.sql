create function private.m3_canonical(v jsonb) returns jsonb language plpgsql stable set search_path='' as $$
declare result jsonb:='{}'::jsonb;k text;x jsonb;
begin
 if jsonb_typeof(v)='array' then select coalesce(jsonb_agg(private.m3_canonical(value) order by ordinality),'[]') into result from jsonb_array_elements(v) with ordinality;return result;end if;
 if jsonb_typeof(v) is distinct from 'object' then return v;end if;
 for k,x in select key,value from jsonb_each(v) loop
  if k=any(array['id','resource_id','goal_id','project_id','account_id','entry_id','transaction_id','purchase_id','card_id','request_id','p_request_id']) and jsonb_typeof(x)='string'
   and (x#>>'{}')~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then x:=to_jsonb(lower(x#>>'{}'));
  elsif k='accounts' and jsonb_typeof(x)='array' then select coalesce(jsonb_agg(value order by value),'[]') into x from(select distinct to_jsonb(lower(value#>>'{}')) value from jsonb_array_elements(x)) z;
  else x:=private.m3_canonical(x);end if;
  result:=result||jsonb_build_object(k,x);
 end loop;return result;
end $$;
create function private.m3_integer(v jsonb,lo integer,hi integer) returns integer language plpgsql immutable set search_path='' as $$
declare n numeric;
begin if jsonb_typeof(v) is distinct from 'number' or (v#>>'{}')!~'^(0|[1-9][0-9]*)$' then raise exception 'M3_INVALID_INTEGER' using errcode='22023';end if;
 n:=(v#>>'{}')::numeric;if n<lo or n>hi then raise exception 'M3_INVALID_INTEGER' using errcode='22023';end if;return n::integer;end $$;
create function private.m3_reference(sid uuid,rid jsonb,k text) returns void language plpgsql stable security definer set search_path='' as $$
begin if rid is null or rid='null'::jsonb then return;end if;
 if not exists(select 1 from public.planning_resources where space_id=sid and id=private.s4a_uuid(rid) and kind=k)
 then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;end $$;
create function private.m3_origin(sid uuid,o jsonb,proof boolean default false) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare e public.journal_entries;t public.card_transactions;root uuid;amount numeric;account uuid;
begin
 if o->>'kind'='bank' then
  perform private.s4a_object(o,array['kind','entry_id']);
  select * into e from public.journal_entries where space_id=sid and id=private.s4a_uuid(o->'entry_id');
  if not found or e.kind<>(case when proof then 'transfer' else 'expense' end) then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
  with recursive chain(id) as(select e.id union select c.original_entry_id from public.personal_corrections c join chain p on c.replacement_entry_id=p.id where c.space_id=sid)
  select c.id into root from chain c where not exists(select 1 from public.personal_corrections p where p.space_id=sid and p.replacement_entry_id=c.id);
  select abs(l.amount_minor::numeric),l.account_id into amount,account from public.journal_lines l join public.accounts a on a.space_id=l.space_id and a.id=l.account_id
   where l.space_id=sid and l.entry_id=e.id and a.kind='asset' and l.amount_minor<0;
  return jsonb_build_object('canonical_identity','bank:'||root,'effective',private.import_entry_effective(sid,e.id),'effective_on',e.effective_on,
   'gross_minor',amount::text,'refunds_minor','0','net_minor',amount::text,'account_id',account,'entry_id',e.id);
 elsif o->>'kind'='card_purchase' and not proof then
  perform private.s4a_object(o,array['kind','transaction_id']);
  select * into t from public.card_transactions where space_id=sid and id=private.s4a_uuid(o->'transaction_id') and kind='purchase';
  if not found then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
  select coalesce(sum(r.amount_minor::numeric),0) into amount from public.card_transactions r where r.space_id=sid and r.purchase_root_id=t.purchase_root_id and r.kind='refund'
   and r.effective_on<=(private.s4a_context(sid)->>'financial_day')::date
   and not exists(select 1 from public.card_transactions rev where rev.space_id=sid and rev.reversal_of=r.id);
  return jsonb_build_object('canonical_identity','card:'||t.purchase_root_id,'effective',not exists(select 1 from public.card_transactions rev where rev.space_id=sid and rev.reversal_of=t.id),
   'effective_on',t.effective_on,'gross_minor',t.amount_minor::text,'refunds_minor',amount::text,'net_minor',(t.amount_minor-amount)::text,'card_id',t.card_id,'transaction_id',t.id);
 end if;raise exception 'M3_INVALID_ORIGIN' using errcode='22023';
end $$;
-- Settlement is admissible for consuming a reserve, never as project consumption.
create function private.m3_consumption_origin(sid uuid,o jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare e public.journal_entries;l public.journal_lines;
begin
 if o->>'kind'='bank' then
  perform private.s4a_object(o,array['kind','entry_id']);select * into e from public.journal_entries where space_id=sid and id=private.s4a_uuid(o->'entry_id');
  if found and e.kind='card_payment' then
   select jl.* into l from public.journal_lines jl join public.accounts a on a.space_id=jl.space_id and a.id=jl.account_id
    where jl.space_id=sid and jl.entry_id=e.id and a.kind='asset' and jl.amount_minor<0;
   if not found then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
   return jsonb_build_object('canonical_identity','settlement:'||e.id,'effective',private.import_entry_effective(sid,e.id),'effective_on',e.effective_on,
    'gross_minor',abs(l.amount_minor::numeric)::text,'refunds_minor','0','net_minor',abs(l.amount_minor::numeric)::text,'account_id',l.account_id,'entry_id',e.id,'meaning','settlement_not_consumption');
  end if;
 end if;return private.m3_origin(sid,o);
end $$;
create function private.m3_body(sid uuid,k text,b jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare x jsonb;n numeric;v jsonb;o jsonb;ids jsonb;
begin
 case k
 when 'policy' then
  perform private.s4a_object(b,array['accounts','margin_minor','horizon_days']);
  if jsonb_typeof(b->'accounts') is distinct from 'array' or jsonb_array_length(b->'accounts') not between 1 and 100 then raise exception 'M3_INVALID_ACCOUNTS' using errcode='22023';end if;
  for x in select value from jsonb_array_elements(b->'accounts') loop
   if not exists(select 1 from public.accounts where space_id=sid and id=private.s4a_uuid(x) and kind='asset') then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
  end loop;
  select jsonb_agg(to_jsonb(i) order by i) into ids from(select distinct private.s4a_uuid(value) i from jsonb_array_elements(b->'accounts')) q;
  perform private.m3_amount(b->'margin_minor');perform private.m3_integer(b->'horizon_days',1,366);b:=jsonb_set(b,'{accounts}',ids);
 when 'goal' then
  perform private.s4a_object(b,array['name','target_minor','deadline','weight','minimum_minor','maximum_minor','paused','project_id','purchase_id']);
  perform private.s4a_text(b->'name',120);perform private.m3_amount(b->'target_minor',true);perform private.m3_integer(b->'weight',1,1000);
  perform private.m3_amount(b->'minimum_minor');if b->'maximum_minor'<>'null'::jsonb then perform private.m3_amount(b->'maximum_minor');end if;
  perform private.central_boolean(b->'paused');if b->'deadline'<>'null'::jsonb then perform private.s4a_date(b->'deadline');end if;
  perform private.m3_reference(sid,b->'project_id','project');
  if b->'purchase_id'<>'null'::jsonb and not exists(select 1 from public.planning_resources where space_id=sid and id=private.s4a_uuid(b->'purchase_id') and kind in('purchase','item')) then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
 when 'project' then
  perform private.s4a_object(b,array['name','starts_on','ends_on','budget_minor','active']);
  perform private.s4a_text(b->'name',120);perform private.s4a_date(b->'starts_on');perform private.s4a_date(b->'ends_on');perform private.m3_amount(b->'budget_minor');perform private.central_boolean(b->'active');
  if b->>'starts_on'>b->>'ends_on' then raise exception 'M3_INVALID_RANGE' using errcode='22023';end if;
 when 'reserve' then
  perform private.s4a_object(b,array['goal_id','account_id','amount_minor','coverage','consumptions'],array['goal_id','account_id','amount_minor','coverage']);
  b:=jsonb_build_object('consumptions','[]'::jsonb)||b;
  perform private.m3_reference(sid,b->'goal_id','goal');perform private.m3_amount(b->'amount_minor');
  if jsonb_typeof(b->'consumptions') is distinct from 'array' or jsonb_array_length(b->'consumptions')>100 then raise exception 'M3_CONSUMPTION_BUDGET_EXCEEDED' using errcode='54000';end if;
  for x in select value from jsonb_array_elements(b->'consumptions') loop
   perform private.s4a_object(x,array['origin','amount_minor']);perform private.m3_consumption_origin(sid,x->'origin');perform private.m3_amount(x->'amount_minor',true);
  end loop;
  if not exists(select 1 from public.accounts where space_id=sid and id=private.s4a_uuid(b->'account_id') and kind='asset') then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
  if jsonb_typeof(b->'coverage') is distinct from 'array' or jsonb_array_length(b->'coverage')>100 then raise exception 'M3_INVALID_COVERAGE' using errcode='22023';end if;
  n:=0;for x in select value from jsonb_array_elements(b->'coverage') loop
   perform private.s4a_object(x,array['identity','amount_minor']);perform private.s4a_text(x->'identity',500);n:=n+private.m3_amount(x->'amount_minor',true);
  end loop;if n>private.m3_amount(b->'amount_minor') or (select count(distinct value->>'identity') from jsonb_array_elements(b->'coverage'))<>jsonb_array_length(b->'coverage') then raise exception 'M3_INVALID_COVERAGE' using errcode='22023';end if;
 when 'proof' then
  perform private.s4a_object(b,array['goal_id','entry_id','active','canonical_identity'],array['goal_id','entry_id','active']);perform private.m3_reference(sid,b->'goal_id','goal');perform private.central_boolean(b->'active');
  o:=private.m3_origin(sid,jsonb_build_object('kind','bank','entry_id',b->'entry_id'),true);
  b:=b||jsonb_build_object('canonical_identity',o->'canonical_identity');
 when 'cost','tag' then
  perform private.s4a_object(b,array['project_id','origin','active','canonical_identity'],array['project_id','origin','active']);perform private.m3_reference(sid,b->'project_id','project');perform private.central_boolean(b->'active');
  o:=private.m3_origin(sid,b->'origin');b:=b||jsonb_build_object('canonical_identity',o->'canonical_identity');
 when 'purchase','item' then
  perform private.s4a_object(b,array['name','total_minor','entry_minor','entry_on','due_dates','active','project_id','real_origin','target','medium','card_id','real_identity'],array['name','total_minor','entry_minor','entry_on','due_dates','active','project_id','real_origin','target','medium','card_id']);
  b:=b||jsonb_build_object('real_identity',null);
  perform private.s4a_text(b->'name',120);
  n:=case when k='item' and b->'total_minor'='null'::jsonb then null else private.m3_amount(b->'total_minor',true) end;
  if (n is null and private.m3_amount(b->'entry_minor')<>0) or private.m3_amount(b->'entry_minor')>=n then raise exception 'M3_INVALID_ENTRY' using errcode='22023';end if;
  perform private.s4a_date(b->'entry_on');perform private.central_boolean(b->'active');perform private.m3_reference(sid,b->'project_id','project');
  if jsonb_typeof(b->'due_dates') is distinct from 'array' or jsonb_array_length(b->'due_dates') not between 1 and 120 then raise exception 'M3_INVALID_INSTALLMENTS' using errcode='22023';end if;
  v:=null;for x in select value from jsonb_array_elements(b->'due_dates') loop perform private.s4a_date(x);if v is not null and x#>>'{}'<v#>>'{}' then raise exception 'M3_INVALID_INSTALLMENTS' using errcode='22023';end if;v:=x;end loop;
  if n-private.m3_amount(b->'entry_minor')<jsonb_array_length(b->'due_dates') then raise exception 'M3_INVALID_INSTALLMENTS' using errcode='22023';end if;
  if b->>'medium' not in('bank','card') or jsonb_typeof(b->'medium')<>'string' then raise exception 'M3_INVALID_INPUT' using errcode='22023';end if;
  if b->>'medium'='card' then
   if not exists(select 1 from public.credit_cards where space_id=sid and id=private.s4a_uuid(b->'card_id')) then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
  elsif b->'card_id'<>'null'::jsonb then raise exception 'M3_INVALID_INPUT' using errcode='22023';end if;
  if b->'real_origin'<>'null'::jsonb then
   o:=private.m3_origin(sid,b->'real_origin');b:=b||jsonb_build_object('real_identity',o->'canonical_identity');
   if b->>'project_id' is not null and not exists(select 1 from public.planning_resources r where r.space_id=sid and r.kind='cost' and r.project_id=(b->>'project_id')::uuid and r.body->>'canonical_identity'=o->>'canonical_identity' and r.body->'active'='true'::jsonb)
   then raise exception 'M3_ASSIGN_COST_BEFORE_REALIZATION' using errcode='55000';end if;
   if b->'target'<>'null'::jsonb then raise exception 'M3_LINK_OBLIGATION_WITH_ITS_OWN_ENGINE' using errcode='22023';end if;
  end if;
  if b->'target'<>'null'::jsonb then
   x:=private.central_target(b->'target');
   if x->>'kind'='invoice' then raise exception 'M3_INVALID_TARGET' using errcode='22023';end if;
   if x->>'kind'='recurrence' then v:=private.s4a_slot(sid,x->'key')->'conditions';
   else v:=private.central_payable_projection(sid,(x->>'id')::uuid,(private.s4a_context(sid)->>'financial_day')::date)->'obligation'->'terms';end if;
   if v->>'direction'<>'expense' or v->'payment'->>'medium' is distinct from b->>'medium'
    or (v->'payment'->>'card_id' is not null and v->'payment'->'card_id' is distinct from b->'card_id')
   then raise exception 'M3_OBLIGATION_CONDITIONS_MISMATCH' using errcode='55000';end if;
   perform private.central_reminder_source(sid,x);b:=jsonb_set(b,'{target}',x);
  end if;
 else raise exception 'M3_INVALID_KIND' using errcode='22023';
 end case;
 return private.m3_canonical(b);
end $$;

-- Independent SQL allocation: iterative exact capped rational quotas, no float.
create function private.m3_distribution(goals jsonb,budget numeric) returns jsonb language plpgsql stable set search_path='' as $$
declare work jsonb:='[]'::jsonb;g jsonb;x jsonb;active jsonb;leftover numeric:=budget;cap numeric;minimum numeric;remaining numeric;sum_weights numeric;before_value numeric;delta numeric;did_cap boolean;result jsonb:='[]'::jsonb;idx integer;
begin
 perform private.m3_check_amount(budget);if budget<0 then raise exception 'M3_INVALID_MONEY' using errcode='22023';end if;
 for g in select value from jsonb_array_elements(goals) order by value->>'id' loop
  remaining:=greatest((g->>'target_minor')::numeric-(g->>'reserved_minor')::numeric,0);
  cap:=case when (g->>'paused')::boolean then 0 else least(coalesce((g->>'maximum_minor')::numeric,remaining),remaining) end;
  minimum:=case when (g->>'paused')::boolean or remaining=0 then 0 else (g->>'minimum_minor')::numeric end;
  if minimum>cap then raise exception 'M3_MINIMUM_INFEASIBLE' using errcode='55000';end if;
  work:=work||jsonb_build_array(jsonb_build_object('id',g->'id','weight',g->'weight','cap',cap::text,'value',minimum::text));leftover:=leftover-minimum;
 end loop;
 if leftover<0 then raise exception 'M3_MINIMUM_INFEASIBLE' using errcode='55000';end if;
 while leftover>0 loop
  select coalesce(jsonb_agg(value),'[]'),sum((value->>'weight')::numeric) into active,sum_weights from jsonb_array_elements(work) where (value->>'value')::numeric<(value->>'cap')::numeric;
  if jsonb_array_length(active)=0 then exit;end if;did_cap:=false;before_value:=leftover;
  for i in 0..jsonb_array_length(work)-1 loop
   x:=work->i;remaining:=(x->>'cap')::numeric-(x->>'value')::numeric;
   if remaining>0 and before_value*(x->>'weight')::numeric>=remaining*sum_weights then
    leftover:=leftover-remaining;work:=jsonb_set(work,array[i::text,'value'],x->'cap');did_cap:=true;
   end if;
  end loop;if did_cap then continue;end if;
  before_value:=leftover;
  for i in 0..jsonb_array_length(work)-1 loop
   x:=work->i;if (x->>'value')::numeric>=(x->>'cap')::numeric then continue;end if;
   delta:=trunc(before_value*(x->>'weight')::numeric/sum_weights);leftover:=leftover-delta;
   work:=jsonb_set(work,array[i::text,'value'],to_jsonb(((x->>'value')::numeric+delta)::text));
  end loop;
  for x in select jsonb_build_object('index',ordinality-1,'entry',value) from jsonb_array_elements(work) with ordinality
   where (value->>'value')::numeric<(value->>'cap')::numeric
   order by mod(before_value*(value->>'weight')::numeric,sum_weights) desc,value->>'id' loop
   if leftover=0 then exit;end if;idx:=(x->>'index')::integer;work:=jsonb_set(work,array[idx::text,'value'],to_jsonb(((work->idx->>'value')::numeric+1)::text));leftover:=leftover-1;
  end loop;
 end loop;
 select coalesce(jsonb_agg(jsonb_build_object('goal_id',value->'id','amount_minor',value->'value') order by value->>'id'),'[]') into result from jsonb_array_elements(work);
 return jsonb_build_object('allocations',result,'residual_minor',leftover::text);
end $$;
create function private.m3_goals(sid uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(g.body||jsonb_build_object('id',g.id,'reserved_minor',coalesce((select sum((r.body->>'amount_minor')::numeric)::text from public.planning_resources r where r.space_id=sid and r.kind='reserve' and r.goal_id=g.id),'0')) order by g.id),'[]')
 from public.planning_resources g where g.space_id=sid and g.kind='goal';
$$;
create function private.m3_review(sid uuid,action text,rid uuid,kind text,b jsonb,expected jsonb,reason text) returns jsonb language plpgsql stable security definer set search_path='' as $$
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

do $$ declare r record;begin
 for r in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and left(p.proname,3)='m3_' loop
  execute format('revoke all on function %s from public,anon,authenticated,service_role',r.signature);end loop;
end $$;
