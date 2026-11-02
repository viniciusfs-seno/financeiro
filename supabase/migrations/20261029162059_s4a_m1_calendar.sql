create function private.s4a_filters(p jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare f jsonb:=jsonb_build_object('series_ids','[]'::jsonb,'direction',null,'medium',null,'intents',jsonb_build_array('active','paused','cancelled','waived'),'financial_state','all');a jsonb;
begin
 perform private.s4a_object(p,array['series_ids','direction','medium','intents','financial_state'],array[]::text[]);f:=f||p;
 if jsonb_typeof(f->'series_ids')<>'array' or jsonb_typeof(f->'intents')<>'array' or jsonb_array_length(f->'intents')=0
  or (f->'direction'<>'null'::jsonb and f->>'direction' not in('income','expense'))
  or (f->'medium'<>'null'::jsonb and f->>'medium' not in('bank','card')) or jsonb_typeof(f->'financial_state') is distinct from 'string'
  or f->>'financial_state' not in('all','pending') then raise exception 'S4_INVALID_INPUT' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(id) order by id),'[]') into a from(select distinct private.s4a_uuid(value) id from jsonb_array_elements(f->'series_ids')) x;f:=jsonb_set(f,'{series_ids}',a);
 if exists(select 1 from jsonb_array_elements(f->'intents') where jsonb_typeof(value)<>'string' or value#>>'{}' not in('active','paused','cancelled','waived')) then raise exception 'S4_INVALID_INPUT' using errcode='22023';end if;
 select jsonb_agg(value order by value) into a from(select distinct value from jsonb_array_elements(f->'intents')) x;return jsonb_set(f,'{intents}',a);
end $$;
create function private.s4a_matches(slot jsonb,f jsonb) returns boolean
language sql stable set search_path='' as $$
 select (f->>'direction' is null or slot->'conditions'->>'direction'=f->>'direction')
 and (f->>'medium' is null or slot->'conditions'->'payment'->>'medium'=f->>'medium') and f->'intents' @> jsonb_build_array(slot->'intent');
$$;
create function private.s4a_is_pending(slot jsonb,att jsonb) returns boolean
language sql stable set search_path='' as $$
 select (att->>'needs_review')::boolean or (slot->>'intent'='active' and att->>'state' in('pending','partial'));
$$;

-- Set-based expansion restricted by space/series/date BEFORE financial work.
create function private.s4a_calendar_universe(p_space uuid,lo date,hi date,f jsonb) returns table(slot jsonb)
language sql stable security definer set search_path='' as $$
 with bounds as materialized (
  select s.*,ser.revision series_revision,
   private.recurrence_slot_count(s.frequency,s.anchor_on,s.nominal_start,lo) first_n,
   least(coalesce(s.end_ordinal,9223372036854775807),private.recurrence_slot_count(s.frequency,s.anchor_on,s.nominal_start,hi)) last_n
  from public.recurrence_segments s join public.recurrence_series ser on ser.space_id=s.space_id and ser.id=s.series_id
  where s.space_id=p_space and s.nominal_start<hi and (s.nominal_end is null or s.nominal_end>lo)
   and (jsonb_array_length(f->'series_ids')=0 or f->'series_ids' @> jsonb_build_array(s.series_id))
 ), virtual as (
  select jsonb_build_object('key',jsonb_build_object('series_id',s.series_id,'segment_id',s.id,'ordinal',g.n::text),
   'occurrence_id',null,'row',null,'applied_version_id',v.id,'nominal_on',dt.on_date,'adjusted_on',dt.on_date,
   'intent',case when s.paused_ordinals @> g.n then 'paused' else 'active' end,'conditions',private.s4a_conditions(to_jsonb(v)),
   'due',jsonb_build_object('mode','unknown','amount_minor',null),'revision','0','series_revision',s.series_revision::text,'closure_event_id',null,'last_event_id',null) slot
  from bounds s cross join lateral generate_series(s.first_n,s.last_n-1) g(n)
  join public.recurrence_version_ranges r on r.space_id=p_space and r.segment_id=s.id and r.from_ordinal<=g.n and (r.until_ordinal is null or g.n<r.until_ordinal)
  join public.recurrence_versions v on v.space_id=p_space and v.id=r.version_id
  cross join lateral (select private.recurrence_slot_date(s.frequency,s.anchor_on,s.nominal_start,s.initial_ends_before,g.n) on_date) dt
  where not exists(select 1 from public.recurrence_occurrences o where o.space_id=p_space and o.series_id=s.series_id and o.segment_id=s.id and o.ordinal=g.n)
 ), protected as (
  select jsonb_build_object('key',jsonb_build_object('series_id',o.series_id,'segment_id',o.segment_id,'ordinal',o.ordinal::text),
   'occurrence_id',o.id,'row',null,'applied_version_id',v.id,'nominal_on',o.nominal_on,'adjusted_on',o.adjusted_on,'intent',o.intent,
   'conditions',private.s4a_conditions(to_jsonb(v),o.overrides),'due',jsonb_build_object('mode',o.due_mode,'amount_minor',o.due_minor::text),
   'revision',o.revision::text,'series_revision',s.revision::text,'closure_event_id',o.closure_event_id,'last_event_id',o.last_event_id) slot
  from public.recurrence_occurrences o join public.recurrence_versions v on v.space_id=o.space_id and v.id=o.applied_version_id
  join public.recurrence_series s on s.space_id=o.space_id and s.id=o.series_id
  where o.space_id=p_space and o.adjusted_on>=lo and o.adjusted_on<hi
   and (jsonb_array_length(f->'series_ids')=0 or f->'series_ids' @> jsonb_build_array(o.series_id))
 ) select x.slot from (select * from virtual union all select * from protected) x where private.s4a_matches(x.slot,f);
$$;
create function private.s4a_virtual_attendance(slot jsonb) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('medium',slot->'conditions'->'payment'->>'medium','gross_effective_minor','0',
  'net_card_consumption_minor',case when slot->'conditions'->'payment'->>'medium'='card' then '0' else null end,
  'confirmed_remaining_minor',null,'estimated_remaining_minor',slot->'conditions'->'forecast'->'amount_minor',
  'excess_minor',null,'needs_review',false,'reasons','[]'::jsonb,'state','pending','closure_valid',false,'evidence','[]'::jsonb,'allocation_ids','[]'::jsonb,
  'invalid_allocation_ids','[]'::jsonb,'evidence_meaning',case when slot->'conditions'->'payment'->>'medium'='card' then 'card_consumption_not_bank_settlement' else 'bank_movement' end);
$$;

-- Arithmetic witness for unmaterialized overdue slots, not enumeration since
-- 1900. A negative answer additionally checks EVERY pertinent protected slot.
create function private.s4a_overdue_outside(p_space uuid,lo date,hi date,day date,cut date,f jsonb) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare s public.recurrence_segments;r record;start_n bigint;end_n bigint;window_lo bigint;window_hi bigint;remaining int8multirange;protected int8multirange;
 o public.recurrence_occurrences;slot jsonb;att jsonb;terms jsonb;
begin
 if f->'intents' @> '["active"]'::jsonb then
  for s in select * from public.recurrence_segments where space_id=p_space and (jsonb_array_length(f->'series_ids')=0 or f->'series_ids' @> jsonb_build_array(series_id)) loop
   end_n:=least(coalesce(s.end_ordinal,9223372036854775807),private.recurrence_slot_count(s.frequency,s.anchor_on,s.nominal_start,day));
   if end_n<=0 then continue;end if;
   window_lo:=private.recurrence_slot_count(s.frequency,s.anchor_on,s.nominal_start,lo);
   window_hi:=private.recurrence_slot_count(s.frequency,s.anchor_on,s.nominal_start,hi);
   select coalesce(range_agg(int8range(ordinal,ordinal+1,'[)')),'{}'::int8multirange) into protected from public.recurrence_occurrences where space_id=p_space and segment_id=s.id and ordinal<end_n;
   for r in select vr.*,to_jsonb(v) terms from public.recurrence_version_ranges vr join public.recurrence_versions v on v.space_id=vr.space_id and v.id=vr.version_id
    where vr.space_id=p_space and vr.segment_id=s.id and vr.from_ordinal<end_n loop
    terms:=private.s4a_conditions(r.terms);
    if (f->>'direction' is not null and f->>'direction'<>terms->>'direction') or (f->>'medium' is not null and f->>'medium'<>terms->'payment'->>'medium') then continue;end if;
    start_n:=r.from_ordinal;
    remaining:=int8multirange(int8range(start_n,least(end_n,coalesce(r.until_ordinal,end_n)),'[)'))-s.paused_ordinals-protected-int8multirange(int8range(window_lo,window_hi,'[)'));
    if remaining<>'{}'::int8multirange then return true;end if;
   end loop;
  end loop;
 end if;
 for o in select * from public.recurrence_occurrences where space_id=p_space and adjusted_on<day and not(adjusted_on>=lo and adjusted_on<hi)
  and (jsonb_array_length(f->'series_ids')=0 or f->'series_ids' @> jsonb_build_array(series_id)) loop
  slot:=private.s4a_slot(p_space,jsonb_build_object('series_id',o.series_id,'segment_id',o.segment_id,'ordinal',o.ordinal::text));
  if private.s4a_matches(slot,f) then att:=private.s4a_attendance(p_space,slot,cut);if private.s4a_is_pending(slot,att) then return true;end if;end if;
 end loop;
 return false;
end $$;

create function public.get_personal_recurrence_calendar(p_range jsonb,p_cutoff jsonb,p_filters jsonb,p_cursor jsonb,p_page_size integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();ctx jsonb:=private.s4a_context(sid);day date:=(ctx->>'financial_day')::date;
 cut date:=case when p_cutoff is null or p_cutoff='null'::jsonb then day else private.s4a_date(p_cutoff) end;lo date;hi date;max_hi date;f jsonb:=private.s4a_filters(p_filters);n integer:=private.s4a_page_size(p_page_size);
 item jsonb;items jsonb;eligible jsonb;
 deps jsonb:='[]'::jsonb;digest text;rev text;after_key jsonb;cursor jsonb;more boolean;overdue boolean;scope jsonb;candidate_count integer:=0;
begin
 if p_range is null then lo:=day;begin hi:=day+90;exception when datetime_field_overflow then raise exception 'S4_RANGE_INVALID' using errcode='22023';end;
 else perform private.s4a_object(p_range,array['from','to']);lo:=private.s4a_date(p_range->'from');hi:=private.s4a_date(p_range->'to');end if;
 begin max_hi:=(lo+interval '12 months')::date;exception when datetime_field_overflow then max_hi:=date '9999-12-31';end;
 if hi<=lo or hi>max_hi or hi>date '9999-12-31' or lo<date '1900-01-01' or cut<date '1900-01-01' or cut>day then raise exception 'S4_RANGE_INVALID' using errcode='22023';end if;
 if exists(select 1 from jsonb_array_elements(f->'series_ids') x where not exists(select 1 from public.recurrence_series where space_id=sid and id=(x#>>'{}')::uuid)) then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
 select coalesce((select revision::text from public.recurrence_space_heads where space_id=sid),'0') into rev;
 -- U is resolved before financial filtering/keyset. F06 suppresses its nominal
 -- virtual K even when the exception moved OUTSIDE the requested interval.
 with universe as materialized (select * from private.s4a_calendar_universe(sid,lo,hi,f) limit 50001),
 evaluated as materialized (select slot,case when slot->>'occurrence_id' is null then private.s4a_virtual_attendance(slot) else private.s4a_attendance(sid,slot,cut) end att from universe)
 select coalesce(jsonb_agg((slot-array['row'])||jsonb_build_object('attendance',att) order by slot->>'adjusted_on',slot->'key'->>'series_id',slot->'key'->>'segment_id',(slot->'key'->>'ordinal')::bigint)
  filter(where f->>'financial_state'='all' or private.s4a_is_pending(slot,att)),'[]'),
  coalesce(jsonb_agg(jsonb_build_object('key',slot->'key','evidence',att->'evidence','closure',slot->'closure_event_id') order by slot->'key'->>'series_id',slot->'key'->>'segment_id',(slot->'key'->>'ordinal')::bigint),'[]'),count(*)
 into eligible,deps,candidate_count from evaluated;
 if candidate_count>50000 then raise exception 'S4_EVALUATION_BUDGET_EXCEEDED' using errcode='57014';end if;
 digest:=case when f->>'financial_state'='pending' then encode(sha256(convert_to(deps::text,'UTF8')),'hex') else null end;
 scope:=jsonb_build_object('range',jsonb_build_object('from',lo,'to',hi),'cutoff',cut,'filters',f);
 if p_cursor is not null then
  perform private.s4a_object(p_cursor,array['version','query','context','space_revision','scope','financial_dependency_digest','after']);
  if p_cursor-array['after'] is distinct from jsonb_build_object('version','1','query','Q03','context',ctx,'space_revision',rev,'scope',scope,'financial_dependency_digest',digest) then raise exception 'S4_CURSOR_CONFLICT' using errcode='55000';end if;
  after_key:=p_cursor->'after';perform private.s4a_object(after_key,array['adjusted_on','key']);
  if not exists(select 1 from jsonb_array_elements(eligible) x where x->'key'=after_key->'key' and x->'adjusted_on'=after_key->'adjusted_on') then raise exception 'S4_CURSOR_CONFLICT' using errcode='55000';end if;
 end if;
 with selected as(select value v from jsonb_array_elements(eligible) where after_key is null or
  (value->>'adjusted_on',value->'key'->>'series_id',value->'key'->>'segment_id',(value->'key'->>'ordinal')::bigint)>
  (after_key->>'adjusted_on',after_key->'key'->>'series_id',after_key->'key'->>'segment_id',(after_key->'key'->>'ordinal')::bigint)
  order by value->>'adjusted_on',value->'key'->>'series_id',value->'key'->>'segment_id',(value->'key'->>'ordinal')::bigint limit n+1),
 page as(select * from selected order by v->>'adjusted_on',v->'key'->>'series_id',v->'key'->>'segment_id',(v->'key'->>'ordinal')::bigint limit n)
 select coalesce(jsonb_agg(v||jsonb_build_object('configuration',private.s4a_configuration(sid,v->'conditions'))
  order by v->>'adjusted_on',v->'key'->>'series_id',v->'key'->>'segment_id',(v->'key'->>'ordinal')::bigint),'[]'),(select count(*)>n from selected) into items,more from page;
 if more then item:=items->(jsonb_array_length(items)-1);cursor:=jsonb_build_object('version','1','query','Q03','context',ctx,'space_revision',rev,'scope',scope,'financial_dependency_digest',digest,'after',jsonb_build_object('adjusted_on',item->'adjusted_on','key',item->'key'));end if;
 overdue:=private.s4a_overdue_outside(sid,lo,hi,day,cut,f);
 return jsonb_build_object('version','1','context',ctx||jsonb_build_object('cutoff',cut,'recomposed',true),'range',scope->'range','ordering','adjusted_on,series_id,segment_id,ordinal',
  'space_revision',rev,'financial_dependency_digest',digest,'items',items,'next_cursor',cursor,
  'coverage',jsonb_build_object('interval_evaluation','complete','page',jsonb_build_object('complete',true,'returned_count',jsonb_array_length(items),'has_more',more),
   'overdue_outside',jsonb_build_object('exists',overdue,'context',ctx,'access','explicit_range')));
end $$;

revoke all on function private.s4a_filters(jsonb),private.s4a_matches(jsonb,jsonb),private.s4a_is_pending(jsonb,jsonb),private.s4a_overdue_outside(uuid,date,date,date,date,jsonb) from public,anon,authenticated,service_role;
revoke all on function private.s4a_calendar_universe(uuid,date,date,jsonb),private.s4a_virtual_attendance(jsonb) from public,anon,authenticated,service_role;
revoke all on function public.get_personal_recurrence_calendar(jsonb,jsonb,jsonb,jsonb,integer) from public,anon,authenticated,service_role;
grant execute on function public.get_personal_recurrence_calendar(jsonb,jsonb,jsonb,jsonb,integer) to authenticated;
