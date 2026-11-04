-- Public RPCs accept intent, never a client-authored SQL/write plan.
create function private.m3_commit_guard() returns trigger language plpgsql volatile security definer set search_path='' as $$
declare m private.planning_manifests;x jsonb;e public.planning_events;r public.planning_receipts;u jsonb;final_curve jsonb;today date;policy jsonb;horizon date;
begin
 select * into strict m from private.planning_manifests where space_id=new.space_id and request_id=new.request_id;
 if m.transaction_id<>pg_current_xact_id() or m.actor_id is distinct from auth.uid()
  or not exists(select 1 from public.financial_spaces where id=m.space_id and owner_user_id=m.actor_id)
  or jsonb_array_length(m.plan)<>jsonb_array_length(m.observed)
  or exists((select value from jsonb_array_elements(m.plan) except select value from jsonb_array_elements(m.observed)) union all
            (select value from jsonb_array_elements(m.observed) except select value from jsonb_array_elements(m.plan)))
  or (select count(distinct jsonb_build_array(value->'table',value->'key')) from jsonb_array_elements(m.plan))<>jsonb_array_length(m.plan)
 then raise exception 'M3_COMMIT_INCOMPLETE' using errcode='23514';end if;
 for x in select value from jsonb_array_elements(m.plan) loop
  if private.m3_image(x->>'table',x->'key') is distinct from x->'after' then raise exception 'M3_FINAL_IMAGE_MISMATCH' using errcode='23514';end if;
  if x->>'table'='planning_resources' then
   if private.m3_body(m.space_id,x->'after'->>'kind',x->'after'->'body') is distinct from x->'after'->'body' then raise exception 'M3_RESOURCE_CONTRACT_MISMATCH' using errcode='23514';end if;
   select * into e from public.planning_events where space_id=m.space_id and request_id=m.request_id and resource_id=(x->'key'->>'id')::uuid;
   if not found or e.before_image is distinct from nullif(x->'before','null'::jsonb) or e.after_image is distinct from x->'after' or e.actor_id<>m.actor_id or e.action<>m.action then raise exception 'M3_EVENT_MISMATCH' using errcode='23514';end if;
  end if;
 end loop;
 select * into strict r from public.planning_receipts where space_id=m.space_id and request_id=m.request_id;
 if r.result is distinct from m.receipt or r.actor_id<>m.actor_id or r.result->>'resource_id' is distinct from m.target_id::text
  or r.result->>'request_id' is distinct from m.request_id::text or r.result->>'space_id' is distinct from m.space_id::text
  or private.m3_fingerprint(m.space_id) is distinct from m.financial_fingerprint
 then raise exception 'M3_RECEIPT_DEPENDENCY_MISMATCH' using errcode='23514';end if;
 if exists(select 1 from public.planning_events ev where ev.space_id=m.space_id and ev.request_id=m.request_id and not exists(
  select 1 from jsonb_array_elements(m.plan) p where p->>'table'='planning_resources' and p->'key'->>'id'=ev.resource_id::text)) then raise exception 'M3_EVENT_WITHOUT_RESOURCE' using errcode='23514';end if;
 if exists(select 1 from jsonb_array_elements(m.plan) change where change->>'table'='planning_resources' and change->'after'->>'kind'='reserve'
  and (change->'after'->'body'->>'amount_minor')::numeric>coalesce((change->'before'->'body'->>'amount_minor')::numeric,0)) then
  today:=(private.s4a_context(m.space_id)->>'financial_day')::date;
  select body into policy from public.planning_resources where space_id=m.space_id and kind='policy';horizon:=least(today+coalesce((policy->>'horizon_days')::integer,90),(today+interval '12 months')::date);
  u:=private.m3_universe(m.space_id,today,horizon);final_curve:=private.m3_curve(u,false);
  if final_curve->>'budget_minor' is null or (final_curve->>'minimum_minor')::numeric<0 then raise exception 'M3_COMMIT_CONSERVATIVE_COVERAGE' using errcode='23514';end if;
  for x in select value from jsonb_array_elements(u->'balances') loop
   if (select coalesce(sum((res.body->>'amount_minor')::numeric),0) from public.planning_resources res where res.space_id=m.space_id and res.kind='reserve' and res.account_id=(x->>'account_id')::uuid)>greatest((x->>'amount_minor')::numeric,0) then raise exception 'M3_COMMIT_ACCOUNT_COVERAGE' using errcode='23514';end if;
  end loop;
 end if;
 return null;
