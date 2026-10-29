-- Exact write plans are private infrastructure, NOT a business-command API.
-- T3 must construct plans only after authorization/CAS/financial closure L00-L09.
-- Civil arithmetic shared by physical guards. Bounds are checked before date
-- construction; no enumeration from the anchor and no clock/timezone input.
create function private.recurrence_grid_offset(p_frequency text,p_anchor date,p_date date) returns bigint
language plpgsql immutable set search_path='' as $$
declare k bigint; candidate date; y integer; m integer; d integer;
begin
 if p_frequency='weekly' then return ceil((p_date-p_anchor)::numeric/7)::bigint; end if;
 if p_frequency not in('monthly','yearly') then raise exception 'RECURRENCE_CALENDAR_INVALID' using errcode='23514'; end if;
 y:=extract(year from p_date); m:=case when p_frequency='monthly' then extract(month from p_date) else extract(month from p_anchor) end;
 k:=case when p_frequency='monthly' then (y-extract(year from p_anchor))::bigint*12+m-extract(month from p_anchor)
    else y-extract(year from p_anchor) end;
 d:=least(extract(day from p_anchor)::integer,extract(day from (make_date(y,m,1)+interval '1 month - 1 day'))::integer);
 candidate:=make_date(y,m,d);
 if candidate<p_date then k:=k+1; end if; return k;
end $$;
create function private.recurrence_slot_count(p_frequency text,p_anchor date,p_start date,p_until date) returns bigint
language plpgsql immutable set search_path='' as $$
declare first_k bigint; last_k bigint;
begin
 first_k:=private.recurrence_grid_offset(p_frequency,p_anchor,p_start);
 if p_until is not null then return greatest(0,private.recurrence_grid_offset(p_frequency,p_anchor,p_until)-first_k); end if;
 last_k:=case p_frequency when 'weekly' then floor((date '9999-12-31'-p_anchor)::numeric/7)::bigint
   when 'monthly' then (9999-extract(year from p_anchor))::bigint*12+12-extract(month from p_anchor)
   when 'yearly' then 9999-extract(year from p_anchor) end;
 return greatest(0,last_k-first_k+1);
end $$;
create function private.recurrence_slot_date(p_frequency text,p_anchor date,p_start date,p_until date,p_ordinal bigint) returns date
language plpgsql immutable set search_path='' as $$
declare k bigint; month_index bigint; y integer; m integer; d integer;
begin
 if p_ordinal is null or p_ordinal<0 or p_anchor is null or p_start is null
  or p_anchor not between date '1900-01-01' and date '9999-12-31'
  or p_start not between date '1900-01-01' and date '9999-12-31'
  or (p_until is not null and (p_until<=p_start or p_until>date '9999-12-31')) then
   raise exception 'RECURRENCE_CALENDAR_INVALID' using errcode='23514'; end if;
 if p_ordinal>=private.recurrence_slot_count(p_frequency,p_anchor,p_start,p_until) then return null; end if;
 k:=private.recurrence_grid_offset(p_frequency,p_anchor,p_start)+p_ordinal;
 if p_frequency='weekly' then return p_anchor+(k*7)::integer; end if;
 month_index:=extract(year from p_anchor)::bigint*12+extract(month from p_anchor)::bigint-1
   +k*(case when p_frequency='yearly' then 12 else 1 end);
 y:=(month_index/12)::integer; m:=(month_index%12+1)::integer;
 d:=least(extract(day from p_anchor)::integer,extract(day from (make_date(y,m,1)+interval '1 month - 1 day'))::integer);
 return make_date(y,m,d);
end $$;

