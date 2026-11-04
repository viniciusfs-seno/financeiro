-- Strict transport primitives reused from M1; amounts remain textual exact cents.
create function private.m3_amount(v jsonb,positive boolean default false) returns numeric language plpgsql immutable set search_path='' as $$
declare n numeric;
begin
 if jsonb_typeof(v) is distinct from 'string' or (v#>>'{}') !~ '^(0|[1-9][0-9]{0,14})$' then raise exception 'M3_INVALID_MONEY' using errcode='22023';end if;
 n:=(v#>>'{}')::numeric;
 if n>900000000000000 or (positive and n=0) then raise exception 'M3_INVALID_MONEY' using errcode='22023';end if;return n;
end $$;
create function private.m3_check_amount(n numeric) returns numeric language plpgsql immutable set search_path='' as $$
begin if abs(n)>900000000000000 or trunc(n)<>n then raise exception 'M3_MONEY_OVERFLOW' using errcode='22003';end if;return n;end $$;
create function private.m3_fingerprint(sid uuid) returns text language sql stable security definer set search_path='' as $$
 select encode(sha256(convert_to(jsonb_build_object(
  'context',private.s4a_context(sid),
  'accounts',(select coalesce(jsonb_agg(to_jsonb(a) order by a.id),'[]') from public.accounts a where a.space_id=sid and a.kind='asset'),
  'entries',(select coalesce(jsonb_agg(to_jsonb(e) order by e.id),'[]') from public.journal_entries e where e.space_id=sid),
  'lines',(select coalesce(jsonb_agg(to_jsonb(l) order by l.id),'[]') from public.journal_lines l where l.space_id=sid),
  'recurrence',(select coalesce(revision::text,'0') from public.recurrence_space_heads where space_id=sid),
  'central',(select coalesce(revision::text,'0') from public.central_space_heads where space_id=sid),
  'cards',(select coalesce(jsonb_agg(to_jsonb(o) order by o.id),'[]') from public.card_operations o where o.space_id=sid)
 )::text,'UTF8')),'hex');
$$;
create function private.m3_flow(identity text,day date,amount numeric,direction text,quality text,source jsonb) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('identity',identity,'due_on',day,'amount_minor',case when amount is null then null else private.m3_check_amount(amount)::text end,'direction',direction,'quality',quality,'source',source);
$$;

create function private.m3_planned_flows(sid uuid,base date,horizon date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare flows jsonb:='[]'::jsonb;targets jsonb:='[]'::jsonb;missing jsonb:='[]'::jsonb;r public.planning_resources;b jsonb;origin jsonb;src jsonb;attendance jsonb;
 remaining numeric;entry numeric;count_parcels integer;part numeric;extra integer;day date;residual numeric;destination text;
begin
 for r in select * from public.planning_resources where space_id=sid and kind in('purchase','item') and body->'active'='true'::jsonb order by id loop
  b:=r.body;
  if r.project_id is not null and not exists(select 1 from public.planning_resources p where p.space_id=sid and p.id=r.project_id and p.kind='project' and p.body->'active'='true'::jsonb) then continue;end if;
  if b->'real_origin'<>'null'::jsonb then
   origin:=private.m3_origin(sid,b->'real_origin');
   if not(origin->>'effective')::boolean or (origin->>'gross_minor')::numeric<>(b->>'total_minor')::numeric then missing:=missing||'"REALIZATION_REQUIRES_REVIEW"'::jsonb;end if;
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

-- A stable function is evaluated under the caller statement snapshot. Executing
-- commands invoke it in separate C0/C1 statements after documented lock waits.
create function private.m3_universe(sid uuid,p_base date,p_horizon date,p_policy jsonb default null) returns jsonb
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
 select coalesce(jsonb_agg(value order by value->>'identity'),'[]') into flows from jsonb_array_elements(flows);
 select coalesce(jsonb_agg(to_jsonb(reason) order by reason),'[]') into missing from(select distinct value#>>'{}' reason from jsonb_array_elements(missing)) q;
 if jsonb_array_length(flows)>5000 or jsonb_array_length(resources)>1000 then raise exception 'M3_EVALUATION_BUDGET_EXCEEDED' using errcode='54000';end if;
 return jsonb_build_object('context',ctx,'base_on',p_base,'horizon_on',p_horizon,'policy',policy,'base_minor',base::text,'balances',balances,
  'flows',flows,'missing',missing,'reserves',reserves,'resources',resources,'financial_fingerprint',private.m3_fingerprint(sid));
end $$;

create function private.m3_curve(u jsonb,estimated boolean) returns jsonb language plpgsql stable set search_path='' as $$
declare cash numeric:=(u->>'base_minor')::numeric;reserved numeric:=0;margin numeric:=(u->'policy'->>'margin_minor')::numeric;
 base date:=(u->>'base_on')::date;day date;f jsonb;r jsonb;c jsonb;points jsonb:='[]'::jsonb;available numeric;minimum numeric;missing jsonb:=u->'missing';coverage jsonb:='{}'::jsonb;used numeric;
begin
 for r in select value->'body' from jsonb_array_elements(u->'reserves') loop
  reserved:=reserved+(r->>'amount_minor')::numeric;
  for c in select value from jsonb_array_elements(r->'coverage') loop
   select value into f from jsonb_array_elements(u->'flows') where value->>'identity'=c->>'identity';
   if f is null or f->>'direction'<>'out' or f->>'amount_minor' is null then missing:=missing||'"RESERVE_DESTINATION_CHANGED"'::jsonb;continue;end if;
   used:=coalesce((coverage->>(c->>'identity'))::numeric,0)+(c->>'amount_minor')::numeric;
   if used>(f->>'amount_minor')::numeric then missing:=missing||'"RESERVE_DESTINATION_CHANGED"'::jsonb;continue;end if;
   coverage:=jsonb_set(coverage,array[c->>'identity'],to_jsonb(used::text));
  end loop;
 end loop;
 available:=case when margin is not null then private.m3_check_amount(cash-margin-reserved) end;minimum:=available;
 points:=jsonb_build_array(jsonb_build_object('on',base,'phase','base','cash_minor',cash::text,'reserve_minor',reserved::text,'available_minor',available::text));
 for day in select distinct greatest((value->>'due_on')::date,base) from jsonb_array_elements(u->'flows') order by 1 loop
  for f in select value from jsonb_array_elements(u->'flows') where greatest((value->>'due_on')::date,base)=day and value->>'direction'='out' loop
   if f->>'amount_minor' is null then missing:=missing||'"UNKNOWN_AMOUNT"'::jsonb;else cash:=cash-(f->>'amount_minor')::numeric;reserved:=reserved-coalesce((coverage->>(f->>'identity'))::numeric,0);end if;
  end loop;
  cash:=private.m3_check_amount(cash);available:=case when margin is not null then private.m3_check_amount(cash-margin-reserved) end;minimum:=least(minimum,available);
  points:=points||jsonb_build_array(jsonb_build_object('on',day,'phase','out','cash_minor',cash::text,'reserve_minor',reserved::text,'available_minor',available::text));
  for f in select value from jsonb_array_elements(u->'flows') where greatest((value->>'due_on')::date,base)=day and value->>'direction'='in' loop
   if f->>'amount_minor' is null then missing:=missing||'"UNKNOWN_AMOUNT"'::jsonb;
   elsif estimated and (f->>'due_on')::date>=base then cash:=cash+(f->>'amount_minor')::numeric;end if;
  end loop;
  if estimated then
   cash:=private.m3_check_amount(cash);available:=case when margin is not null then private.m3_check_amount(cash-margin-reserved) end;minimum:=least(minimum,available);
   points:=points||jsonb_build_array(jsonb_build_object('on',day,'phase','in','cash_minor',cash::text,'reserve_minor',reserved::text,'available_minor',available::text));
  end if;
 end loop;
 select coalesce(jsonb_agg(to_jsonb(reason) order by reason),'[]') into missing from(select distinct value#>>'{}' reason from jsonb_array_elements(missing)) q;
 return jsonb_build_object('points',points,'complete',jsonb_array_length(missing)=0,'reasons',missing,'minimum_minor',minimum::text,
  'budget_minor',case when jsonb_array_length(missing)=0 and margin is not null then greatest(minimum,0)::text else null end);
end $$;
create function private.m3_projection(u jsonb) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('version','1','base_on',u->'base_on','horizon_on',u->'horizon_on','base_minor',u->'base_minor','balances',u->'balances',
  'policy',u->'policy','context',u->'context','financial_fingerprint',u->'financial_fingerprint',
  'conservative',private.m3_curve(u,false),'estimated',private.m3_curve(u,true),'flows',u->'flows','no_financial_writes',true);
$$;
do $$ declare r record;begin
 for r in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and left(p.proname,3)='m3_' loop
  execute format('revoke all on function %s from public,anon,authenticated,service_role',r.signature);end loop;
end $$;