end $$;
create constraint trigger planning_operation_complete after insert on private.planning_manifests deferrable initially deferred for each row execute function private.m3_commit_guard();

create function public.get_personal_planning_context() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();
begin return jsonb_build_object('version','1','space_id',sid,'context',private.s4a_context(sid),'space_revision',coalesce((select revision::text from public.planning_heads where space_id=sid),'0'),
 'policy',(select body from public.planning_resources where space_id=sid and kind='policy'),
 'accounts',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'archived',archived_at is not null) order by id),'[]') from public.accounts where space_id=sid and kind='asset'),
 'cards',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',private.s4a_card_state(sid,c.id)->'settings'->'name') order by c.id),'[]') from public.credit_cards c where c.space_id=sid));end $$;

create function public.preview_personal_planning_command(p_action text,p_resource_id jsonb,p_kind text,p_body jsonb,p_expected jsonb,p_reason jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();rid uuid:=case when p_resource_id='null'::jsonb or p_resource_id is null then null else private.s4a_uuid(p_resource_id) end;
begin
 if p_action='save_policy' then rid:=sid;end if;
 return private.m3_review(sid,p_action,rid,p_kind,p_body,p_expected,private.s4a_text(p_reason,300));
end $$;
create function public.mutate_personal_planning(p_request_id jsonb,p_action text,p_resource_id jsonb,p_kind text,p_body jsonb,p_expected jsonb,p_reason jsonb,p_review jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();request uuid:=private.s4a_uuid(p_request_id);rid uuid:=case when p_resource_id='null'::jsonb or p_resource_id is null then null else private.s4a_uuid(p_resource_id) end;
 reason text:=private.s4a_text(p_reason,300);payload jsonb;stored public.planning_receipts;before_review jsonb;review jsonb;old jsonb;after_row jsonb;head jsonb;head_old jsonb;
 plan jsonb:='[]'::jsonb;result jsonb;actor uuid:=auth.uid();stamp timestamptz;revision bigint;eid uuid:=gen_random_uuid();rec record;financial0 text;
begin
 if p_action='save_policy' then rid:=sid;end if;
 payload:=private.m3_canonical(jsonb_build_object('action',p_action,'resource_id',rid,'kind',p_kind,'body',p_body,'expected',p_expected,'reason',reason,'review',p_review));
 perform pg_advisory_xact_lock(hashtextextended('financeiro:m3:request:'||sid||':'||request,0));
 select * into stored from public.planning_receipts where space_id=sid and request_id=request;
 if found then if stored.request_payload is distinct from payload then raise exception 'M3_IDEMPOTENCY_CONFLICT' using errcode='23505';end if;return stored.result||jsonb_build_object('replayed',true);end if;
 if current_setting('transaction_isolation')<>'read committed' or exists(select 1 from private.planning_manifests where transaction_id=pg_current_xact_id())
  or exists(select 1 from private.central_operation_manifests where transaction_id=pg_current_xact_id())
  or exists(select 1 from private.recurrence_operation_manifests where transaction_id=pg_current_xact_id()) then raise exception 'M3_TRANSACTION_UNSUPPORTED' using errcode='0A000';end if;
 perform 1 from public.financial_spaces where id=sid and owner_user_id=actor for share;
 before_review:=private.m3_review(sid,p_action,rid,p_kind,p_body,p_expected,reason);financial0:=before_review->>'financial_fingerprint';
 -- Card writers take their mutex before account FK locks. Preserve that order.
 for rec in select id from public.credit_cards where space_id=sid order by id loop perform pg_advisory_xact_lock(hashtextextended('financeiro:s2:card:'||rec.id,0));end loop;
 -- Account FOR UPDATE also conflicts with new financial line FK KEY SHARE.
 -- Legacy writers remain unchanged; deadlock victims roll back, never partial success.
 perform 1 from public.accounts where space_id=sid and kind='asset' order by id for update;
 perform pg_advisory_xact_lock(hashtextextended('financeiro:s4a:space:'||sid,0));
 perform pg_advisory_xact_lock(hashtextextended('financeiro:m3:space:'||sid,0));
 review:=private.m3_review(sid,p_action,rid,p_kind,p_body,p_expected,reason);
 if review is distinct from before_review or review is distinct from p_review or review->>'financial_fingerprint' is distinct from financial0
  or (review->'context'->>'financial_day')::date is distinct from (clock_timestamp() at time zone(review->'context'->>'timezone'))::date
 then raise exception 'M3_REVIEW_CONFLICT' using errcode='55000';end if;
 stamp:=clock_timestamp();rid:=coalesce(rid,gen_random_uuid());
 select to_jsonb(r) into old from public.planning_resources r where r.space_id=sid and r.id=rid;
 select to_jsonb(h) into head_old from public.planning_heads h where h.space_id=sid;
 revision:=coalesce((head_old->>'revision')::bigint,0)+1;
 head:=jsonb_build_object('space_id',sid,'revision',revision,'last_operation_id',request);
 after_row:=jsonb_build_object('space_id',sid,'id',rid,'kind',p_kind,'body',review->'body','revision',coalesce((old->>'revision')::bigint,0)+1,'last_operation_id',request,
  'created_by',coalesce((old->>'created_by')::uuid,actor),'created_at',coalesce((old->>'created_at')::timestamptz,stamp));
 plan:=private.m3_plan_row(plan,'planning_heads',head_old,head);
 plan:=private.m3_plan_row(plan,'planning_resources',old,after_row);after_row:=plan->1->'after';
 plan:=private.m3_plan_row(plan,'planning_events',null,jsonb_build_object('space_id',sid,'id',eid,'request_id',request,'resource_id',rid,'action',p_action,'before_image',old,'after_image',after_row,'reason',reason,'actor_id',actor,'created_at',stamp));
 result:=jsonb_build_object('version','1','space_id',sid,'request_id',request,'action',p_action,'resource_id',rid,'kind',p_kind,'event_id',eid,'actor_id',actor,
  'space_revision',revision::text,'resource_revision',after_row->>'revision','body',review->'body','at',stamp,'replayed',false,'no_financial_writes',true);
 plan:=private.m3_plan_row(plan,'planning_receipts',null,jsonb_build_object('space_id',sid,'request_id',request,'request_payload',payload,'result',result,'actor_id',actor,'created_at',stamp));
 insert into private.planning_manifests(space_id,request_id,actor_id,action,target_id,financial_fingerprint,plan,receipt) values(sid,request,actor,p_action,rid,financial0,plan,result);
 perform private.m3_apply(plan);return result;
end $$;

create function public.get_personal_financial_projection(p_query jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();ctx jsonb:=private.s4a_context(sid);base date;horizon date;policy jsonb;u jsonb;
begin
 perform private.s4a_object(p_query,array['base_on','horizon_on'],array[]::text[]);
 base:=case when p_query?'base_on' then private.s4a_date(p_query->'base_on') else (ctx->>'financial_day')::date end;
 select body into policy from public.planning_resources where space_id=sid and kind='policy';
 horizon:=case when p_query?'horizon_on' then private.s4a_date(p_query->'horizon_on') else least(base+coalesce((policy->>'horizon_days')::integer,90),(base+interval '12 months')::date) end;
 u:=private.m3_universe(sid,base,horizon);
 return private.m3_projection(u)||jsonb_build_object('space_id',sid,'planning_revision',coalesce((select revision::text from public.planning_heads where space_id=sid),'0'),'recomposed',true,'historical',base<>(ctx->>'financial_day')::date,'execution_allowed',base=(ctx->>'financial_day')::date);
end $$;
create function public.get_personal_planning_resources(p_kind text,p_cursor jsonb default null,p_limit integer default 20) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();revision text;after_id uuid;items jsonb;cursor jsonb;more boolean;digest text;
begin
 if p_kind not in('goal','reserve','proof','purchase','project','item','cost','tag') or p_kind is null or p_limit is null or p_limit not between 1 and 100 then raise exception 'M3_INVALID_INPUT' using errcode='22023';end if;
 select coalesce((select h.revision::text from public.planning_heads h where h.space_id=sid),'0') into revision;digest:=private.m3_fingerprint(sid);
 if p_cursor is not null then
  perform private.s4a_object(p_cursor,array['kind','revision','fingerprint','after']);after_id:=private.s4a_uuid(p_cursor->'after');
  if p_cursor-array['after'] is distinct from jsonb_build_object('kind',p_kind,'revision',revision,'fingerprint',digest) then raise exception 'M3_CURSOR_CONFLICT' using errcode='55000';end if;
  if not exists(select 1 from public.planning_resources where space_id=sid and kind=p_kind and id=after_id) then raise exception 'M3_CURSOR_CONFLICT' using errcode='55000';end if;
 end if;
 with selected as(select * from public.planning_resources where space_id=sid and kind=p_kind and (after_id is null or id>after_id) order by id limit p_limit+1)
 select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(q)) order by id) filter(where n<=p_limit),'[]'),count(*)>p_limit into items,more from(select s.*,row_number() over(order by id) n from selected s) q;
 if more then cursor:=jsonb_build_object('kind',p_kind,'revision',revision,'fingerprint',digest,'after',items->(jsonb_array_length(items)-1)->'id');end if;
 return jsonb_build_object('version','1','space_id',sid,'items',items,'next_cursor',cursor,'coverage',jsonb_build_object('page_complete',true,'has_more',more));