-- Validate effective conditions, including optional JSON overrides, without
-- inventing activation/eligibility rules or rejecting archived references.
create function private.require_recurrence_terms(p jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 if jsonb_typeof(p->'name') is distinct from 'string' or p->>'name'<>btrim(p->>'name')
  or char_length(p->>'name') not between 1 and 100
  or jsonb_typeof(p->'direction') is distinct from 'string' or p->>'direction' not in('income','expense')
  or jsonb_typeof(p->'nature') is distinct from 'string' or p->>'nature' not in('recurring_bill','subscription')
  or jsonb_typeof(p->'medium') is distinct from 'string' or p->>'medium' not in('bank','card')
  or jsonb_typeof(p->'value_mode') is distinct from 'string' or p->>'value_mode' not in('fixed','estimated','unknown')
  or (p->>'value_mode'='unknown' and p->'forecast_minor'<>'null'::jsonb)
  -- A typed SQL bigint becomes JSON number in a row image; a stored override
  -- carries canonical Money text. Both are checked exactly, never via float.
  or (p->>'value_mode'<>'unknown' and (jsonb_typeof(p->'forecast_minor') not in('number','string')
    or p->>'forecast_minor' !~ '^(0|[1-9][0-9]*)$'))
  or (p->>'medium'='card' and (p->>'direction'<>'expense' or p->'expected_account_id'<>'null'::jsonb))
  or (p->>'medium'='bank' and p->'expected_card_id'<>'null'::jsonb) then
   raise exception 'RECURRENCE_TERMS_INVALID' using errcode='23514'; end if;
 if p->>'value_mode'<>'unknown' and (p->>'forecast_minor')::numeric not between 0 and 900000000000000 then
  raise exception 'RECURRENCE_TERMS_INVALID' using errcode='23514'; end if;
 if (p->'expected_account_id'<>'null'::jsonb and not exists(select 1 from public.accounts a
    where a.space_id=(p->>'space_id')::uuid and a.id::text=p->>'expected_account_id' and a.kind='asset'))
  or (p->'expected_card_id'<>'null'::jsonb and not exists(select 1 from public.credit_cards c
    where c.space_id=(p->>'space_id')::uuid and c.id::text=p->>'expected_card_id'))
  or (p->'category_id'<>'null'::jsonb and not exists(select 1 from public.categories c
    where c.space_id=(p->>'space_id')::uuid and c.id::text=p->>'category_id' and c.kind=p->>'direction')) then
  raise exception 'RECURRENCE_TERMS_INVALID' using errcode='23514'; end if;
end $$;

create function private.recurrence_key(p_table text,p_row jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare result jsonb; begin
 if p_table not in('recurrence_space_heads','recurrence_series','recurrence_versions','recurrence_segments',
 'recurrence_version_ranges','recurrence_occurrences','recurrence_events','recurrence_origins','recurrence_allocations',
 'recurrence_allocation_releases','recurrence_refund_proofs','recurrence_operation_receipts') then
  raise exception 'RECURRENCE_PLAN_INVALID' using errcode='23514'; end if;
 select jsonb_object_agg(a.attname,p_row->a.attname) into result
 from pg_catalog.pg_index i join pg_catalog.pg_attribute a on a.attrelid=i.indrelid and a.attnum=any(i.indkey)
 where i.indrelid=pg_catalog.to_regclass('public.'||p_table) and i.indisprimary;
 return result;
end $$;

-- Indexed primary-key lookup; no per-row full-table JSON scans. Only whitelisted
-- identifiers from recurrence_key and the installation catalog enter dynamic SQL.
create function private.recurrence_image(p_table text,p_key jsonb,p_lock boolean default false) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare predicate text; result jsonb; begin
 if private.recurrence_key(p_table,p_key) is distinct from p_key or exists(
  select 1 from jsonb_each(p_key) e where e.value='null'::jsonb) then
  raise exception 'RECURRENCE_PLAN_INVALID' using errcode='23514'; end if;
 select string_agg(format('t.%I=($1->>%L)::%s',a.attname,a.attname,pg_catalog.format_type(a.atttypid,a.atttypmod)),' and ' order by a.attnum)
 into predicate from pg_catalog.pg_index i join pg_catalog.pg_attribute a on a.attrelid=i.indrelid and a.attnum=any(i.indkey)
 where i.indrelid=pg_catalog.to_regclass('public.'||p_table) and i.indisprimary;
 execute format('select to_jsonb(t) from public.%I t where %s%s',p_table,predicate,case when p_lock then ' for update' else '' end)
 into result using p_key;
 return result;
end $$;

create function private.guard_recurrence_manifest() returns trigger
language plpgsql security definer set search_path='' as $$
declare item jsonb; image jsonb; normalized jsonb; seen text[]:='{}'; token text;
begin
 if tg_op<>'INSERT' then raise exception 'RECURRENCE_IMMUTABLE' using errcode='23514'; end if;
 if new.transaction_id<>pg_current_xact_id() or new.actor_id is distinct from auth.uid()
 or current_setting('transaction_isolation')<>'read committed'
 or not exists(select 1 from public.financial_spaces where id=new.space_id and owner_user_id=new.actor_id) then
  raise exception 'RECURRENCE_PLAN_INVALID' using errcode='23514'; end if;
 -- Only S4's own mutex. No late acquisition of old financial locks here.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s4a:space:'||new.space_id::text,0));
 for item in select value from jsonb_array_elements(new.write_plan) order by value->>'table', (value->'key')::text loop
  if jsonb_typeof(item)<>'object' or (item-array['table','key','before','after'])<>'{}'::jsonb
   or not item ?& array['table','key','before','after'] or jsonb_typeof(item->'table')<>'string'
   or jsonb_typeof(item->'key')<>'object' or item->'key'->>'space_id' is distinct from new.space_id::text
   or (item->'before'='null'::jsonb and item->'after'='null'::jsonb)
   or item->'before'=item->'after' then raise exception 'RECURRENCE_PLAN_INVALID' using errcode='23514'; end if;
  token:=(item->>'table')||':'||(item->'key')::text;
  if token=any(seen) then raise exception 'RECURRENCE_PLAN_INVALID' using errcode='23514'; end if;
  seen:=array_append(seen,token);
  image:=private.recurrence_image(item->>'table',item->'key',true);
  if image is distinct from nullif(item->'before','null'::jsonb) then
   raise exception 'RECURRENCE_REVISION_CONFLICT' using errcode='40001'; end if;
  for image in select value from jsonb_array_elements(jsonb_build_array(item->'before',item->'after')) where value<>'null'::jsonb loop
   if jsonb_typeof(image)<>'object' or private.recurrence_key(item->>'table',image) is distinct from item->'key' then
    raise exception 'RECURRENCE_PLAN_INVALID' using errcode='23514'; end if;
   execute format('select to_jsonb(jsonb_populate_record(null::public.%I,$1))',item->>'table') into normalized using image;
   if normalized is distinct from image then raise exception 'RECURRENCE_PLAN_INVALID' using errcode='23514'; end if;
  end loop;
 end loop;
 return new;
