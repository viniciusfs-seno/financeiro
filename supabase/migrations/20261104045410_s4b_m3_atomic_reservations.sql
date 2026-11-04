-- One complete distribution is accepted atomically, including mandatory minima.
create function private.m3_build(sid uuid,request uuid,action text,target uuid,payload jsonb,changes jsonb,reason text,fingerprint text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid();stamp timestamptz:=clock_timestamp();head_old jsonb;head jsonb;before_row jsonb;after_row jsonb;x jsonb;plan jsonb:='[]'::jsonb;result jsonb;revision bigint;event uuid;ids jsonb:='[]'::jsonb;
begin
 select to_jsonb(h) into head_old from public.planning_heads h where h.space_id=sid;revision:=coalesce((head_old->>'revision')::bigint,0)+1;
 head:=jsonb_build_object('space_id',sid,'revision',revision,'last_operation_id',request);plan:=private.m3_plan_row(plan,'planning_heads',head_old,head);
 if jsonb_array_length(changes) not between 1 and 99 then raise exception 'M3_MANIFEST_BUDGET_EXCEEDED' using errcode='54000';end if;
 for x in select value from jsonb_array_elements(changes) loop
  select to_jsonb(r) into before_row from public.planning_resources r where r.space_id=sid and r.id=(x->>'id')::uuid;
  after_row:=jsonb_build_object('space_id',sid,'id',x->'id','kind',x->'kind','body',x->'body','revision',coalesce((before_row->>'revision')::bigint,0)+1,
   'last_operation_id',request,'created_by',coalesce((before_row->>'created_by')::uuid,actor),'created_at',coalesce((before_row->>'created_at')::timestamptz,stamp));
  plan:=private.m3_plan_row(plan,'planning_resources',before_row,after_row);after_row:=plan->(jsonb_array_length(plan)-1)->'after';event:=gen_random_uuid();
  plan:=private.m3_plan_row(plan,'planning_events',null,jsonb_build_object('space_id',sid,'id',event,'request_id',request,'resource_id',x->'id','action',action,
   'before_image',before_row,'after_image',after_row,'reason',reason,'actor_id',actor,'created_at',stamp));
  ids:=ids||jsonb_build_array(jsonb_build_object('id',x->'id','kind',x->'kind','body',x->'body','revision',after_row->>'revision','event_id',event));
 end loop;
 result:=jsonb_build_object('version','1','space_id',sid,'request_id',request,'action',action,'resource_id',target,'actor_id',actor,'space_revision',revision::text,'changes',ids,'at',stamp,'replayed',false,'no_financial_writes',true);
 plan:=private.m3_plan_row(plan,'planning_receipts',null,jsonb_build_object('space_id',sid,'request_id',request,'request_payload',payload,'result',result,'actor_id',actor,'created_at',stamp));
 insert into private.planning_manifests(space_id,request_id,actor_id,action,target_id,financial_fingerprint,plan,receipt) values(sid,request,actor,action,target,fingerprint,plan,result);
 perform private.m3_apply(plan);return result;
end $$;
create function private.m3_distribution_review(sid uuid,account uuid,suggestion jsonb,expected jsonb,reason text) returns jsonb language plpgsql stable security definer set search_path='' as $$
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
 select (value->>'amount_minor')::numeric into cash from jsonb_array_elements(actual->'projection'->'balances') where value->>'account_id'=account::text;
 select coalesce(sum((r.body->>'amount_minor')::numeric),0) into reserved from public.planning_resources r where r.space_id=sid and r.kind='reserve' and r.account_id=account;
 if amount>greatest(cash-reserved,0) then raise exception 'M3_ACCOUNT_COVERAGE_REQUIRED' using errcode='55000';end if;
 if (select count(*) from jsonb_array_elements(actual->'allocations') where (value->>'amount_minor')::numeric>0)>99 then raise exception 'M3_MANIFEST_BUDGET_EXCEEDED' using errcode='54000';end if;
 return jsonb_build_object('version','1','action','accept_distribution','account_id',account,'suggestion',actual,'expected',expected,'reason',reason,'context',ctx);
end $$;
create function public.preview_personal_goal_distribution(p_account_id jsonb,p_suggestion jsonb,p_expected jsonb,p_reason jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();begin return private.m3_distribution_review(sid,private.s4a_uuid(p_account_id),p_suggestion,p_expected,private.s4a_text(p_reason,300));end $$;
create function public.accept_personal_goal_distribution(p_request_id jsonb,p_account_id jsonb,p_suggestion jsonb,p_expected jsonb,p_reason jsonb,p_review jsonb) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();request uuid:=private.s4a_uuid(p_request_id);account uuid:=private.s4a_uuid(p_account_id);reason text:=private.s4a_text(p_reason,300);
 payload jsonb;stored public.planning_receipts;review0 jsonb;review1 jsonb;changes jsonb:='[]'::jsonb;a jsonb;rec record;rid uuid;
begin
 payload:=jsonb_build_object('account_id',account,'suggestion',p_suggestion,'expected',p_expected,'reason',reason,'review',p_review);
 perform pg_advisory_xact_lock(hashtextextended('financeiro:m3:request:'||sid||':'||request,0));
 select * into stored from public.planning_receipts where space_id=sid and request_id=request;
 if found then if stored.request_payload is distinct from payload then raise exception 'M3_IDEMPOTENCY_CONFLICT' using errcode='23505';end if;return stored.result||jsonb_build_object('replayed',true);end if;
 if current_setting('transaction_isolation')<>'read committed' or exists(select 1 from private.planning_manifests where transaction_id=pg_current_xact_id())
  or exists(select 1 from private.central_operation_manifests where transaction_id=pg_current_xact_id()) or exists(select 1 from private.recurrence_operation_manifests where transaction_id=pg_current_xact_id()) then raise exception 'M3_TRANSACTION_UNSUPPORTED' using errcode='0A000';end if;
 perform 1 from public.financial_spaces where id=sid and owner_user_id=auth.uid() for share;
 review0:=private.m3_distribution_review(sid,account,p_suggestion,p_expected,reason);
 for rec in select id from public.credit_cards where space_id=sid order by id loop perform pg_advisory_xact_lock(hashtextextended('financeiro:s2:card:'||rec.id,0));end loop;
 perform 1 from public.accounts where space_id=sid and kind='asset' order by id for update;
 perform pg_advisory_xact_lock(hashtextextended('financeiro:s4a:space:'||sid,0));perform pg_advisory_xact_lock(hashtextextended('financeiro:m3:space:'||sid,0));
 review1:=private.m3_distribution_review(sid,account,p_suggestion,p_expected,reason);
 if review0 is distinct from review1 or review1 is distinct from p_review or (review1->'context'->>'financial_day')::date is distinct from (clock_timestamp() at time zone(review1->'context'->>'timezone'))::date then raise exception 'M3_REVIEW_CONFLICT' using errcode='55000';end if;
 for a in select value from jsonb_array_elements(p_suggestion->'allocations') where (value->>'amount_minor')::numeric>0 order by value->>'goal_id' loop
  rid:=gen_random_uuid();changes:=changes||jsonb_build_array(jsonb_build_object('id',rid,'kind','reserve','body',private.m3_body(sid,'reserve',jsonb_build_object('goal_id',a->'goal_id','account_id',account,'amount_minor',a->'amount_minor','coverage','[]'::jsonb))));
 end loop;
 return private.m3_build(sid,request,'accept_distribution',(changes->0->>'id')::uuid,payload,changes,reason,p_suggestion->'projection'->>'financial_fingerprint');
end $$;
revoke all on function private.m3_build(uuid,uuid,text,uuid,jsonb,jsonb,text,text),private.m3_distribution_review(uuid,uuid,jsonb,jsonb,text) from public,anon,authenticated,service_role;
revoke all on function public.preview_personal_goal_distribution(jsonb,jsonb,jsonb,jsonb),public.accept_personal_goal_distribution(jsonb,jsonb,jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.preview_personal_goal_distribution(jsonb,jsonb,jsonb,jsonb),public.accept_personal_goal_distribution(jsonb,jsonb,jsonb,jsonb,jsonb,jsonb) to authenticated;