end $$;
create function public.suggest_personal_goal_distribution(p_scenario text default 'conservative') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();p jsonb:=public.get_personal_financial_projection();budget numeric;conservative numeric;
begin
 if p_scenario is null or p_scenario not in('conservative','estimated') then raise exception 'M3_INVALID_SCENARIO' using errcode='22023';end if;
 budget:=(p->p_scenario->>'budget_minor')::numeric;conservative:=(p->'conservative'->>'budget_minor')::numeric;
 if budget is null then raise exception 'M3_INCOMPLETE_EVALUATION' using errcode='55000';end if;
 return private.m3_distribution(private.m3_goals(sid),budget)||jsonb_build_object('version','1','space_id',sid,'scenario',p_scenario,'budget_minor',budget::text,
  'conditional',budget>conservative,'conservative_budget_minor',conservative::text,'requires_conservative_revalidation',true,
  'projection',jsonb_build_object('financial_fingerprint',p->'financial_fingerprint','balances',p->'balances','policy',p->'policy','base_on',p->'base_on','horizon_on',p->'horizon_on','context',p->'context','planning_revision',p->'planning_revision'),
  'goal_names',(select coalesce(jsonb_object_agg(id::text,body->>'name'),'{}') from public.planning_resources where space_id=sid and kind='goal'));