end $$;

create function private.guard_recurrence_row() returns trigger
language plpgsql security definer set search_path='' as $$
declare b jsonb; a jsonb; k jsonb; m private.recurrence_operation_manifests; item jsonb; operation uuid;
begin
 if tg_op='TRUNCATE' then raise exception 'RECURRENCE_IMMUTABLE' using errcode='23514'; end if;
 if tg_op<>'INSERT' and tg_table_name in('recurrence_versions','recurrence_events','recurrence_allocations',
 'recurrence_allocation_releases','recurrence_refund_proofs','recurrence_operation_receipts') then
  raise exception 'RECURRENCE_IMMUTABLE' using errcode='23514'; end if;
 if tg_op='DELETE' and tg_table_name<>'recurrence_version_ranges' then
  raise exception 'RECURRENCE_IMMUTABLE' using errcode='23514'; end if;
 if tg_op<>'INSERT' then b:=to_jsonb(old); end if;
 if tg_op<>'DELETE' then a:=to_jsonb(new); end if;
 k:=private.recurrence_key(tg_table_name,coalesce(a,b));
 select * into m from private.recurrence_operation_manifests
 where space_id=(k->>'space_id')::uuid and transaction_id=pg_current_xact_id();
 if not found then raise exception 'RECURRENCE_PLAN_REQUIRED' using errcode='23514'; end if;
 select value into item from jsonb_array_elements(m.write_plan) where value->>'table'=tg_table_name and value->'key'=k;
 if not found or nullif(item->'before','null'::jsonb) is distinct from b or nullif(item->'after','null'::jsonb) is distinct from a then
  raise exception 'RECURRENCE_WRITE_NOT_PLANNED' using errcode='23514'; end if;
 if a is not null then
  operation:=coalesce(a->>'last_operation_id',a->>'operation_id',a->>'request_id')::uuid;
  if operation is distinct from m.request_id or (a ? 'created_by' and a->>'created_by' is distinct from m.actor_id::text) then
   raise exception 'RECURRENCE_PLAN_INVALID' using errcode='23514'; end if;
  if tg_op='INSERT' and a ? 'created_operation_id' and a->>'created_operation_id' is distinct from m.request_id::text then
   raise exception 'RECURRENCE_PLAN_INVALID' using errcode='23514'; end if;
  if tg_op='INSERT' and a ? 'created_at' and (a->>'created_at')::timestamptz is distinct from m.created_at then
   raise exception 'RECURRENCE_PLAN_INVALID' using errcode='23514'; end if;
 end if;
 if tg_op='UPDATE' then
  if private.recurrence_key(tg_table_name,b) is distinct from k
   or (a ? 'revision' and (a->>'revision')::numeric<>(b->>'revision')::numeric+1) then
   raise exception 'RECURRENCE_REVISION_CONFLICT' using errcode='23514'; end if;
  if tg_table_name='recurrence_series' and a-array['revision','lifecycle','last_operation_id','last_event_id']
    is distinct from b-array['revision','lifecycle','last_operation_id','last_event_id']
   or tg_table_name='recurrence_segments' and a-array['revision','nominal_end','end_ordinal','paused_ordinals','last_operation_id']
    is distinct from b-array['revision','nominal_end','end_ordinal','paused_ordinals','last_operation_id']
   or tg_table_name='recurrence_occurrences' and a-array['revision','adjusted_on','intent','due_mode','due_minor','overrides','closure_event_id','last_event_id','last_operation_id']
    is distinct from b-array['revision','adjusted_on','intent','due_mode','due_minor','overrides','closure_event_id','last_event_id','last_operation_id']
   or tg_table_name='recurrence_origins' and a-array['revision','current_allocation_id','last_operation_id']
    is distinct from b-array['revision','current_allocation_id','last_operation_id'] then
   raise exception 'RECURRENCE_IMMUTABLE' using errcode='23514'; end if;
 elsif tg_op='INSERT' and a ? 'revision' and a->>'revision'<>'1' then
  raise exception 'RECURRENCE_REVISION_CONFLICT' using errcode='23514';
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;

