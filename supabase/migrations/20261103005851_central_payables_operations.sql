-- Operational boundary for independent payables. Financial adapters are read-only.
create table public.central_space_heads (
 space_id uuid primary key references public.personal_space_bootstraps(space_id),revision bigint not null check(revision>0),
 last_operation_id uuid not null,foreign key(space_id,last_operation_id) references private.central_operation_manifests(space_id,request_id)
);
alter table public.central_space_heads enable row level security;
revoke all on public.central_space_heads from public,anon,authenticated,service_role;
grant select on public.central_space_heads to authenticated;
create policy owner_read on public.central_space_heads for select to authenticated using(exists(select 1 from public.financial_spaces s where s.id=central_space_heads.space_id and s.owner_user_id=(select auth.uid())));
create trigger central_write_plan before insert or update or delete on public.central_space_heads for each row execute function private.central_row_guard();
alter table public.payable_obligations add column expected_account_id uuid generated always as ((terms->'payment'->>'account_id')::uuid) stored;
alter table public.payable_obligations add column expected_card_id uuid generated always as ((terms->'payment'->>'card_id')::uuid) stored;
alter table public.payable_obligations add column category_id uuid generated always as ((terms->>'category_id')::uuid) stored;
alter table public.payable_obligations add foreign key(space_id,expected_account_id) references public.accounts(space_id,id);
alter table public.payable_obligations add foreign key(space_id,expected_card_id) references public.credit_cards(space_id,id);
alter table public.payable_obligations add foreign key(space_id,category_id) references public.categories(space_id,id);
create index payable_account_idx on public.payable_obligations(space_id,expected_account_id);
create index payable_card_idx on public.payable_obligations(space_id,expected_card_id);
create index payable_category_idx on public.payable_obligations(space_id,category_id);
create index central_events_identity_idx on public.central_events(space_id,target_table,target_key,created_at,id);

create or replace function private.central_key(t text,r jsonb) returns jsonb language plpgsql stable set search_path='' as $$
declare k jsonb;
begin
 if t='central_space_heads' then k:=jsonb_build_object('space_id',r->'space_id');
 elsif t=any(array['payable_obligations','payable_allocations','central_events']) then k:=jsonb_build_object('space_id',r->'space_id','id',r->'id');
 elsif t='central_operation_receipts' then k:=jsonb_build_object('space_id',r->'space_id','request_id',r->'request_id');
 elsif t='central_reminder_preferences' then k:=jsonb_build_object('space_id',r->'space_id','source_kind',r->'source_kind');
 elsif t='central_reminder_states' then k:=jsonb_build_object('space_id',r->'space_id','source_kind',r->'source_kind','target_key',r->'target_key');
 elsif t='payable_allocation_releases' then k:=jsonb_build_object('space_id',r->'space_id','allocation_id',r->'allocation_id');
 elsif t='payable_refund_proofs' then k:=jsonb_build_object('space_id',r->'space_id','closure_event_id',r->'closure_event_id','allocation_id',r->'allocation_id','refund_transaction_id',r->'refund_transaction_id');
 else raise exception 'CENTRAL_INTEGRITY_ERROR' using errcode='23514';end if;
 if exists(select 1 from jsonb_each(k) where value='null'::jsonb) then raise exception 'CENTRAL_INTEGRITY_ERROR' using errcode='23514';end if;return k;
end $$;