end $$;
create function public.get_personal_planning_receipt(p_request_id jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();r jsonb;
begin select result into r from public.planning_receipts where space_id=sid and request_id=private.s4a_uuid(p_request_id);
 if not found then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;return r;end $$;
create function public.get_personal_planning_history(p_resource_id jsonb,p_before jsonb default null,p_limit integer default 20) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();rid uuid:=private.s4a_uuid(p_resource_id);items jsonb;after_time timestamptz;after_id uuid;
begin
 if not exists(select 1 from public.planning_resources where space_id=sid and id=rid) then raise exception 'M3_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'M3_INVALID_INPUT' using errcode='22023';end if;
 if p_before is not null then perform private.s4a_object(p_before,array['at','id']);after_id:=private.s4a_uuid(p_before->'id');
  select created_at into after_time from public.planning_events where space_id=sid and resource_id=rid and id=after_id and to_jsonb(created_at)=p_before->'at';
  if not found then raise exception 'M3_CURSOR_CONFLICT' using errcode='55000';end if;end if;
 select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(q)) order by created_at desc,id desc),'[]') into items from(select * from public.planning_events
  where space_id=sid and resource_id=rid and (after_id is null or (created_at,id)<(after_time,after_id)) order by created_at desc,id desc limit p_limit) q;
 return jsonb_build_object('version','1','space_id',sid,'items',items,'next_cursor',case when jsonb_array_length(items)=p_limit then jsonb_build_object('at',items->(p_limit-1)->'created_at','id',items->(p_limit-1)->'id') else null end);
end $$;

do $$ declare r record;begin
 for r in select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) args from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where (n.nspname='private' and left(p.proname,3)='m3_') or (n.nspname='public' and p.proname=any(array['get_personal_planning_context','preview_personal_planning_command','mutate_personal_planning','get_personal_financial_projection','get_personal_planning_resources','suggest_personal_goal_distribution','get_personal_planning_receipt','get_personal_planning_history'])) loop
  execute format('revoke all on function %I.%I(%s) from public,anon,authenticated,service_role',r.nspname,r.proname,r.args);
  if r.nspname='public' then execute format('grant execute on function %I.%I(%s) to authenticated',r.nspname,r.proname,r.args);end if;
 end loop;
end $$;