create function private.require_recurrence_integrity() returns trigger
language plpgsql security definer set search_path='' as $$
declare item jsonb; image jsonb; receipt public.recurrence_operation_receipts;
 ev public.recurrence_events; expected_before jsonb:='{}'; expected_after jsonb:='{}'; token text; r record;
begin
 if new.transaction_id<>pg_current_xact_id() then raise exception 'RECURRENCE_PLAN_INVALID' using errcode='23514'; end if;
 for item in select value from jsonb_array_elements(new.write_plan) loop
  image:=private.recurrence_image(item->>'table',item->'key');
  if image is distinct from nullif(item->'after','null'::jsonb) then
   raise exception 'RECURRENCE_INCOMPLETE_WRITE_SET' using errcode='23514'; end if;
  if item->>'table' not in('recurrence_events','recurrence_operation_receipts') then
   token:=(item->>'table')||':'||(item->'key')::text;
   expected_before:=expected_before||jsonb_build_object(token,item->'before');
   expected_after:=expected_after||jsonb_build_object(token,item->'after');
  end if;
 end loop;
 select * into receipt from public.recurrence_operation_receipts where space_id=new.space_id and request_id=new.request_id;
 if not found or receipt.command<>new.command or receipt.request_payload<>new.canonical_request
  or receipt.result<>new.expected_receipt or receipt.created_by<>new.actor_id or receipt.created_at<>new.created_at then
  raise exception 'RECURRENCE_RECEIPT_MISMATCH' using errcode='23514'; end if;
 if (select count(*) from public.recurrence_events where space_id=new.space_id and operation_id=new.request_id)<>1 then
  raise exception 'RECURRENCE_EVENT_MISMATCH' using errcode='23514'; end if;
 select * into strict ev from public.recurrence_events where space_id=new.space_id and operation_id=new.request_id;
 if (new.command in('C01','C02','C03','C04')) is distinct from (ev.scope='series') then
  raise exception 'RECURRENCE_EVENT_MISMATCH' using errcode='23514'; end if;
 -- One series per operation; a matching generic manifest cannot authorize
 -- unrelated projections without their own event/revision trail.
 for item in select value from jsonb_array_elements(new.write_plan) loop
  image:=coalesce(nullif(item->'after','null'::jsonb),nullif(item->'before','null'::jsonb));
  if (item->>'table'='recurrence_series' and image->>'id'<>ev.series_id::text)
   or (item->>'table'='recurrence_occurrences' and (ev.scope<>'occurrence' or image->>'id'<>ev.occurrence_id::text))
   or (image ? 'series_id' and image->>'series_id'<>ev.series_id::text)
   or (image ? 'occurrence_id' and image->>'occurrence_id' is not null and
     (ev.scope<>'occurrence' or image->>'occurrence_id'<>ev.occurrence_id::text)) then
   raise exception 'RECURRENCE_EVENT_MISMATCH' using errcode='23514'; end if;
  if item->>'table'='recurrence_occurrences' then
   if image->>'intent'='waived' and (item->'before'='null'::jsonb or item->'before'->>'intent' is distinct from 'waived')
     and ev.event_type<>'waived' then raise exception 'RECURRENCE_EVENT_MISMATCH' using errcode='23514'; end if;
   if item->'before'->>'intent'='waived' and image->>'intent'<>'waived' and ev.event_type not in('reopened_unknown','reopened_confirmed') then
    raise exception 'RECURRENCE_EVENT_MISMATCH' using errcode='23514'; end if;
   if ev.event_type='waived' and (image->>'intent'<>'waived' or image->>'due_mode'<>'unknown')
    or ev.event_type='reopened_unknown' and (image->>'intent'<>'active' or image->>'due_mode'<>'unknown')
    or ev.event_type='reopened_confirmed' and (image->>'intent'<>'active' or image->>'due_mode'<>'confirmed')
    or ev.event_type in('due_confirmed','due_revised','rebated') and image->>'due_mode'<>'confirmed' then
    raise exception 'RECURRENCE_EVENT_MISMATCH' using errcode='23514'; end if;
   if image->>'closure_event_id' is not null and (item->'before'='null'::jsonb
      or item->'before'->>'closure_event_id' is distinct from image->>'closure_event_id')
     and (ev.event_type<>'refund_closed' or image->>'closure_event_id'<>ev.id::text) then
    raise exception 'RECURRENCE_EVENT_MISMATCH' using errcode='23514'; end if;
  end if;
 end loop;
 if ev.created_by<>new.actor_id or ev.created_at<>new.created_at or ev.before_data<>expected_before or ev.after_data<>expected_after
 or not exists(select 1 from public.recurrence_series s where s.space_id=ev.space_id and s.id=ev.series_id
  and s.revision=ev.series_revision and s.last_event_id=ev.id and s.last_operation_id=new.request_id)
 or not exists(select 1 from public.recurrence_space_heads h where h.space_id=new.space_id and h.last_operation_id=new.request_id)
 or (ev.scope='occurrence' and not exists(select 1 from public.recurrence_occurrences o where o.space_id=ev.space_id and o.id=ev.occurrence_id
  and o.revision=ev.entity_revision and o.last_event_id=ev.id and o.last_operation_id=new.request_id)) then
  raise exception 'RECURRENCE_EVENT_MISMATCH' using errcode='23514'; end if;
 if not (case new.command
  when 'C01' then ev.event_type='series_created' when 'C02' then ev.event_type='terms_revised'
  when 'C03' then ev.event_type='schedule_replaced' when 'C04' then ev.event_type in('lifecycle_paused','lifecycle_resumed','lifecycle_cancelled')
  when 'C05' then ev.event_type='occurrence_rescheduled' when 'C06' then ev.event_type in('due_confirmed','due_revised')
  when 'C07' then ev.event_type='waived' when 'C08' then ev.event_type='rebated'
  when 'C09' then ev.event_type in('reopened_unknown','reopened_confirmed') when 'C10' then ev.event_type='evidence_allocated'
  when 'C11' then ev.event_type='evidence_released' when 'C12' then ev.event_type='evidence_rebound'
  when 'C13' then ev.event_type='refund_closed' when 'C14' then ev.event_type='occurrence_terms_revised' else false end) then
  raise exception 'RECURRENCE_EVENT_MISMATCH' using errcode='23514'; end if;
 -- Structural set checks are restricted to affected series/origins, never a
 -- financial cache and never permanent validation of past effectiveness.
 if exists(select 1 from public.recurrence_versions v join public.recurrence_versions first_v
  on first_v.space_id=v.space_id and first_v.series_id=v.series_id and first_v.series_revision=1
  where v.space_id=ev.space_id and v.series_id=ev.series_id and v.direction<>first_v.direction)
 or not exists(select 1 from public.recurrence_versions where space_id=ev.space_id and series_id=ev.series_id and series_revision=1) then
  raise exception 'RECURRENCE_DIRECTION_IMMUTABLE' using errcode='23514'; end if;
 for r in select v.* from public.recurrence_versions v where v.space_id=ev.space_id and v.series_id=ev.series_id loop
  if r.operation_id=new.request_id and r.series_revision<>ev.series_revision then
   raise exception 'RECURRENCE_EVENT_MISMATCH' using errcode='23514'; end if;
  perform private.require_recurrence_terms(to_jsonb(r));
 end loop;
 if not exists(select 1 from public.recurrence_segments where space_id=ev.space_id and series_id=ev.series_id) then
  raise exception 'RECURRENCE_CALENDAR_INVALID' using errcode='23514'; end if;
 for r in select s.* from public.recurrence_segments s where s.space_id=ev.space_id and s.series_id=ev.series_id loop
  if (r.nominal_end is null and r.end_ordinal is not null)
   or (r.nominal_end is not null and r.end_ordinal is distinct from private.recurrence_slot_count(r.frequency,r.anchor_on,r.nominal_start,r.nominal_end))
   or exists(select 1 from unnest(r.paused_ordinals) p where lower_inf(p) or upper_inf(p) or lower(p)<0
     or upper(p)>private.recurrence_slot_count(r.frequency,r.anchor_on,r.nominal_start,r.initial_ends_before)) then
   raise exception 'RECURRENCE_CALENDAR_INVALID' using errcode='23514'; end if;
 end loop;
 if exists(select 1 from public.recurrence_segments a join public.recurrence_segments b
  on a.space_id=b.space_id and a.series_id=b.series_id and a.id<b.id
  where a.space_id=ev.space_id and a.series_id=ev.series_id and
   daterange(a.nominal_start,a.nominal_end,'[)') && daterange(b.nominal_start,b.nominal_end,'[)'))
 or exists(select 1 from public.recurrence_occurrences o join public.recurrence_segments s
  on s.space_id=o.space_id and s.series_id=o.series_id and s.id<>o.segment_id
  where o.space_id=ev.space_id and o.series_id=ev.series_id and o.nominal_on>=s.nominal_start
    and (s.nominal_end is null or o.nominal_on<s.nominal_end)) then
  raise exception 'RECURRENCE_CALENDAR_INVALID' using errcode='23514'; end if;
 for r in select o.*,to_jsonb(v)||o.overrides effective_terms from public.recurrence_occurrences o
  join public.recurrence_versions v on v.space_id=o.space_id and v.id=o.applied_version_id
  where o.space_id=ev.space_id and o.series_id=ev.series_id loop
  if r.nominal_on is distinct from (select private.recurrence_slot_date(s.frequency,s.anchor_on,s.nominal_start,s.initial_ends_before,r.ordinal)
    from public.recurrence_segments s where s.space_id=r.space_id and s.id=r.segment_id) then
   raise exception 'RECURRENCE_CALENDAR_INVALID' using errcode='23514'; end if;
  if r.overrides ? 'forecast_minor' and r.overrides->'forecast_minor'<>'null'::jsonb
   and jsonb_typeof(r.overrides->'forecast_minor') is distinct from 'string' then
   raise exception 'RECURRENCE_TERMS_INVALID' using errcode='23514'; end if;
  perform private.require_recurrence_terms(r.effective_terms);
  -- Applied conditions are frozen only AFTER a valid first materialization.
  -- Existing protected slots may legitimately retain a superseded range.
  if exists(select 1 from jsonb_array_elements(new.write_plan) p
      where p->>'table'='recurrence_occurrences' and p->'key'->>'id'=r.id::text and p->'before'='null'::jsonb)
    and not exists(select 1 from public.recurrence_version_ranges v
      where v.space_id=r.space_id and v.segment_id=r.segment_id and v.version_id=r.applied_version_id
        and v.from_ordinal<=r.ordinal and (v.until_ordinal is null or r.ordinal<v.until_ordinal)) then
   raise exception 'RECURRENCE_APPLIED_VERSION_INVALID' using errcode='23514'; end if;
  -- Check all current allocations, including those predating this revision.
  -- This is immutable source kind, not a second financial-effectiveness engine.
  if exists(select 1 from public.recurrence_allocations a
    join public.recurrence_origins o on o.space_id=a.space_id and o.id=a.origin_id and o.current_allocation_id=a.id
    where a.space_id=r.space_id and a.occurrence_id=r.id
      and ((o.kind='bank' and r.effective_terms->>'medium'<>'bank')
        or (o.kind='card_purchase' and r.effective_terms->>'medium'<>'card'))) then
   raise exception 'RECURRENCE_MEDIUM_INVALID' using errcode='23514'; end if;
 end loop;
 -- No slot/range overlap; authoritative recurrence arithmetic and full calendar
 -- transitions are T3. Here the stored range partition must already be coherent.
 if exists(select 1 from (
  select v.*,lag(until_ordinal) over(partition by segment_id order by from_ordinal) previous_end,
   row_number() over(partition by segment_id order by from_ordinal) rn
  from public.recurrence_version_ranges v where space_id=ev.space_id and series_id=ev.series_id
 ) x where (rn=1 and from_ordinal<>0) or (rn>1 and (previous_end is null or previous_end<>from_ordinal)))
 or exists(select 1 from public.recurrence_segments s where s.space_id=ev.space_id and s.series_id=ev.series_id and
  (((s.end_ordinal is distinct from (select v.until_ordinal from public.recurrence_version_ranges v
    where v.space_id=s.space_id and v.segment_id=s.id order by v.from_ordinal desc limit 1)) and coalesce(s.end_ordinal,1)>0)
   or (coalesce(s.end_ordinal,1)>0 and not exists(select 1 from public.recurrence_version_ranges v where v.space_id=s.space_id and v.segment_id=s.id))
   or (s.end_ordinal=0 and exists(select 1 from public.recurrence_version_ranges v where v.space_id=s.space_id and v.segment_id=s.id))
   or exists(select 1 from unnest(s.paused_ordinals) p where lower_inf(p) or upper_inf(p) or lower(p)<0))) then
  raise exception 'RECURRENCE_RANGES_INVALID' using errcode='23514'; end if;
 for r in select o.* from public.recurrence_origins o where o.space_id=new.space_id and exists(
  select 1 from jsonb_array_elements(new.write_plan) p where p->>'table'='recurrence_origins' and p->'key'->>'id'=o.id::text) loop
  if (select count(*) from public.recurrence_allocations a where a.space_id=r.space_id and a.origin_id=r.id
   and not exists(select 1 from public.recurrence_allocation_releases l where l.space_id=a.space_id and l.allocation_id=a.id))
   <>(case when r.current_allocation_id is null then 0 else 1 end)
  or (r.current_allocation_id is not null and not exists(select 1 from public.recurrence_allocations a
   where a.space_id=r.space_id and a.id=r.current_allocation_id and a.origin_id=r.id
    and not exists(select 1 from public.recurrence_allocation_releases l where l.space_id=a.space_id and l.allocation_id=a.id))) then
   raise exception 'RECURRENCE_OCCUPANCY_INVALID' using errcode='23514'; end if;
  if r.kind='bank' and not exists(select 1 from public.journal_lines l
   join public.journal_entries e on e.space_id=l.space_id and e.id=l.entry_id
   join public.accounts ac on ac.space_id=l.space_id and ac.id=l.account_id
   where l.space_id=r.space_id and l.id=r.bank_line_id and ac.kind='asset' and e.kind in('income','expense'))
  or r.kind='card_purchase' and not exists(select 1 from public.card_transactions c
   where c.space_id=r.space_id and c.id=r.card_transaction_id and c.kind='purchase') then
   raise exception 'RECURRENCE_ORIGIN_INVALID' using errcode='23514'; end if;
 end loop;
 -- Every newly written allocation/release must update the canonical origin in
 -- this plan; this prevents orphan allocations bypassing the pointer set check.
 if exists(select 1 from public.recurrence_allocations a where a.space_id=new.space_id and a.operation_id=new.request_id
  and (not exists(select 1 from public.recurrence_origins o where o.space_id=a.space_id and o.id=a.origin_id and o.last_operation_id=new.request_id)
   or not exists(select 1 from public.recurrence_events e where e.space_id=a.space_id and e.id=a.event_id and e.operation_id=a.operation_id)))
 or exists(select 1 from public.recurrence_allocation_releases l join public.recurrence_allocations a on a.space_id=l.space_id and a.id=l.allocation_id
  where l.space_id=new.space_id and l.operation_id=new.request_id and
   (not exists(select 1 from public.recurrence_origins o where o.space_id=a.space_id and o.id=a.origin_id and o.last_operation_id=new.request_id)
    or not exists(select 1 from public.recurrence_events e where e.space_id=l.space_id and e.id=l.event_id and e.operation_id=l.operation_id))) then
  raise exception 'RECURRENCE_OCCUPANCY_INVALID' using errcode='23514'; end if;
 -- A canonical source has exactly one immutable monetary capacity. Effectiveness
 -- after a later correction remains derived, never a persistent paid flag.
 if exists(select 1 from public.recurrence_allocations a
  join public.recurrence_origins o on o.space_id=a.space_id and o.id=a.origin_id
  join public.recurrence_occurrences occ on occ.space_id=a.space_id and occ.id=a.occurrence_id
  join public.recurrence_versions v on v.space_id=occ.space_id and v.id=occ.applied_version_id
  left join public.journal_lines l on l.space_id=o.space_id and l.id=o.bank_line_id
  left join public.journal_entries e on e.space_id=l.space_id and e.id=l.entry_id
  left join public.accounts ac on ac.space_id=l.space_id and ac.id=l.account_id
  left join public.card_transactions c on c.space_id=o.space_id and c.id=o.card_transaction_id
  where a.space_id=new.space_id and a.operation_id=new.request_id and
   ((o.kind='bank' and (ac.kind is distinct from 'asset' or e.kind is distinct from v.direction
      or a.amount_minor>abs(l.amount_minor::numeric) or
      (v.direction='income' and l.amount_minor<=0) or (v.direction='expense' and l.amount_minor>=0)))
    or (o.kind='card_purchase' and (c.kind is distinct from 'purchase' or v.direction<>'expense' or a.amount_minor>c.amount_minor))))
 or exists(select 1 from public.recurrence_allocations a
  join public.recurrence_origins o on o.space_id=a.space_id and o.id=a.origin_id
  where a.space_id=new.space_id and a.operation_id=new.request_id and exists(
   select 1 from public.recurrence_allocations b join public.recurrence_origins p on p.space_id=b.space_id and p.id=b.origin_id
   where b.space_id=a.space_id and b.occurrence_id=a.occurrence_id and p.current_allocation_id=b.id and p.kind<>o.kind)) then
  raise exception 'RECURRENCE_CAPACITY_INVALID' using errcode='23514'; end if;
 if (ev.event_type='refund_closed' and (not exists(select 1 from public.recurrence_refund_proofs
      where space_id=new.space_id and closure_event_id=ev.id and operation_id=new.request_id)
    or not exists(select 1 from public.recurrence_occurrences where space_id=new.space_id and id=ev.occurrence_id and closure_event_id=ev.id)))
 or exists(select 1 from public.recurrence_refund_proofs p
  join public.recurrence_allocations a on a.space_id=p.space_id and a.id=p.allocation_id
  join public.recurrence_origins o on o.space_id=a.space_id and o.id=a.origin_id
  left join public.card_transactions purchase on purchase.space_id=o.space_id and purchase.id=o.card_transaction_id
  join public.card_transactions refund on refund.space_id=p.space_id and refund.id=p.refund_transaction_id
  join public.recurrence_events e on e.space_id=p.space_id and e.id=p.closure_event_id
  where p.space_id=new.space_id and p.operation_id=new.request_id and
   (o.current_allocation_id is distinct from a.id or o.kind<>'card_purchase' or purchase.kind is distinct from 'purchase' or refund.kind<>'refund' or purchase.card_id<>refund.card_id
    or purchase.purchase_root_id<>refund.purchase_root_id or e.event_type<>'refund_closed' or e.operation_id<>p.operation_id)) then
  raise exception 'RECURRENCE_REFUND_INVALID' using errcode='23514'; end if;
 return null;
