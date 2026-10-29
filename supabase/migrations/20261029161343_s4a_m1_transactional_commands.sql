create function private.s4a_build(p_space uuid,p_request uuid,c text,a jsonb,e jsonb,review jsonb,d jsonb,decision jsonb,ctx jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid();stamp timestamptz:=clock_timestamp();event_id uuid:=gen_random_uuid();sid uuid;vid uuid;sgid uuid;oid uuid;
 sr bigint:=coalesce((d->'series'->>'revision')::bigint,0)+1;orev bigint:=coalesce((d->'slot'->>'revision')::bigint,0)+1;
 plan jsonb:='[]'::jsonb;b jsonb;v jsonb;rowdata jsonb;x jsonb;seg jsonb;r jsonb;terms jsonb;schedule jsonb;slot jsonb:=d->'slot';
 n bigint;lim bigint;cut date;pauses int8multirange;event_type text;receipt jsonb;payload jsonb;
 before_map jsonb:='{}'::jsonb;after_map jsonb:='{}'::jsonb;token text;alloc_ids jsonb:='[]'::jsonb;release_ids jsonb:=coalesce(decision->'releases','[]');
 origins jsonb:='{}'::jsonb;origin_befores jsonb:='{}'::jsonb;source jsonb;origin jsonb;aid uuid;originid uuid;ack jsonb;final_allocations jsonb;
begin
 sid:=case when c='C01' then gen_random_uuid() else (d->'series'->>'id')::uuid end;
 if c='C01' then vid:=gen_random_uuid();sgid:=gen_random_uuid();end if;
 if c in('C02','C04') then sgid:=(a->>'p_segment_id')::uuid;end if;
 if slot is not null and slot<>'null'::jsonb then oid:=coalesce((slot->>'occurrence_id')::uuid,gen_random_uuid());end if;
 b:=private.recurrence_image('recurrence_space_heads',jsonb_build_object('space_id',p_space));
 plan:=private.s4a_plan_row(plan,'recurrence_space_heads',b,jsonb_build_object('space_id',p_space,'revision',(d->>'space_revision')::bigint+1,'last_operation_id',p_request));
 b:=private.recurrence_image('recurrence_series',jsonb_build_object('space_id',p_space,'id',sid));
 rowdata:=coalesce(b,jsonb_build_object('space_id',p_space,'id',sid,'lifecycle','active','created_by',actor,'created_at',stamp))||
  jsonb_build_object('revision',sr,'last_operation_id',p_request,'last_event_id',event_id);
 if c='C04' and a->>'p_action'='cancel' then rowdata:=rowdata||jsonb_build_object('lifecycle','cancelled');end if;
 plan:=private.s4a_plan_row(plan,'recurrence_series',b,rowdata);
 if c in('C01','C02','C03') then
  if vid is null then vid:=gen_random_uuid();end if;terms:=a->'p_terms';
  rowdata:=jsonb_build_object('space_id',p_space,'id',vid,'series_id',sid,'series_revision',sr,'name',terms->'name','direction',terms->'direction','nature',terms->'nature',
   'medium',terms->'payment'->'medium','expected_account_id',terms->'payment'->'account_id','expected_card_id',terms->'payment'->'card_id',
   'category_id',terms->'category_id','value_mode',terms->'forecast'->'mode','forecast_minor',terms->'forecast'->'amount_minor',
   'operation_id',p_request,'created_by',actor,'created_at',stamp);
  plan:=private.s4a_plan_row(plan,'recurrence_versions',null,rowdata);
 end if;
 if c in('C01','C03') then
  if sgid is null then sgid:=gen_random_uuid();end if;schedule:=a->'p_schedule';
  lim:=case when schedule->>'ends_before' is null then null else private.recurrence_slot_count(schedule->>'frequency',(schedule->>'anchor_on')::date,(schedule->>'starts_on')::date,(schedule->>'ends_before')::date) end;
  rowdata:=jsonb_build_object('space_id',p_space,'id',sgid,'series_id',sid,'frequency',schedule->'frequency','anchor_on',schedule->'anchor_on',
   'preferred_day',case when schedule->>'frequency'<>'weekly' then extract(day from (schedule->>'anchor_on')::date) else null end,
   'preferred_month',case when schedule->>'frequency'='yearly' then extract(month from (schedule->>'anchor_on')::date) else null end,
   'nominal_start',schedule->'starts_on','initial_ends_before',schedule->'ends_before','nominal_end',schedule->'ends_before','end_ordinal',lim,
   'paused_ordinals','{}','revision',1,'created_operation_id',p_request,'last_operation_id',p_request);
  plan:=private.s4a_plan_row(plan,'recurrence_segments',null,rowdata);
  if lim is null or lim>0 then plan:=private.s4a_plan_row(plan,'recurrence_version_ranges',null,
   jsonb_build_object('space_id',p_space,'series_id',sid,'segment_id',sgid,'version_id',vid,'from_ordinal',0,'until_ordinal',lim,'last_operation_id',p_request));end if;
 end if;
 if c in('C02','C03','C04') then
  n:=(decision->>'from_ordinal')::bigint;cut:=(decision->>'cutoff_on')::date;
  for seg in select value from jsonb_array_elements(d->'segments') where value->>'id'=a->>'p_segment_id'
    or (c='C04' and a->>'p_action'='cancel' and (value->>'nominal_start')::date>=cut) loop
   b:=private.recurrence_image('recurrence_segments',jsonb_build_object('space_id',p_space,'id',seg->'id'));
   if c='C04' and a->>'p_action'='cancel' and seg->>'id'<>a->>'p_segment_id' then n:=0;cut:=(seg->>'nominal_start')::date;end if;
   if c='C03' or (c='C04' and a->>'p_action'='cancel') then
    rowdata:=b||jsonb_build_object('nominal_end',cut,'end_ordinal',n,'revision',(b->>'revision')::bigint+1,'last_operation_id',p_request);
    plan:=private.s4a_plan_row(plan,'recurrence_segments',b,rowdata);
   elsif c='C04' then
    pauses:=(b->>'paused_ordinals')::int8multirange;
    if a->>'p_action'='pause' then pauses:=pauses+int8multirange(int8range(n,(a->>'p_until_ordinal')::bigint,'[)'));
    else pauses:=pauses-int8multirange(int8range(n,(a->>'p_until_ordinal')::bigint,'[)'));end if;
    rowdata:=b||jsonb_build_object('paused_ordinals',pauses::text,'revision',(b->>'revision')::bigint+1,'last_operation_id',p_request);
    plan:=private.s4a_plan_row(plan,'recurrence_segments',b,rowdata);
   end if;
   if c<>'C04' or a->>'p_action'='cancel' then
    for r in select value from jsonb_array_elements(d->'ranges') where value->>'segment_id'=seg->>'id' loop
     b:=private.recurrence_image('recurrence_version_ranges',jsonb_build_object('space_id',p_space,'segment_id',r->'segment_id','from_ordinal',r->'from_ordinal'));
     if (r->>'from_ordinal')::bigint>=n then
      if c='C02' and (r->>'from_ordinal')::bigint=n then rowdata:=b||jsonb_build_object('version_id',vid,'until_ordinal',seg->'end_ordinal','last_operation_id',p_request);
      else rowdata:=null;end if;
      plan:=private.s4a_plan_row(plan,'recurrence_version_ranges',b,rowdata);
     elsif r->>'until_ordinal' is null or (r->>'until_ordinal')::bigint>n then
      plan:=private.s4a_plan_row(plan,'recurrence_version_ranges',b,b||jsonb_build_object('until_ordinal',n,'last_operation_id',p_request));
     end if;
    end loop;
    if c='C02' and not exists(select 1 from jsonb_array_elements(d->'ranges') existing_range where existing_range.value->>'segment_id'=seg->>'id' and (existing_range.value->>'from_ordinal')::bigint=n) then
     plan:=private.s4a_plan_row(plan,'recurrence_version_ranges',null,jsonb_build_object('space_id',p_space,'series_id',sid,'segment_id',seg->'id','version_id',vid,'from_ordinal',n,'until_ordinal',seg->'end_ordinal','last_operation_id',p_request));
    end if;
   end if;
  end loop;
 end if;
 if oid is not null then
  b:=case when slot->>'occurrence_id' is null then null else private.recurrence_image('recurrence_occurrences',jsonb_build_object('space_id',p_space,'id',oid)) end;
  rowdata:=coalesce(b,jsonb_build_object('space_id',p_space,'id',oid,'series_id',sid,'segment_id',slot->'key'->'segment_id','ordinal',slot->'key'->'ordinal',
   'nominal_on',slot->'nominal_on','applied_version_id',slot->'applied_version_id','adjusted_on',slot->'adjusted_on','intent',slot->'intent','due_mode',slot->'due'->'mode','due_minor',slot->'due'->'amount_minor','overrides','{}'::jsonb,'closure_event_id',null))||
   jsonb_build_object('revision',orev,'last_event_id',event_id,'last_operation_id',p_request);
  if c='C05' then rowdata:=rowdata||jsonb_build_object('adjusted_on',a->'p_adjusted_on');end if;
  if c in('C06','C08') then rowdata:=rowdata||jsonb_build_object('due_mode','confirmed','due_minor',a->'p_due_minor');end if;
  -- A new explicit E0 waiver supersedes a CURRENT INVALID conclusion only.
  -- F11/F07 history is immutable; a valid LF-02 conclusion fails semantics.
  if c='C07' then rowdata:=rowdata||jsonb_build_object('intent','waived','due_mode','unknown','due_minor',null,'closure_event_id',null);end if;
  if c='C09' then rowdata:=rowdata||jsonb_build_object('intent','active','due_mode',a->'p_due'->'mode','due_minor',a->'p_due'->'amount_minor');end if;
  if c in('C10','C12','C14') then rowdata:=rowdata||jsonb_build_object('overrides',(rowdata->'overrides')||private.s4a_flat_override(a->'p_override'));end if;
  if c='C10' and a->'p_due_confirmation'<>'null'::jsonb then rowdata:=rowdata||jsonb_build_object('due_mode','confirmed','due_minor',a->'p_due_confirmation'->'amount_minor');end if;
  if c='C14' and a->>'p_intent' is not null then rowdata:=rowdata||jsonb_build_object('intent',a->'p_intent');end if;
  if c='C13' then rowdata:=rowdata||jsonb_build_object('closure_event_id',event_id);end if;
  plan:=private.s4a_plan_row(plan,'recurrence_occurrences',b,rowdata);
 end if;
 for x in select value from jsonb_array_elements(release_ids) loop
  select z.o into origin from (select to_jsonb(t) o from public.recurrence_origins t where t.space_id=p_space and t.current_allocation_id=(x#>>'{}')::uuid) z;
  -- The final image of each origin is planned once, even for replace/rebind.
  originid:=(origin->>'id')::uuid;origin_befores:=origin_befores||jsonb_build_object(originid::text,origin);
  origins:=origins||jsonb_build_object(originid::text,origin||jsonb_build_object('revision',(origin->>'revision')::bigint+1,'current_allocation_id',null,'last_operation_id',p_request));
  plan:=private.s4a_plan_row(plan,'recurrence_allocation_releases',null,jsonb_build_object('space_id',p_space,'allocation_id',x,'occurrence_id',oid,'event_id',event_id,'operation_id',p_request,'reason',a->'p_reason','created_by',actor,'created_at',stamp));
 end loop;
 for x in select value from jsonb_array_elements(coalesce(decision->'additions','[]')) loop
  select value into source from jsonb_array_elements(d->'sources') where value->'ref'=x->'origin';
  origin:=case when source->'control'->>'id' is null then null else private.recurrence_image('recurrence_origins',jsonb_build_object('space_id',p_space,'id',source->'control'->'id')) end;
  originid:=coalesce((origin->>'id')::uuid,gen_random_uuid());aid:=gen_random_uuid();
  if not origin_befores ? originid::text then origin_befores:=origin_befores||jsonb_build_object(originid::text,origin);end if;
  origins:=origins||jsonb_build_object(originid::text,coalesce(origin,jsonb_build_object('space_id',p_space,'id',originid,'kind',source->'kind','bank_line_id',case when source->>'kind'='bank' then source->'canonical_id' else null end,
   'card_transaction_id',case when source->>'kind'='card_purchase' then source->'canonical_id' else null end,'created_operation_id',p_request))||
   jsonb_build_object('current_allocation_id',aid,'revision',coalesce((origin->>'revision')::bigint,0)+1,'last_operation_id',p_request));
  alloc_ids:=alloc_ids||jsonb_build_array(aid);
  plan:=private.s4a_plan_row(plan,'recurrence_allocations',null,jsonb_build_object('space_id',p_space,'id',aid,'occurrence_id',oid,'origin_id',originid,'event_id',event_id,'operation_id',p_request,'amount_minor',x->'amount_minor','created_by',actor,'created_at',stamp));
 end loop;
 for token,origin in select key,value from jsonb_each(origins) loop plan:=private.s4a_plan_row(plan,'recurrence_origins',nullif(origin_befores->token,'null'::jsonb),origin);end loop;
 if c='C13' then
  for x in select value from jsonb_array_elements(a->'p_proofs') loop
   for v in select value from jsonb_array_elements(x->'refund_transaction_ids') loop
    plan:=private.s4a_plan_row(plan,'recurrence_refund_proofs',null,jsonb_build_object('space_id',p_space,'occurrence_id',oid,'closure_event_id',event_id,'allocation_id',x->'allocation_id','refund_transaction_id',v,'operation_id',p_request));
   end loop;
  end loop;
 end if;
 for x in select value from jsonb_array_elements(plan) loop token:=(x->>'table')||':'||(x->'key')::text;before_map:=before_map||jsonb_build_object(token,x->'before');after_map:=after_map||jsonb_build_object(token,x->'after');end loop;
 event_type:=case c when 'C01' then 'series_created' when 'C02' then 'terms_revised' when 'C03' then 'schedule_replaced'
  when 'C04' then case a->>'p_action' when 'pause' then 'lifecycle_paused' when 'resume' then 'lifecycle_resumed' else 'lifecycle_cancelled' end
  when 'C05' then 'occurrence_rescheduled' when 'C06' then case a->>'p_mode' when 'confirm' then 'due_confirmed' else 'due_revised' end
  when 'C07' then 'waived' when 'C08' then 'rebated' when 'C09' then case a->'p_due'->>'mode' when 'unknown' then 'reopened_unknown' else 'reopened_confirmed' end
  when 'C10' then 'evidence_allocated' when 'C11' then 'evidence_released' when 'C12' then 'evidence_rebound' when 'C13' then 'refund_closed' when 'C14' then 'occurrence_terms_revised' end;
 plan:=private.s4a_plan_row(plan,'recurrence_events',null,jsonb_build_object('space_id',p_space,'id',event_id,'series_id',sid,'occurrence_id',oid,
  'scope',case when oid is null then 'series' else 'occurrence' end,'series_revision',sr,'entity_revision',case when oid is null then sr else orev end,'event_type',event_type,
  'operation_id',p_request,'before_data',before_map,'after_data',after_map,'reason',coalesce(a->>'p_reason','Criação explícita da recorrência'),'created_by',actor,'created_at',stamp));
 if c='C10' and a->>'p_accept_excess'='true' and (decision->>'effective_after_minor')::numeric>(decision->>'due_after_minor')::numeric then
  select coalesce(jsonb_agg(id order by id#>>'{}'),'[]') into final_allocations from (
   select value id from jsonb_array_elements(coalesce(decision->'attendance_before'->'allocation_ids','[]')) where not release_ids @> jsonb_build_array(value)
   union all select value from jsonb_array_elements(alloc_ids)) x;
  ack:=jsonb_build_object('due_minor',decision->'due_after_minor','effective_minor',decision->'effective_after_minor','allocation_ids',final_allocations);
 end if;
 receipt:=jsonb_build_object('version','1','command',c,'request_id',p_request,'space_id',p_space,'created_by',actor,'created_at',stamp,'replayed',false,
  'revisions',jsonb_build_object('space',((d->>'space_revision')::bigint+1)::text,'series',sr::text,'occurrence',case when oid is null then null else orev::text end),
  'changes',jsonb_build_object('series_id',sid,'occurrence_key',slot->'key','event_ids',jsonb_build_array(event_id),'allocation_ids',alloc_ids,'release_ids',release_ids,'closure_event_id',case when c='C13' then event_id else null end),
  'review_context',ctx,'result',jsonb_build_object('version_id',vid,'segment_id',sgid,'conditions',coalesce(decision->'terms',a->'p_terms'),
   'configuration',case when jsonb_typeof(coalesce(decision->'terms',a->'p_terms'))='object' then private.s4a_configuration(p_space,coalesce(decision->'terms',a->'p_terms')) else null end,
   'protected_preserved',d->'protected','decision',decision,'excess_acknowledgement',ack));
 payload:=jsonb_build_object('version','1','command',c,'expected',e,'review',review,'arguments',a);
 plan:=private.s4a_plan_row(plan,'recurrence_operation_receipts',null,jsonb_build_object('space_id',p_space,'request_id',p_request,'command',c,'contract_version',1,'request_payload',payload,'result',receipt,'created_by',actor,'created_at',stamp));
 insert into private.recurrence_operation_manifests(space_id,request_id,command,actor_id,created_at,canonical_request,write_plan,financial_dependencies,expected_receipt)
 values(p_space,p_request,c,actor,stamp,payload,plan,jsonb_build_object('operational_contract','M1-1','context',ctx,'dependencies',d),receipt);
 perform private.s4a_apply_plan(plan);
 return receipt;
end $$;

create function private.s4a_execute(c text,p_request uuid,p_expected jsonb,p_review jsonb,p_arguments jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare sid uuid;actor uuid:=auth.uid();a jsonb;e jsonb;d0 jsonb;d1 jsonb;ctx jsonb;canonical jsonb;stored public.recurrence_operation_receipts;decision jsonb;
begin
 sid:=private.personal_operation_space();
 if p_request is null then raise exception 'S4_INVALID_INPUT' using errcode='22023';end if;
 a:=private.s4a_arguments(c,p_arguments);e:=private.s4a_expected(p_expected);
 perform private.s4a_object(p_review,array['version','command','arguments','context','dependencies']);
 if p_review->>'version' is distinct from '1' or p_review->>'command' is distinct from c or p_review->'arguments' is distinct from a||jsonb_build_object('p_expected',e) then raise exception 'S4_INVALID_INPUT' using errcode='22023';end if;
 -- Authorize IDs, without testing mutable effectiveness/CAS, before replay.
 d0:=private.s4a_discover(sid,c,a);
 canonical:=jsonb_build_object('version','1','command',c,'expected',e,'review',p_review,'arguments',a);
 perform pg_advisory_xact_lock(hashtextextended('financeiro:s4a:request:'||sid::text||':'||p_request::text,0));
 select * into stored from public.recurrence_operation_receipts where space_id=sid and request_id=p_request;
 if found then
  if stored.request_payload is distinct from canonical then raise exception 'S4_IDEMPOTENCY_CONFLICT' using errcode='23505';end if;
  return stored.result||jsonb_build_object('replayed',true);
 end if;
 if current_setting('transaction_isolation')<>'read committed' or exists(select 1 from private.recurrence_operation_manifests where transaction_id=pg_current_xact_id()) then raise exception 'S4_TRANSACTION_UNSUPPORTED' using errcode='0A000';end if;
 perform 1 from public.financial_spaces where id=sid and owner_user_id=actor for share;
 if not found then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='42501';end if;
 ctx:=private.s4a_context(sid);ctx:=ctx||jsonb_build_object('financial_day',(clock_timestamp() at time zone (ctx->>'timezone'))::date);
 d0:=private.s4a_discover(sid,c,a);
 perform private.s4a_lock_financial(sid,d0);
 perform pg_advisory_xact_lock(hashtextextended('financeiro:s4a:space:'||sid::text,0));
 -- Fresh SPI statement AFTER all waits; STABLE helpers have this new snapshot.
 d1:=private.s4a_discover(sid,c,a);
 ctx:=private.s4a_context(sid);ctx:=ctx||jsonb_build_object('financial_day',(clock_timestamp() at time zone (ctx->>'timezone'))::date);
 if d1 is distinct from d0 or ((p_review->'dependencies')-'proposal') is distinct from d1 or p_review->'context' is distinct from ctx then raise exception 'S4_REVIEW_CONFLICT' using errcode='55000';end if;
 perform private.s4a_check_expected(e,d1);
 decision:=private.s4a_decide(sid,c,a,d1,ctx);
 if private.s4a_review(c,a,e,ctx,d1||jsonb_build_object('proposal',decision)) is distinct from p_review then raise exception 'S4_REVIEW_CONFLICT' using errcode='55000';end if;
 return private.s4a_build(sid,p_request,c,a,e,p_review,d1,decision,ctx);
end $$;

create function public.preview_personal_recurrence_command(p_command text,p_arguments jsonb,p_expected jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();a jsonb;e jsonb;d jsonb;ctx jsonb;proposal jsonb;
begin
 a:=private.s4a_arguments(p_command,p_arguments);e:=private.s4a_expected(p_expected);ctx:=private.s4a_context(sid);d:=private.s4a_discover(sid,p_command,a);
 perform private.s4a_check_expected(e,d);proposal:=private.s4a_decide(sid,p_command,a,d,ctx);
 return private.s4a_review(p_command,a,e,ctx,d||jsonb_build_object('proposal',proposal));
end $$;

-- Fixed wrappers are emitted below. No client-controlled identifiers or SQL.

create function public.create_personal_recurrence(p_request_id uuid,p_expected jsonb,p_review jsonb,p_terms jsonb,p_schedule jsonb) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.s4a_execute('C01',p_request_id,p_expected,p_review,jsonb_build_object('p_terms',p_terms,'p_schedule',p_schedule));
$$;

create function public.revise_personal_recurrence(p_request_id uuid,p_expected jsonb,p_review jsonb,p_series_id uuid,p_segment_id uuid,p_from_ordinal jsonb,p_terms jsonb,p_reason jsonb) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.s4a_execute('C02',p_request_id,p_expected,p_review,jsonb_build_object('p_series_id',p_series_id,'p_segment_id',p_segment_id,'p_from_ordinal',p_from_ordinal,'p_terms',p_terms,'p_reason',p_reason));
$$;

create function public.replace_personal_recurrence_schedule(p_request_id uuid,p_expected jsonb,p_review jsonb,p_series_id uuid,p_segment_id uuid,p_cutoff_on jsonb,p_schedule jsonb,p_terms jsonb,p_reason jsonb) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.s4a_execute('C03',p_request_id,p_expected,p_review,jsonb_build_object('p_series_id',p_series_id,'p_segment_id',p_segment_id,'p_cutoff_on',p_cutoff_on,'p_schedule',p_schedule,'p_terms',p_terms,'p_reason',p_reason));
$$;

create function public.set_personal_recurrence_lifecycle(p_request_id uuid,p_expected jsonb,p_review jsonb,p_series_id uuid,p_segment_id uuid,p_action text,p_from_ordinal jsonb,p_until_ordinal jsonb,p_reason jsonb) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.s4a_execute('C04',p_request_id,p_expected,p_review,jsonb_build_object('p_series_id',p_series_id,'p_segment_id',p_segment_id,'p_action',p_action,'p_from_ordinal',p_from_ordinal,'p_until_ordinal',p_until_ordinal,'p_reason',p_reason));
$$;

create function public.reschedule_personal_recurrence_occurrence(p_request_id uuid,p_expected jsonb,p_review jsonb,p_key jsonb,p_adjusted_on jsonb,p_reason jsonb) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.s4a_execute('C05',p_request_id,p_expected,p_review,jsonb_build_object('p_key',p_key,'p_adjusted_on',p_adjusted_on,'p_reason',p_reason));
$$;

create function public.set_personal_recurrence_due(p_request_id uuid,p_expected jsonb,p_review jsonb,p_key jsonb,p_mode text,p_due_minor jsonb,p_reason jsonb) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.s4a_execute('C06',p_request_id,p_expected,p_review,jsonb_build_object('p_key',p_key,'p_mode',p_mode,'p_due_minor',p_due_minor,'p_reason',p_reason));
$$;

create function public.waive_personal_recurrence_occurrence(p_request_id uuid,p_expected jsonb,p_review jsonb,p_key jsonb,p_reason jsonb,p_supplier_waiver_confirmed jsonb) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.s4a_execute('C07',p_request_id,p_expected,p_review,jsonb_build_object('p_key',p_key,'p_reason',p_reason,'p_supplier_waiver_confirmed',p_supplier_waiver_confirmed));
$$;

create function public.rebate_personal_recurrence_due(p_request_id uuid,p_expected jsonb,p_review jsonb,p_key jsonb,p_due_minor jsonb,p_reason jsonb,p_supplier_reduction_confirmed jsonb) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.s4a_execute('C08',p_request_id,p_expected,p_review,jsonb_build_object('p_key',p_key,'p_due_minor',p_due_minor,'p_reason',p_reason,'p_supplier_reduction_confirmed',p_supplier_reduction_confirmed));
$$;

create function public.reopen_personal_recurrence_occurrence(p_request_id uuid,p_expected jsonb,p_review jsonb,p_key jsonb,p_due jsonb,p_reason jsonb) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.s4a_execute('C09',p_request_id,p_expected,p_review,jsonb_build_object('p_key',p_key,'p_due',p_due,'p_reason',p_reason));
$$;

create function public.allocate_personal_recurrence_evidence(p_request_id uuid,p_expected jsonb,p_review jsonb,p_key jsonb,p_allocations jsonb,p_due_confirmation jsonb,p_override jsonb,p_accept_excess jsonb,p_reason jsonb) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.s4a_execute('C10',p_request_id,p_expected,p_review,jsonb_build_object('p_key',p_key,'p_allocations',p_allocations,'p_due_confirmation',p_due_confirmation,'p_override',p_override,'p_accept_excess',p_accept_excess,'p_reason',p_reason));
$$;

create function public.release_personal_recurrence_evidence(p_request_id uuid,p_expected jsonb,p_review jsonb,p_key jsonb,p_allocation_ids jsonb,p_reason jsonb) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.s4a_execute('C11',p_request_id,p_expected,p_review,jsonb_build_object('p_key',p_key,'p_allocation_ids',p_allocation_ids,'p_reason',p_reason));
$$;

create function public.rebind_personal_recurrence_evidence(p_request_id uuid,p_expected jsonb,p_review jsonb,p_key jsonb,p_previous_allocation_id uuid,p_replacement jsonb,p_override jsonb,p_reason jsonb) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.s4a_execute('C12',p_request_id,p_expected,p_review,jsonb_build_object('p_key',p_key,'p_previous_allocation_id',p_previous_allocation_id,'p_replacement',p_replacement,'p_override',p_override,'p_reason',p_reason));
$$;

create function public.close_personal_recurrence_by_refund(p_request_id uuid,p_expected jsonb,p_review jsonb,p_key jsonb,p_proofs jsonb,p_obligation_closed_confirmed jsonb,p_reason jsonb) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.s4a_execute('C13',p_request_id,p_expected,p_review,jsonb_build_object('p_key',p_key,'p_proofs',p_proofs,'p_obligation_closed_confirmed',p_obligation_closed_confirmed,'p_reason',p_reason));
$$;

create function public.revise_personal_recurrence_occurrence_terms(p_request_id uuid,p_expected jsonb,p_review jsonb,p_key jsonb,p_override jsonb,p_intent text,p_reason jsonb) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.s4a_execute('C14',p_request_id,p_expected,p_review,jsonb_build_object('p_key',p_key,'p_override',p_override,'p_intent',p_intent,'p_reason',p_reason));
$$;

do $$ declare r record;begin
 for r in select p.oid::regprocedure signature,n.nspname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname='private' and left(p.proname,4)='s4a_') or (n.nspname='public' and p.proname=any(array['preview_personal_recurrence_command','create_personal_recurrence','revise_personal_recurrence','replace_personal_recurrence_schedule','set_personal_recurrence_lifecycle','reschedule_personal_recurrence_occurrence','set_personal_recurrence_due','waive_personal_recurrence_occurrence','rebate_personal_recurrence_due','reopen_personal_recurrence_occurrence','allocate_personal_recurrence_evidence','release_personal_recurrence_evidence','rebind_personal_recurrence_evidence','close_personal_recurrence_by_refund','revise_personal_recurrence_occurrence_terms'])) loop
 execute format('revoke all on function %s from public,anon,authenticated,service_role',r.signature);
 if r.nspname='public' then execute format('grant execute on function %s to authenticated',r.signature);end if;
 end loop;
end $$;