create function private.central_reminder_source(sid uuid,target jsonb,p_day date default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare ctx jsonb:=private.s4a_context(sid);day date:=coalesce(p_day,(ctx->>'financial_day')::date);projection jsonb;slot jsonb;att jsonb;terms jsonb;config jsonb;due_on date;intent text;
 material jsonb;terminal boolean;review boolean;cards jsonb;invoice jsonb;
begin
 target:=private.central_target(target);
 if target->>'kind'='payable' then
  projection:=private.central_payable_projection(sid,(target->>'id')::uuid,day);att:=projection->'attendance';terms:=projection->'obligation'->'terms';config:=projection->'configuration';
  due_on:=(projection->'obligation'->>'due_on')::date;intent:=projection->'obligation'->>'intent';
  material:=jsonb_build_object('due_minor',projection->'obligation'->'due_minor');
 elsif target->>'kind'='recurrence' then
  slot:=private.s4a_slot(sid,target->'key');att:=private.s4a_attendance(sid,slot,day);terms:=slot->'conditions';config:=private.s4a_configuration(sid,terms);
  due_on:=(slot->>'adjusted_on')::date;intent:=slot->>'intent';material:=jsonb_build_object('due_minor',slot->'due'->'amount_minor');
 else
  cards:=public.get_personal_cards(p_as_of=>day,p_card_id=>(target->>'card_id')::uuid);
  select item into invoice from jsonb_array_elements(cards->'cards') card cross join lateral jsonb_array_elements(card->'agenda'->'invoices') item where card->>'id'=target->>'card_id' and item->>'id'=target->>'id';
  if invoice is null then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
  due_on:=(invoice->>'due_on')::date;terminal:=(invoice->>'remaining_minor')::numeric=0;review:=false;
  material:=jsonb_build_object('due_on',due_on,'remaining_minor',invoice->'remaining_minor','raw_minor',invoice->'raw_minor','terminal',terminal,'needs_review',review);
 end if;
 if target->>'kind'<>'invoice' then
  terminal:=intent in('waived','cancelled') or att->>'state' in('attended','closed_by_refund');
  review:=(att->>'needs_review')::boolean or (config->>'pending')::boolean;
  material:=material||jsonb_build_object('due_on',due_on,'forecast',terms->'forecast','intent',intent,'state',att->'state',
   'gross_effective_minor',att->'gross_effective_minor','net_card_consumption_minor',att->'net_card_consumption_minor',
   'excess_minor',att->'excess_minor','needs_review',review,'reasons',att->'reasons','closure_valid',att->'closure_valid','configuration_pending',config->'pending');
 end if;
 return jsonb_build_object('target',target,'due_on',due_on,'terminal',terminal,'needs_review',review,'material',material,'situation_token',md5(material::text));
end $$;

create function private.central_reminder_view(sid uuid,target jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare source jsonb:=private.central_reminder_source(sid,target);v_target jsonb:=source->'target';ctx jsonb:=private.s4a_context(sid);day date:=(ctx->>'financial_day')::date;
 p jsonb;s jsonb;reason text;matching boolean;seen boolean;snoozed boolean;eligible boolean;
begin
 select private.s4a_wire(to_jsonb(t)) into p from public.central_reminder_preferences t where space_id=sid and source_kind=v_target->>'kind';
 p:=coalesce(p,jsonb_build_object('source_kind',v_target->'kind','enabled',true,'lead_days',3,'overdue',true,'revision','0'));
 select private.s4a_wire(to_jsonb(t)) into s from public.central_reminder_states t where space_id=sid and source_kind=v_target->>'kind' and target_key=v_target::text;
 reason:=case when (source->>'needs_review')::boolean then 'review' when (source->>'terminal')::boolean then null
  when (source->>'due_on')::date<day then case when (p->>'overdue')::boolean then 'overdue' end
  when (source->>'due_on')::date-day<=(p->>'lead_days')::integer then 'upcoming' end;
 matching:=coalesce(s->>'situation_token'=source->>'situation_token',false);seen:=matching and (s->>'seen')::boolean;
 snoozed:=coalesce(matching and (s->>'snoozed_until')::date>day,false);eligible:=(p->>'enabled')::boolean and reason is not null;
 return jsonb_build_object('version','1','space_id',sid,'context',ctx,'source',source,'preference',p,'decision',s,
  'evaluation',jsonb_build_object('eligible',eligible,'visible',eligible and not coalesce(seen,false) and not snoozed,'reason',reason,'seen',coalesce(seen,false),'snoozed',snoozed,'stale_decision',s is not null and not matching));
end $$;

create function private.central_plan(plan jsonb,t text,b jsonb,a jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare normalized jsonb;k jsonb;
begin
 k:=private.central_key(t,coalesce(a,b));
 if exists(select 1 from jsonb_array_elements(plan) v where v->>'table'=t and v->'key'=k) then raise exception 'CENTRAL_DUPLICATE_WRITE' using errcode='23514';end if;
 if a is not null then
  if t='payable_obligations' then a:=a||jsonb_build_object('expected_account_id',a->'terms'->'payment'->'account_id','expected_card_id',a->'terms'->'payment'->'card_id','category_id',a->'terms'->'category_id');
  elsif t='payable_allocations' then a:=a||jsonb_build_object('bank_line_id',case when a->>'kind'='bank' then a->'canonical_id' end,'card_transaction_id',case when a->>'kind'='card_purchase' then a->'canonical_id' end);end if;
  execute format('select to_jsonb(jsonb_populate_record(null::public.%I,$1))',t) into normalized using a;
 end if;
 return plan||jsonb_build_array(jsonb_build_object('table',t,'key',k,'before',b,'after',normalized));
end $$;
create function private.central_apply(plan jsonb) returns void language plpgsql volatile security definer set search_path='' as $$
declare item jsonb;t text;columns_list text;select_list text;predicate text;assignments text;
begin
 for item in select value from jsonb_array_elements(plan) loop
  t:=item->>'table';perform private.central_key(t,item->'key');
  if item->'after'='null'::jsonb then raise exception 'CENTRAL_HISTORY_IMMUTABLE' using errcode='23514';end if;
  select string_agg(format('%I',attname),',' order by attnum),string_agg(format('source.%I',attname),',' order by attnum)
   into columns_list,select_list from pg_attribute where attrelid=format('public.%I',t)::regclass and attnum>0 and not attisdropped and attgenerated='';
  if item->'before'='null'::jsonb then
   execute format('insert into public.%I(%s) select %s from jsonb_populate_record(null::public.%I,$1) source',t,columns_list,select_list,t) using item->'after';
  else
   select string_agg(format('target.%I=source.%I',key,key),' and ') into predicate from jsonb_object_keys(item->'key') key;
   select string_agg(format('%I=source.%I',attname,attname),',') into assignments from pg_attribute where attrelid=format('public.%I',t)::regclass and attnum>0 and not attisdropped and attgenerated='' and not (item->'key')?attname;
   execute format('update public.%I target set %s from jsonb_populate_record(null::public.%I,$1) source where %s',t,assignments,t,predicate) using item->'after';
  end if;
 end loop;
end $$;

create function private.central_build(sid uuid,request uuid,c text,a jsonb,e jsonb,review jsonb,d jsonb,proposal jsonb,ctx jsonb) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid();stamp timestamptz:=clock_timestamp();event_id uuid:=gen_random_uuid();oid uuid:=coalesce((a->>'obligation_id')::uuid,case when c='create' then gen_random_uuid() end);
 plan jsonb:='[]'::jsonb;t text:=d->>'target_table';k jsonb:=d->'target_key';b jsonb;image jsonb;primary_image jsonb;x jsonb;allocation jsonb;source jsonb;aid uuid;
 additions jsonb:='[]'::jsonb;releases jsonb:=proposal->'releases';receipt jsonb;ack jsonb;all_ids jsonb;payload jsonb;
begin
 b:=private.central_image('central_space_heads',jsonb_build_object('space_id',sid));
 plan:=private.central_plan(plan,'central_space_heads',b,jsonb_build_object('space_id',sid,'revision',(d->>'space_revision')::bigint+1,'last_operation_id',request));
 if c='create' then k:=jsonb_build_object('space_id',sid,'id',oid);end if;
 b:=private.central_image(t,k);
 image:=coalesce(b,jsonb_build_object('space_id',sid))||(proposal->'fields')||jsonb_build_object('revision',(d->>'entity_revision')::bigint+1,'last_operation_id',request);
 if t='payable_obligations' then
  image:=image||jsonb_build_object('id',oid,'last_event_id',event_id);
  if c='create' then image:=image||jsonb_build_object('created_by',actor,'created_at',stamp);end if;
  if c='close_refund' then image:=image||jsonb_build_object('closure_event_id',event_id);end if;
 end if;
 plan:=private.central_plan(plan,t,b,image);primary_image:=plan->(jsonb_array_length(plan)-1)->'after';
 plan:=private.central_plan(plan,'central_events',null,jsonb_build_object('space_id',sid,'id',event_id,'operation_id',request,'target_table',t,'target_key',k,'command',c,
  'reason',a->'data'->'reason','before_image',b,'after_image',primary_image,'created_by',actor,'created_at',stamp));
 -- Release before addition, so a legitimate reassociation can claim the origin atomically.
 for x in select value from jsonb_array_elements(releases) loop
  plan:=private.central_plan(plan,'payable_allocation_releases',null,jsonb_build_object('space_id',sid,'allocation_id',x,'obligation_id',oid,'operation_id',request,'event_id',event_id,'reason',a->'data'->'reason','created_by',actor,'created_at',stamp));
 end loop;
 for x in select value from jsonb_array_elements(proposal->'additions') loop
  select value into source from jsonb_array_elements(d->'sources') where value->'ref'=x->'origin';aid:=gen_random_uuid();additions:=additions||jsonb_build_array(to_jsonb(aid));
  plan:=private.central_plan(plan,'payable_allocations',null,jsonb_build_object('space_id',sid,'id',aid,'obligation_id',oid,'kind',source->'kind','canonical_id',source->'canonical_id',
   'origin_ref',x->'origin','amount_minor',x->'amount_minor','operation_id',request,'event_id',event_id,'created_by',actor,'created_at',stamp));
 end loop;
 if c='close_refund' then
  for x in select value from jsonb_array_elements(a->'data'->'proofs') loop
   for allocation in select value from jsonb_array_elements(x->'refund_transaction_ids') loop
    plan:=private.central_plan(plan,'payable_refund_proofs',null,jsonb_build_object('space_id',sid,'obligation_id',oid,'closure_event_id',event_id,'allocation_id',x->'allocation_id','refund_transaction_id',allocation));
   end loop;
  end loop;
 end if;
 if c='allocate' and a->'data'->>'accept_excess'='true' then
  select coalesce(jsonb_agg(value order by value::text),'[]') into all_ids from (
   select value from jsonb_array_elements(coalesce(d->'attendance'->'allocation_ids','[]')) where not releases @> jsonb_build_array(value)
   union all select value from jsonb_array_elements(additions)) q;
  ack:=jsonb_build_object('due_minor',proposal->'due_after_minor','effective_minor',proposal->'effective_after_minor','allocation_ids',all_ids);
 end if;
 receipt:=jsonb_build_object('version','1','space_id',sid,'request_id',request,'command',c,'actor_id',actor,'created_at',stamp,'replayed',false,
  'space_revision',((d->>'space_revision')::bigint+1)::text,'entity_revision',((d->>'entity_revision')::bigint+1)::text,'event_id',event_id,
  'target_table',t,'target_key',k,'obligation_id',oid,'allocation_ids',additions,'release_ids',releases,'proposal',proposal,'context',ctx,'excess_acknowledgement',ack);
 payload:=jsonb_build_object('version','1','command',c,'arguments',a,'expected',e,'review',review);
 plan:=private.central_plan(plan,'central_operation_receipts',null,jsonb_build_object('space_id',sid,'request_id',request,'command',c,'request_payload',payload,'result',receipt,'created_by',actor,'created_at',stamp));
 insert into private.central_operation_manifests(space_id,request_id,actor_id,command,target_table,target_key,event_id,plan,receipt) values(sid,request,actor,c,t,k,event_id,plan,receipt);
 perform private.central_apply(plan);return receipt;
end $$;
-- Replace the first row guard to admit the sole revision head; all other history stays immutable.
create or replace function private.central_row_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare m private.central_operation_manifests;b jsonb:=case when TG_OP='INSERT' then null else to_jsonb(old) end;
 a jsonb:=case when TG_OP='DELETE' then null else to_jsonb(new) end;k jsonb;item jsonb;
begin
 if TG_OP='DELETE' or (TG_OP='UPDATE' and TG_TABLE_NAME not in('payable_obligations','central_reminder_preferences','central_reminder_states','central_space_heads')) then raise exception 'CENTRAL_HISTORY_IMMUTABLE' using errcode='23514';end if;
 -- Stored generated columns are populated after BEFORE triggers. Compare their
 -- deterministic image now; the deferred guard compares the actual stored row.
 if TG_TABLE_NAME='payable_obligations' then a:=a||jsonb_build_object('expected_account_id',a->'terms'->'payment'->'account_id','expected_card_id',a->'terms'->'payment'->'card_id','category_id',a->'terms'->'category_id');
 elsif TG_TABLE_NAME='payable_allocations' then a:=a||jsonb_build_object('bank_line_id',case when a->>'kind'='bank' then a->'canonical_id' end,'card_transaction_id',case when a->>'kind'='card_purchase' then a->'canonical_id' end);end if;
 k:=private.central_key(TG_TABLE_NAME,coalesce(a,b));
 select * into m from private.central_operation_manifests where transaction_id=pg_current_xact_id() for update;
 if not found or m.space_id::text<>k->>'space_id' or m.actor_id is distinct from auth.uid()
  or not exists(select 1 from public.financial_spaces where id=m.space_id and owner_user_id=m.actor_id) then raise exception 'CENTRAL_MANIFEST_REQUIRED' using errcode='23514';end if;
 select value into item from jsonb_array_elements(m.plan) where value->>'table'=TG_TABLE_NAME and value->'key'=k;
 if item is null or item->'before' is distinct from coalesce(b,'null'::jsonb) or item->'after' is distinct from coalesce(a,'null'::jsonb)
  or exists(select 1 from jsonb_array_elements(m.observed) x where x->>'table'=TG_TABLE_NAME and x->'key'=k) then raise exception 'CENTRAL_WRITE_PLAN_MISMATCH' using errcode='23514';end if;
 update private.central_operation_manifests set observed=observed||jsonb_build_array(item) where space_id=m.space_id and request_id=m.request_id;
 return new;
end $$;
create function private.central_boolean(p jsonb) returns boolean language plpgsql immutable set search_path='' as $$
begin if jsonb_typeof(p) is distinct from 'boolean' then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;return (p#>>'{}')::boolean;end $$;
create function private.central_target(p jsonb) returns jsonb language plpgsql stable set search_path='' as $$
begin
 if p->>'kind'='payable' then perform private.s4a_object(p,array['kind','id']);return jsonb_build_object('kind','payable','id',private.s4a_uuid(p->'id'));
 elsif p->>'kind'='invoice' then perform private.s4a_object(p,array['kind','card_id','id']);return jsonb_build_object('kind','invoice','card_id',private.s4a_uuid(p->'card_id'),'id',private.s4a_uuid(p->'id'));
 elsif p->>'kind'='recurrence' then perform private.s4a_object(p,array['kind','key']);return jsonb_build_object('kind','recurrence','key',private.s4a_key(p->'key'));
 end if;raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';
end $$;
create function private.central_arguments(c text,p_id jsonb,p jsonb) returns jsonb language plpgsql stable set search_path='' as $$
declare keys text[];k text;v jsonb;data jsonb:='{}'::jsonb;items jsonb;item jsonb;ids jsonb;seen text[];token text;oid uuid;
begin
 p_id:=coalesce(p_id,'null'::jsonb);
 keys:=case c when 'create' then array['terms','due_on','due','reason'] when 'revise' then array['terms','reason']
 when 'reschedule' then array['due_on','reason'] when 'due' then array['mode','due_minor','reason']
 when 'waive' then array['supplier_confirmed','reason'] when 'rebate' then array['supplier_confirmed','due_minor','reason']
 when 'reopen' then array['due','reason'] when 'restore' then array['due','reason'] when 'cancel' then array['reason']
 when 'allocate' then array['allocations','accept_excess','reason'] when 'release' then array['allocation_ids','reason']
 when 'rebind' then array['previous_allocation_id','replacement','reason'] when 'close_refund' then array['proofs','obligation_closed_confirmed','reason']
 when 'preferences' then array['source_kind','enabled','lead_days','overdue','reason']
 when 'reminder' then array['target','situation_token','action','until','reason'] else null end;
 if keys is null then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;perform private.s4a_object(p,keys);
 if c in('create','preferences','reminder') then if p_id is distinct from 'null'::jsonb then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
 else oid:=private.s4a_uuid(p_id);end if;
 foreach k in array keys loop v:=p->k;
  if k='reason' then v:=to_jsonb(private.s4a_text(v,300));
  elsif k='terms' then perform private.s4a_object(v,array['name','payment','category_id','forecast']);v:=private.s4a_terms(v,true)||jsonb_build_object('direction','expense');
  elsif k='due_on' or (k='until' and v<>'null'::jsonb) then v:=to_jsonb(private.s4a_date(v));
  elsif k='due' then v:=private.s4a_forecast(v,true);
  elsif k='due_minor' then v:=to_jsonb(private.s4a_money(v)::text);
  elsif k in('supplier_confirmed','accept_excess','obligation_closed_confirmed','enabled','overdue') then v:=to_jsonb(private.central_boolean(v));
  elsif k='lead_days' then v:=to_jsonb(private.s4a_natural(v,365)::text);
  elsif k='previous_allocation_id' then v:=to_jsonb(private.s4a_uuid(v));
  elsif k='replacement' then v:=private.s4a_allocation(v);
  elsif k='target' then v:=private.central_target(v);
  elsif k='situation_token' then v:=to_jsonb(private.s4a_text(v,100));
  elsif k='source_kind' then if jsonb_typeof(v) is distinct from 'string' or v#>>'{}' not in('payable','recurrence','invoice') then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
  elsif k='mode' then if jsonb_typeof(v) is distinct from 'string' or v#>>'{}' not in('confirm','revise') then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
  elsif k='action' then if jsonb_typeof(v) is distinct from 'string' or v#>>'{}' not in('seen','snooze') then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
  elsif k in('allocations','allocation_ids','proofs') then
   if jsonb_typeof(v) is distinct from 'array' or jsonb_array_length(v) not between 1 and 30 then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;items:='[]';seen:='{}';
   for item in select value from jsonb_array_elements(v) loop
    if k='allocations' then item:=private.s4a_allocation(item);token:=(item->'origin')::text;
    elsif k='allocation_ids' then item:=to_jsonb(private.s4a_uuid(item));token:=item#>>'{}';
    else
     perform private.s4a_object(item,array['allocation_id','refund_transaction_ids']);token:=private.s4a_uuid(item->'allocation_id')::text;
     if jsonb_typeof(item->'refund_transaction_ids') is distinct from 'array' or jsonb_array_length(item->'refund_transaction_ids') not between 1 and 30 then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
     select jsonb_agg(to_jsonb(private.s4a_uuid(value)) order by private.s4a_uuid(value)) into ids from jsonb_array_elements(item->'refund_transaction_ids');
     if (select count(distinct value) from jsonb_array_elements(ids))<>jsonb_array_length(ids) then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
     item:=jsonb_build_object('allocation_id',token,'refund_transaction_ids',ids);
    end if;
    if token=any(seen) then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;seen:=array_append(seen,token);items:=items||jsonb_build_array(item);
   end loop;
   select jsonb_agg(value order by value::text) into v from jsonb_array_elements(items);
  end if;data:=data||jsonb_build_object(k,v);
 end loop;return jsonb_build_object('obligation_id',oid,'data',data);
end $$;
create function private.central_expected(p jsonb) returns jsonb language plpgsql stable set search_path='' as $$
begin perform private.s4a_object(p,array['space_revision','entity_revision']);return jsonb_build_object('space_revision',private.s4a_natural(p->'space_revision')::text,'entity_revision',private.s4a_natural(p->'entity_revision')::text);end $$;
create function private.central_current_evidence(sid uuid,oid uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('allocation_id',a.id,'amount_minor',a.amount_minor::text,'origin_ref',a.origin_ref,
  'source',private.s4a_origin_projection(sid,a.origin_ref)) order by a.id),'[]')
 from public.payable_allocations a where a.space_id=sid and a.obligation_id=oid
 and not exists(select 1 from public.payable_allocation_releases r where r.space_id=sid and r.allocation_id=a.id);
$$;
create function private.central_attendance(sid uuid,o public.payable_obligations,cutoff date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare evidence jsonb:=private.central_current_evidence(sid,o.id);x jsonb;f jsonb;valid boolean;gross numeric:=0;net numeric:=case when o.terms->'payment'->>'medium'='card' then 0 end;
 cap numeric;refunded numeric;amount numeric;refund_ids jsonb;proof_ids jsonb;proof_ok boolean:=true;closed boolean:=false;
 reasons text[]:=array[]::text[];enriched jsonb:='[]'::jsonb;ids jsonb:='[]'::jsonb;ack jsonb;ack_ok boolean:=false;state text;estimate numeric:=(o.terms->'forecast'->>'amount_minor')::numeric;
begin
 for x in select value from jsonb_array_elements(evidence) loop
  f:=x->'source';cap:=(f->>'amount_minor')::numeric;amount:=(x->>'amount_minor')::numeric;
  valid:=(f->>'effective')::boolean and amount<=cap and f->>'direction'='expense'
   and ((f->>'kind'='bank')=(o.terms->'payment'->>'medium'='bank'))
   and (o.terms->'payment'->>'account_id' is null or o.terms->'payment'->>'account_id'=f->>'account_id')
   and (o.terms->'payment'->>'card_id' is null or o.terms->'payment'->>'card_id'=f->>'card_id');
  if not valid then reasons:=array_append(reasons,'EVIDENCE_INVALID');proof_ok:=false;end if;
  if (f->>'effective_on')::date>cutoff then valid:=false;proof_ok:=false;end if;
  if valid then gross:=gross+amount;end if;ids:=ids||jsonb_build_array(x->'allocation_id');
  if f->>'kind'='card_purchase' then
   select coalesce(sum((value->>'amount_minor')::numeric),0),coalesce(jsonb_agg(value->'id' order by value->>'id'),'[]') into refunded,refund_ids
    from jsonb_array_elements(f->'refunds') where (value->>'effective')::boolean and (value->>'effective_on')::date<=cutoff;
   if valid then
    if refunded>0 then reasons:=array_append(reasons,'REFUND_REVIEW');end if;
    if refunded>cap then net:=null;reasons:=array_append(reasons,'REFUND_INVALID');
    elsif refunded>0 and amount<>cap then net:=null;elsif net is not null then net:=net+amount-refunded;end if;
   end if;
   select coalesce(jsonb_agg(to_jsonb(p.refund_transaction_id) order by p.refund_transaction_id),'[]') into proof_ids from public.payable_refund_proofs p
    where p.space_id=sid and p.obligation_id=o.id and p.closure_event_id=o.closure_event_id and p.allocation_id=(x->>'allocation_id')::uuid;
   if refunded<>cap or proof_ids<>refund_ids or jsonb_array_length(proof_ids)=0 then proof_ok:=false;end if;
  else proof_ok:=false;end if;
  enriched:=enriched||jsonb_build_array(x||jsonb_build_object('valid_at_cutoff',valid));
 end loop;
 closed:=o.closure_event_id is not null and proof_ok and jsonb_array_length(evidence)>0
  and not exists(with proven as(select distinct allocation_id from public.payable_refund_proofs where space_id=sid and obligation_id=o.id and closure_event_id=o.closure_event_id),current_ids as(select (value->>'allocation_id')::uuid allocation_id from jsonb_array_elements(evidence))
   (select allocation_id from proven except select allocation_id from current_ids) union all (select allocation_id from current_ids except select allocation_id from proven))
  and exists(select 1 from public.central_events e join public.central_operation_receipts r on r.space_id=e.space_id and r.request_id=e.operation_id
   where e.space_id=sid and e.id=o.closure_event_id and e.command='close_refund' and e.target_key=jsonb_build_object('space_id',sid,'id',o.id)
   and r.request_payload->'arguments'->'data'->>'obligation_closed_confirmed'='true');
 if closed then net:=0;reasons:=array_remove(reasons,'REFUND_REVIEW');elsif o.closure_event_id is not null then reasons:=array_append(reasons,'CLOSURE_PROOF_INVALID');end if;
 select coalesce(jsonb_agg(value order by value::text),'[]') into ids from jsonb_array_elements(ids);
 if o.due_minor is not null and gross>o.due_minor then
  select r.result->'excess_acknowledgement' into ack from public.central_events e join public.central_operation_receipts r on r.space_id=e.space_id and r.request_id=e.operation_id
   where e.space_id=sid and e.target_table='payable_obligations' and e.target_key=jsonb_build_object('space_id',sid,'id',o.id)
    and r.result->'excess_acknowledgement'<>'null'::jsonb order by (e.after_image->>'revision')::bigint desc limit 1;
  ack_ok:=coalesce(ack->>'due_minor'=o.due_minor::text and ack->>'effective_minor'=gross::text and ack->'allocation_ids'=ids,false);
  if not ack_ok then reasons:=array_append(reasons,'EXCESS_REVIEW');end if;
 end if;
 if o.intent='waived' and gross>0 then reasons:=array_append(reasons,'WAIVER_WITH_EVIDENCE');end if;
 select coalesce(array_agg(distinct r order by r),array[]::text[]) into reasons from unnest(reasons) r;
 state:=case when cardinality(reasons)>0 then case when o.due_minor is not null and gross>o.due_minor then 'excess' else 'needs_review' end
  when closed then 'closed_by_refund' when o.intent='waived' then 'waived' when o.intent<>'active' then 'pending'
  when o.due_minor is not null and gross>=o.due_minor then 'attended' when gross>0 then 'partial' else 'pending' end;
 return jsonb_build_object('state',state,'gross_effective_minor',gross::text,'net_card_consumption_minor',net::text,
  'confirmed_remaining_minor',case when o.due_minor is null then null else greatest(o.due_minor-gross,0)::text end,
  'estimated_remaining_minor',case when o.due_minor is null and estimate is not null then greatest(estimate-gross,0)::text else null end,
  'excess_minor',case when o.due_minor is null then null else greatest(gross-o.due_minor,0)::text end,'needs_review',cardinality(reasons)>0,
  'reasons',to_jsonb(reasons),'closure_valid',closed,'evidence',enriched,'allocation_ids',ids,
  'evidence_meaning',case when o.terms->'payment'->>'medium'='card' then 'card_consumption_not_bank_settlement' else 'bank_movement' end);
end $$;
create function private.central_payable_projection(sid uuid,oid uuid,cutoff date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare o public.payable_obligations;
begin
 select * into o from public.payable_obligations where space_id=sid and id=oid;
 if not found then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
 return jsonb_build_object('version','1','space_id',sid,'obligation',private.s4a_wire(to_jsonb(o)),
  'attendance',private.central_attendance(sid,o,cutoff),'configuration',private.s4a_configuration(sid,o.terms));
end $$;

create function private.central_discover(sid uuid,c text,a jsonb,ctx jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare oid uuid:=(a->>'obligation_id')::uuid;p jsonb:=a->'data';o public.payable_obligations;refs jsonb:='[]'::jsonb;sources jsonb:='[]'::jsonb;resources jsonb:='[]'::jsonb;x jsonb;f jsonb;control jsonb;claim jsonb;
 row_image jsonb;target_key jsonb;table_name text;v_id uuid;terms jsonb;material jsonb;pref jsonb;
begin
 if oid is not null then
  select * into o from public.payable_obligations where space_id=sid and id=oid;
  if not found then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
  table_name:='payable_obligations';target_key:=jsonb_build_object('space_id',sid,'id',oid);row_image:=private.s4a_wire(to_jsonb(o));
  for x in select value from jsonb_array_elements(private.central_current_evidence(sid,oid)) loop refs:=refs||jsonb_build_array(x->'origin_ref');end loop;
 elsif c='preferences' then
  table_name:='central_reminder_preferences';target_key:=jsonb_build_object('space_id',sid,'source_kind',p->'source_kind');row_image:=private.s4a_wire(private.central_image(table_name,target_key));
 elsif c='reminder' then
  table_name:='central_reminder_states';target_key:=jsonb_build_object('space_id',sid,'source_kind',p->'target'->'kind','target_key',(p->'target')::text);
  row_image:=private.s4a_wire(private.central_image(table_name,target_key));material:=private.central_reminder_source(sid,p->'target',(ctx->>'financial_day')::date);
  select private.s4a_wire(to_jsonb(r)) into pref from public.central_reminder_preferences r where r.space_id=sid and source_kind=p->'target'->>'kind';
 else table_name:='payable_obligations';end if;
 for x in select value from jsonb_array_elements(coalesce(p->'allocations','[]')) loop refs:=refs||jsonb_build_array(x->'origin');end loop;
 if p ? 'replacement' then refs:=refs||jsonb_build_array(p->'replacement'->'origin');end if;
 -- Authorize historical IDs before replay, without requiring mutable validity.
 for x in select value from jsonb_array_elements(coalesce(p->'allocation_ids','[]')) union all
  select value->'allocation_id' from jsonb_array_elements(coalesce(p->'proofs','[]')) union all
  select p->'previous_allocation_id' where p ? 'previous_allocation_id' loop
  if not exists(select 1 from public.payable_allocations where space_id=sid and obligation_id=oid and id=(x#>>'{}')::uuid) then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
 end loop;
 for x in select r.value from jsonb_array_elements(coalesce(p->'proofs','[]')) z cross join lateral jsonb_array_elements(z.value->'refund_transaction_ids') r loop
  if not exists(select 1 from public.card_transactions where space_id=sid and id=(x#>>'{}')::uuid) then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
 end loop;
 for x in select distinct value from jsonb_array_elements(refs) order by value loop
  f:=private.s4a_origin_projection(sid,x);
  select private.s4a_wire(to_jsonb(t)) into control from public.recurrence_origins t where t.space_id=sid and t.kind=f->>'kind' and coalesce(t.bank_line_id,t.card_transaction_id)=(f->>'canonical_id')::uuid;
  select to_jsonb(t) into claim from private.central_origin_claims t where t.space_id=sid and t.kind=f->>'kind' and t.canonical_id=(f->>'canonical_id')::uuid;
  sources:=sources||jsonb_build_array(f||jsonb_build_object('control',control,'claim',claim));
 end loop;
 for terms in select value from jsonb_array_elements(jsonb_build_array(p->'terms',o.terms)) where value is not null and value<>'null'::jsonb loop
  perform private.s4a_authorize_references(sid,terms);
  v_id:=(terms->'payment'->>'account_id')::uuid;
  if v_id is not null then select resources||jsonb_build_array(jsonb_build_object('account',private.s4a_wire(to_jsonb(t)))) into resources from public.accounts t where space_id=sid and id=v_id;end if;
  v_id:=(terms->'payment'->>'card_id')::uuid;if v_id is not null then resources:=resources||jsonb_build_array(jsonb_build_object('card',private.s4a_card_state(sid,v_id)));end if;
  v_id:=(terms->>'category_id')::uuid;if v_id is not null then select resources||jsonb_build_array(jsonb_build_object('category',to_jsonb(t))) into resources from public.categories t where space_id=sid and id=v_id;end if;
 end loop;
 return jsonb_build_object('space_revision',coalesce((select revision::text from public.central_space_heads where space_id=sid),'0'),
  'entity_revision',coalesce(row_image->>'revision','0'),'row',row_image,'target_table',table_name,'target_key',target_key,
  'sources',sources,'resources',resources,'attendance',case when oid is null then null else private.central_attendance(sid,o,(ctx->>'financial_day')::date) end,
  'reminder_source',material,'reminder_preference',pref);
end $$;
create function private.central_check_expected(e jsonb,d jsonb) returns void language plpgsql stable set search_path='' as $$
begin if e->>'space_revision' is distinct from d->>'space_revision' or e->>'entity_revision' is distinct from d->>'entity_revision' then raise exception 'CENTRAL_REVIEW_CONFLICT' using errcode='55000';end if;end $$;

create function private.central_decide(sid uuid,c text,a jsonb,d jsonb,ctx jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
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
 return jsonb_build_object('fields',after_fields,'additions',adds,'releases',releases,'effective_after_minor',newgross::text,'due_after_minor',due::text,'close_refund',c='close_refund');
end $$;

create function private.central_authorize(sid uuid,c text,a jsonb) returns void language plpgsql stable security definer set search_path='' as $$
declare oid uuid:=(a->>'obligation_id')::uuid;p jsonb:=a->'data';x jsonb;t jsonb;
begin
 if oid is not null and not exists(select 1 from public.payable_obligations where space_id=sid and id=oid) then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
 if p ? 'terms' then perform private.s4a_authorize_references(sid,p->'terms');end if;
 for x in select value->'origin' from jsonb_array_elements(coalesce(p->'allocations','[]')) union all select p->'replacement'->'origin' where p ? 'replacement' loop perform private.s4a_origin_projection(sid,x);end loop;
 for x in select value from jsonb_array_elements(coalesce(p->'allocation_ids','[]')) union all select value->'allocation_id' from jsonb_array_elements(coalesce(p->'proofs','[]')) union all select p->'previous_allocation_id' where p ? 'previous_allocation_id' loop
  if not exists(select 1 from public.payable_allocations where space_id=sid and obligation_id=oid and id=(x#>>'{}')::uuid) then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
 end loop;
 for x in select r.value from jsonb_array_elements(coalesce(p->'proofs','[]')) z cross join lateral jsonb_array_elements(z.value->'refund_transaction_ids') r loop
  if not exists(select 1 from public.card_transactions where space_id=sid and id=(x#>>'{}')::uuid) then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
 end loop;
 if c='reminder' then
  t:=p->'target';
  if t->>'kind'='payable' then
   if not exists(select 1 from public.payable_obligations where space_id=sid and id=(t->>'id')::uuid) then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
  elsif t->>'kind'='invoice' then
   if not exists(select 1 from public.card_invoices where space_id=sid and card_id=(t->>'card_id')::uuid and id=(t->>'id')::uuid) then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
  else
   if not exists(select 1 from public.recurrence_segments where space_id=sid and series_id=(t->'key'->>'series_id')::uuid and id=(t->'key'->>'segment_id')::uuid) then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
  end if;
 end if;
end $$;
create function private.central_context(sid uuid) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare ctx jsonb:=private.s4a_context(sid);
begin return ctx||jsonb_build_object('financial_day',(clock_timestamp() at time zone (ctx->>'timezone'))::date);end $$;
create function private.central_review(c text,a jsonb,e jsonb,ctx jsonb,d jsonb,proposal jsonb) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('version','1','command',c,'arguments',a,'expected',e,'context',ctx,'dependencies',d,'proposal',proposal);
$$;
create function private.central_execute(c text,p_request jsonb,p_id jsonb,p_data jsonb,p_expected jsonb,p_review jsonb) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();actor uuid:=auth.uid();request uuid:=private.s4a_uuid(p_request);
 a jsonb:=private.central_arguments(c,p_id,p_data);e jsonb:=private.central_expected(p_expected);d0 jsonb;d1 jsonb;ctx jsonb;proposal jsonb;payload jsonb;stored public.central_operation_receipts;r record;
begin
 perform private.s4a_object(p_review,array['version','command','arguments','expected','context','dependencies','proposal']);
 if p_review->>'version' is distinct from '1' or p_review->>'command' is distinct from c or p_review->'arguments' is distinct from a or p_review->'expected' is distinct from e then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
 perform private.central_authorize(sid,c,a);
 payload:=jsonb_build_object('version','1','command',c,'arguments',a,'expected',e,'review',p_review);
 perform pg_advisory_xact_lock(hashtextextended('financeiro:central:request:'||sid::text||':'||request::text,0));
 select * into stored from public.central_operation_receipts where space_id=sid and request_id=request;
 if found then if stored.request_payload is distinct from payload then raise exception 'CENTRAL_IDEMPOTENCY_CONFLICT' using errcode='23505';end if;return stored.result||jsonb_build_object('replayed',true);end if;
 if current_setting('transaction_isolation')<>'read committed' or exists(select 1 from private.central_operation_manifests where transaction_id=pg_current_xact_id()) or exists(select 1 from private.recurrence_operation_manifests where transaction_id=pg_current_xact_id()) then raise exception 'CENTRAL_TRANSACTION_UNSUPPORTED' using errcode='0A000';end if;
 perform 1 from public.financial_spaces where id=sid and owner_user_id=actor for share;
 if not found then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
 ctx:=private.central_context(sid);d0:=private.central_discover(sid,c,a,ctx);
 perform private.s4a_lock_financial(sid,d0);
 for r in select distinct value->'account'->>'id' id from jsonb_array_elements(d0->'resources') where value ? 'account' order by id loop
  perform 1 from public.accounts where space_id=sid and id=r.id::uuid for share;end loop;
 for r in select distinct value->'category'->>'id' id from jsonb_array_elements(d0->'resources') where value ? 'category' order by id loop
  perform 1 from public.categories where space_id=sid and id=r.id::uuid for share;end loop;
 -- Shared with M1, AFTER the financial locks. Claims additionally have a unique PK.
 perform pg_advisory_xact_lock(hashtextextended('financeiro:s4a:space:'||sid::text,0));
 ctx:=private.central_context(sid);d1:=private.central_discover(sid,c,a,ctx);
 if d1 is distinct from d0 or p_review->'context' is distinct from ctx or p_review->'dependencies' is distinct from d1 then raise exception 'CENTRAL_REVIEW_CONFLICT' using errcode='55000';end if;
 perform private.central_check_expected(e,d1);proposal:=private.central_decide(sid,c,a,d1,ctx);
 if private.central_review(c,a,e,ctx,d1,proposal) is distinct from p_review then raise exception 'CENTRAL_REVIEW_CONFLICT' using errcode='55000';end if;
 return private.central_build(sid,request,c,a,e,p_review,d1,proposal,ctx);
end $$;

create function public.preview_personal_central_command(p_action text,p_obligation_id jsonb,p_data jsonb,p_expected jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();a jsonb:=private.central_arguments(p_action,p_obligation_id,p_data);e jsonb:=private.central_expected(p_expected);ctx jsonb:=private.s4a_context(sid);d jsonb;
begin perform private.central_authorize(sid,p_action,a);d:=private.central_discover(sid,p_action,a,ctx);perform private.central_check_expected(e,d);
 return private.central_review(p_action,a,e,ctx,d,private.central_decide(sid,p_action,a,d,ctx));end $$;
create function public.mutate_personal_payable(p_request_id jsonb,p_action text,p_obligation_id jsonb,p_data jsonb,p_expected jsonb,p_review jsonb) returns jsonb language plpgsql volatile security definer set search_path='' as $$
begin if p_action in('preferences','reminder') then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;return private.central_execute(p_action,p_request_id,p_obligation_id,p_data,p_expected,p_review);end $$;
create function public.set_personal_reminder_preferences(p_request_id jsonb,p_data jsonb,p_expected jsonb,p_review jsonb) returns jsonb language sql volatile security definer set search_path='' as $$
 select private.central_execute('preferences',p_request_id,'null'::jsonb,p_data,p_expected,p_review);$$;
create function public.set_personal_reminder_state(p_request_id jsonb,p_data jsonb,p_expected jsonb,p_review jsonb) returns jsonb language sql volatile security definer set search_path='' as $$
 select private.central_execute('reminder',p_request_id,'null'::jsonb,p_data,p_expected,p_review);$$;
create function public.get_personal_central_context() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();
begin return jsonb_build_object('version','1','space_id',sid,'context',private.s4a_context(sid),'space_revision',coalesce((select revision::text from public.central_space_heads where space_id=sid),'0'),
 'preferences',(select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(p)) order by source_kind),'[]') from public.central_reminder_preferences p where space_id=sid));end $$;
create function public.get_personal_payable(p_obligation_id jsonb,p_cutoff jsonb default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();oid uuid:=private.s4a_uuid(p_obligation_id);ctx jsonb:=private.s4a_context(sid);cutoff date:=case when p_cutoff is null then (ctx->>'financial_day')::date else private.s4a_date(p_cutoff) end;result jsonb;
begin if cutoff>(ctx->>'financial_day')::date then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
 result:=private.central_payable_projection(sid,oid,cutoff);return result||jsonb_build_object('context',ctx||jsonb_build_object('cutoff',cutoff),'reminder',private.central_reminder_view(sid,jsonb_build_object('kind','payable','id',oid)));end $$;
create function public.get_personal_central_reminder(p_target jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();target jsonb:=private.central_target(p_target);
begin return private.central_reminder_view(sid,target);end $$;
create function public.get_personal_central_receipt(p_request_id jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();request uuid:=private.s4a_uuid(p_request_id);r jsonb;
begin select result into r from public.central_operation_receipts where space_id=sid and request_id=request;
 if not found then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;return r;end $$;

-- Localized M1 extension: respect new payable occupation already in previews.
-- The original decision body remains untouched, under a revoked private name.
alter function private.s4a_decide(uuid,text,jsonb,jsonb,jsonb) rename to central_m1_decide_base;
create function private.s4a_decide(p_space uuid,c text,a jsonb,d jsonb,ctx jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare x jsonb;source jsonb;
begin
 if c in('C10','C12') then
  for x in select value->'origin' from jsonb_array_elements(coalesce(a->'p_allocations','[]')) union all select a->'p_replacement'->'origin' where a ? 'p_replacement' loop
   select value into source from jsonb_array_elements(d->'sources') where value->'ref'=x;
   if exists(select 1 from private.central_origin_claims where space_id=p_space and kind=source->>'kind' and canonical_id=(source->>'canonical_id')::uuid and source_kind='payable') then raise exception 'S4_ORIGIN_OCCUPIED' using errcode='55000';end if;
  end loop;
 end if;return private.central_m1_decide_base(p_space,c,a,d,ctx);
end $$;

create or replace function private.central_commit_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare m private.central_operation_manifests;item jsonb;e public.central_events;r public.central_operation_receipts;primary_item jsonb;head_item jsonb;
 o public.payable_obligations;f jsonb;after_row jsonb;alloc_ids jsonb;release_ids jsonb;ctx jsonb;expected jsonb;
begin
 select * into strict m from private.central_operation_manifests where space_id=new.space_id and request_id=new.request_id;
 if m.transaction_id<>pg_current_xact_id() or m.actor_id is distinct from auth.uid() or exists(select 1 from private.recurrence_operation_manifests where transaction_id=pg_current_xact_id())
  or jsonb_array_length(m.plan)<>jsonb_array_length(m.observed)
  or exists((select value from jsonb_array_elements(m.plan) except select value from jsonb_array_elements(m.observed)) union all(select value from jsonb_array_elements(m.observed) except select value from jsonb_array_elements(m.plan)))
  or (select count(distinct jsonb_build_array(value->'table',value->'key')) from jsonb_array_elements(m.plan))<>jsonb_array_length(m.plan)
 then raise exception 'CENTRAL_COMMIT_INCOMPLETE' using errcode='23514';end if;
 ctx:=private.central_context(m.space_id);
 if m.receipt->'context' is distinct from ctx then raise exception 'CENTRAL_CONTEXT_CHANGED' using errcode='23514';end if;
 select * into strict e from public.central_events where space_id=m.space_id and id=m.event_id;
 select * into strict r from public.central_operation_receipts where space_id=m.space_id and request_id=m.request_id;
 select value into primary_item from jsonb_array_elements(m.plan) where value->>'table'=m.target_table and value->'key'=m.target_key;
 select value into head_item from jsonb_array_elements(m.plan) where value->>'table'='central_space_heads' and value->'key'=jsonb_build_object('space_id',m.space_id);
 expected:=r.request_payload->'expected';
 if primary_item is null or head_item is null or e.operation_id<>m.request_id or e.command<>m.command or e.target_table<>m.target_table or e.target_key<>m.target_key
  or e.before_image is distinct from nullif(primary_item->'before','null'::jsonb) or e.after_image is distinct from primary_item->'after'
  or e.created_by<>m.actor_id or r.created_by<>m.actor_id or r.command<>m.command or r.result is distinct from m.receipt
  or r.result->>'event_id' is distinct from m.event_id::text or r.result->>'request_id' is distinct from m.request_id::text or r.result->>'space_id' is distinct from m.space_id::text
  or (primary_item->'after'->>'revision')::bigint is distinct from coalesce((primary_item->'before'->>'revision')::bigint,0)+1
  or (head_item->'after'->>'revision')::bigint is distinct from coalesce((head_item->'before'->>'revision')::bigint,0)+1
  or r.result->>'entity_revision' is distinct from primary_item->'after'->>'revision' or r.result->>'space_revision' is distinct from head_item->'after'->>'revision'
  or expected->>'entity_revision' is distinct from coalesce(primary_item->'before'->>'revision','0') or expected->>'space_revision' is distinct from coalesce(head_item->'before'->>'revision','0')
 then raise exception 'CENTRAL_RECEIPT_EVENT_MISMATCH' using errcode='23514';end if;
 for item in select value from jsonb_array_elements(m.plan) loop
  if private.central_image(item->>'table',item->'key') is distinct from item->'after' then raise exception 'CENTRAL_FINAL_IMAGE_MISMATCH' using errcode='23514';end if;
  after_row:=item->'after';
  if after_row->>'space_id' is distinct from m.space_id::text then raise exception 'CENTRAL_CROSS_SPACE_WRITE' using errcode='23514';end if;
  if item->>'table' not in('central_events','central_operation_receipts') and after_row->>'last_operation_id' is not null and after_row->>'last_operation_id'<>m.request_id::text then raise exception 'CENTRAL_OPERATION_MISMATCH' using errcode='23514';end if;
  if item->>'table'='payable_obligations' then
   if item is distinct from primary_item or after_row->>'last_event_id'<>m.event_id::text then raise exception 'CENTRAL_PROJECTION_WITHOUT_EVENT' using errcode='23514';end if;
  elsif item->>'table' in('central_reminder_preferences','central_reminder_states') and item is distinct from primary_item then raise exception 'CENTRAL_PROJECTION_WITHOUT_EVENT' using errcode='23514';
  elsif item->>'table' in('payable_allocations','payable_allocation_releases','payable_refund_proofs') then
   if m.target_table<>'payable_obligations' or after_row->>'obligation_id' is distinct from m.target_key->>'id'
    or (after_row ? 'operation_id' and after_row->>'operation_id'<>m.request_id::text) or (after_row ? 'event_id' and after_row->>'event_id'<>m.event_id::text)
    or (after_row ? 'created_by' and after_row->>'created_by'<>m.actor_id::text) then raise exception 'CENTRAL_DEPENDENT_WRITE_MISMATCH' using errcode='23514';end if;
   if item->>'table'='payable_allocations' then
    if m.command not in('allocate','rebind') then raise exception 'CENTRAL_WRITE_KIND_MISMATCH' using errcode='23514';end if;
    f:=private.s4a_origin_projection(m.space_id,after_row->'origin_ref');
    if not (f->>'effective')::boolean or f->>'direction'<>'expense' or f->>'canonical_id' is distinct from after_row->>'canonical_id' or f->>'kind' is distinct from after_row->>'kind'
     or (after_row->>'amount_minor')::numeric>(f->>'amount_minor')::numeric or (f->>'effective_on')::date>(ctx->>'financial_day')::date
    then raise exception 'CENTRAL_EVIDENCE_INVALID_AT_COMMIT' using errcode='23514';end if;
   elsif item->>'table'='payable_allocation_releases' and m.command not in('allocate','release','rebind') then raise exception 'CENTRAL_WRITE_KIND_MISMATCH' using errcode='23514';
   elsif item->>'table'='payable_refund_proofs' and (m.command<>'close_refund' or after_row->>'closure_event_id'<>m.event_id::text) then raise exception 'CENTRAL_WRITE_KIND_MISMATCH' using errcode='23514';end if;
  end if;
 end loop;
 select coalesce(jsonb_agg(value->'after'->'id' order by value->'after'->>'id'),'[]') into alloc_ids from jsonb_array_elements(m.plan) where value->>'table'='payable_allocations';
 select coalesce(jsonb_agg(value->'after'->'allocation_id' order by value->'after'->>'allocation_id'),'[]') into release_ids from jsonb_array_elements(m.plan) where value->>'table'='payable_allocation_releases';
 -- Effect identities form a set. Builder order (by origin) is not UUID order;
 -- equal cardinality plus mutual containment also rejects duplicate/extra IDs.
 if not ((r.result->'allocation_ids') @> alloc_ids and alloc_ids @> (r.result->'allocation_ids'))
  or jsonb_array_length(r.result->'release_ids')<>jsonb_array_length(release_ids)
  or not ((r.result->'release_ids') @> release_ids and release_ids @> (r.result->'release_ids'))
 then raise exception 'CENTRAL_RECEIPT_EFFECTS_MISMATCH' using errcode='23514';end if;
 if m.target_table='payable_obligations' then
  select * into strict o from public.payable_obligations where space_id=m.space_id and id=(m.target_key->>'id')::uuid;
  if m.command='close_refund' and not (private.central_attendance(m.space_id,o,(ctx->>'financial_day')::date)->>'closure_valid')::boolean then raise exception 'CENTRAL_REFUND_PROOF_INVALID_AT_COMMIT' using errcode='23514';end if;
 end if;
 return null;
end $$;

-- No public EXECUTE default survives installation. Exact public wrappers only.
do $$ declare r record;begin
 for r in select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) args from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where (n.nspname='private' and (left(p.proname,8)='central_' or p.proname='s4a_decide'))
   or(n.nspname='public' and p.proname=any(array['preview_personal_central_command','mutate_personal_payable','set_personal_reminder_preferences','set_personal_reminder_state','get_personal_central_context','get_personal_payable','get_personal_central_reminder','get_personal_central_receipt'])) loop
  execute format('revoke all on function %I.%I(%s) from public,anon,authenticated,service_role',r.nspname,r.proname,r.args);
  if r.nspname='public' then execute format('grant execute on function %I.%I(%s) to authenticated',r.nspname,r.proname,r.args);end if;
 end loop;
end $$;