end $$;

create trigger recurrence_manifest_guard before insert or update or delete on private.recurrence_operation_manifests
 for each row execute function private.guard_recurrence_manifest();
create constraint trigger recurrence_manifest_complete after insert on private.recurrence_operation_manifests
 deferrable initially deferred for each row execute function private.require_recurrence_integrity();
create trigger recurrence_manifest_no_truncate before truncate on private.recurrence_operation_manifests
 for each statement execute function private.deny_operation_mutation();
do $$ declare t text; begin
 foreach t in array array['recurrence_space_heads','recurrence_series','recurrence_versions','recurrence_segments',
 'recurrence_version_ranges','recurrence_occurrences','recurrence_events','recurrence_origins','recurrence_allocations',
 'recurrence_allocation_releases','recurrence_refund_proofs','recurrence_operation_receipts'] loop
  execute format('create trigger recurrence_write_guard before insert or update or delete on public.%I
   for each row execute function private.guard_recurrence_row()',t);
  execute format('create trigger recurrence_no_truncate before truncate on public.%I
   for each statement execute function private.guard_recurrence_row()',t);
 end loop;
end $$;
revoke all on function private.recurrence_key(text,jsonb), private.recurrence_image(text,jsonb,boolean),
 private.recurrence_grid_offset(text,date,date),private.recurrence_slot_count(text,date,date,date),
 private.recurrence_slot_date(text,date,date,date,bigint),private.require_recurrence_terms(jsonb),
 private.guard_recurrence_manifest(),private.guard_recurrence_row(),private.require_recurrence_integrity()
 from public,anon,authenticated,service_role;
