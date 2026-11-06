-- AM3-04/P2: an active exclusive reference must name its authorized destination.
create or replace function private.m3_body(sid uuid,k text,b jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare x jsonb;n numeric;v jsonb;o jsonb;ids jsonb;
begin
 -- Nullable optional links do not make mandatory active destinations optional.
 -- Inactive historical references remain releasable through the existing command.
 if k='reserve' or (k='proof' and b->'active'='true'::jsonb) then perform private.s4a_uuid(b->'goal_id');end if;
 if k in('cost','tag') and b->'active'='true'::jsonb then perform private.s4a_uuid(b->'project_id');end if;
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
revoke all on function private.m3_body(uuid,text,jsonb) from public,anon,authenticated,service_role;
