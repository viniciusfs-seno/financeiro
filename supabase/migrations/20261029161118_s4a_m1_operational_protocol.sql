-- L00-L06: closed, owner-derived review and dependency discovery.
create function private.s4a_discover(p_space uuid,c text,a jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare sid uuid;s public.recurrence_series;slot jsonb;segments jsonb;versions jsonb;ranges jsonb;protected jsonb;
 refs jsonb:='[]'::jsonb;sources jsonb:='[]'::jsonb;x jsonb;f jsonb;control jsonb;terms jsonb;resources jsonb:='[]'::jsonb;v_id uuid;
begin
 if c !~ '^C(0[1-9]|1[0-4])$' then raise exception 'S4_INVALID_INPUT' using errcode='22023';end if;
 sid:=coalesce((a->>'p_series_id')::uuid,(a->'p_key'->>'series_id')::uuid);
 if sid is not null then
  select * into s from public.recurrence_series where space_id=p_space and id=sid;
  if not found then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023'; end if;
 end if;
 if a ? 'p_segment_id' and not exists(select 1 from public.recurrence_segments where space_id=p_space and series_id=sid and id=(a->>'p_segment_id')::uuid) then
  raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023'; end if;
 if a ? 'p_key' then
  slot:=private.s4a_slot(p_space,a->'p_key');
  for x in select value from jsonb_array_elements(private.s4a_current_evidence(p_space,(slot->>'occurrence_id')::uuid)) loop refs:=refs||jsonb_build_array(x->'source'->'ref');end loop;
 end if;
 if a ? 'p_allocations' then for x in select value from jsonb_array_elements(a->'p_allocations') loop refs:=refs||jsonb_build_array(x->'origin');end loop;end if;
 if a ? 'p_replacement' then refs:=refs||jsonb_build_array(a->'p_replacement'->'origin');end if;
 -- All allocation/refund IDs are authorized before a request lock or replay.
 if a ? 'p_previous_allocation_id' and not exists(select 1 from public.recurrence_allocations where space_id=p_space and occurrence_id=(slot->>'occurrence_id')::uuid and id=(a->>'p_previous_allocation_id')::uuid) then
  raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
 for x in select value from jsonb_array_elements(coalesce(a->'p_allocation_ids','[]')) union all
  select value->'allocation_id' from jsonb_array_elements(coalesce(a->'p_proofs','[]')) loop
  if not exists(select 1 from public.recurrence_allocations where space_id=p_space and occurrence_id=(slot->>'occurrence_id')::uuid and id=(x#>>'{}')::uuid) then
   raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
 end loop;
 for x in select r.value from jsonb_array_elements(coalesce(a->'p_proofs','[]')) p cross join lateral jsonb_array_elements(p.value->'refund_transaction_ids') r loop
  if not exists(select 1 from public.card_transactions where space_id=p_space and id=(x#>>'{}')::uuid) then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
 end loop;
 for x in select distinct value from jsonb_array_elements(refs) order by value loop
  f:=private.s4a_origin_projection(p_space,x);
  select private.s4a_wire(to_jsonb(o)) into control from public.recurrence_origins o where o.space_id=p_space and
   ((f->>'kind'='bank' and o.bank_line_id=(f->>'canonical_id')::uuid) or (f->>'kind'='card_purchase' and o.card_transaction_id=(f->>'canonical_id')::uuid));
  sources:=sources||jsonb_build_array(f||jsonb_build_object('control',control));
 end loop;
 for terms in select value from jsonb_array_elements(jsonb_build_array(a->'p_terms',a->'p_override',slot->'conditions')) where value is not null and value<>'null'::jsonb loop
  perform private.s4a_authorize_references(p_space,terms);
  v_id:=(terms->'payment'->>'account_id')::uuid;
  if v_id is not null then select resources||jsonb_build_array(jsonb_build_object('account',private.s4a_wire(to_jsonb(ac)))) into resources from public.accounts ac where ac.space_id=p_space and ac.id=v_id;end if;
  v_id:=(terms->'payment'->>'card_id')::uuid;
  if v_id is not null then resources:=resources||jsonb_build_array(jsonb_build_object('card',private.s4a_card_state(p_space,v_id)));end if;
  v_id:=(terms->>'category_id')::uuid;
  if v_id is not null then select resources||jsonb_build_array(jsonb_build_object('category',to_jsonb(cat))) into resources from public.categories cat where cat.space_id=p_space and cat.id=v_id;end if;
 end loop;
 select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(t)) order by t.id),'[]') into segments from public.recurrence_segments t where t.space_id=p_space and t.series_id=sid;
 select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(t)) order by t.series_revision),'[]') into versions from public.recurrence_versions t where t.space_id=p_space and t.series_id=sid;
 select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(t)) order by t.segment_id,t.from_ordinal),'[]') into ranges from public.recurrence_version_ranges t where t.space_id=p_space and t.series_id=sid;
 select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(t)) order by t.segment_id,t.ordinal),'[]') into protected from public.recurrence_occurrences t where t.space_id=p_space and t.series_id=sid;
 return private.s4a_wire(jsonb_build_object('space_revision',coalesce((select revision::text from public.recurrence_space_heads where space_id=p_space),'0'),
  'series',case when sid is null then null else private.s4a_wire(to_jsonb(s)) end,'slot',slot,'segments',segments,'versions',versions,'ranges',ranges,
  'protected',protected,'sources',sources,'resources',resources));
end $$;

create function private.s4a_check_expected(e jsonb,d jsonb) returns void
language plpgsql stable set search_path='' as $$
begin
 if e->>'space_revision' is distinct from d->>'space_revision'
  or e->>'series_revision' is distinct from d->'series'->>'revision'
  or e->>'occurrence_revision' is distinct from d->'slot'->>'revision' then
  raise exception 'S4_REVIEW_CONFLICT' using errcode='55000';end if;
end $$;

create function private.s4a_review(c text,a jsonb,e jsonb,ctx jsonb,d jsonb) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('version','1','command',c,'arguments',a||jsonb_build_object('p_expected',e),'context',ctx,'dependencies',d);
$$;

create function private.s4a_lock_financial(p_space uuid,d jsonb) returns void
language plpgsql volatile security definer set search_path='' as $$
declare r record;
begin
 -- Same keys/order as S2, S1-D and S1-C. No account/category/S3 mutex.
 for r in select distinct id from (
  select value->>'card_id' id from jsonb_array_elements(d->'sources')
  union select value->'card'->>'id' from jsonb_array_elements(d->'resources')) x where id is not null order by id loop
  perform pg_advisory_xact_lock(hashtextextended('financeiro:s2:card:'||r.id,0));end loop;
 for r in select distinct id from (
  select value->>'entry_id' id from jsonb_array_elements(d->'sources') where value->>'kind'='bank'
  union select ch.value->>'entry_id' from jsonb_array_elements(d->'sources') s cross join lateral jsonb_array_elements(s.value->'descendants') ch where s.value->>'kind'='bank') x where id is not null order by id loop
  perform pg_advisory_xact_lock(hashtextextended('financeiro:s1d:original:'||p_space::text||':'||r.id,0));end loop;
 for r in select distinct id from (
  select value->>'classification_line_id' id from jsonb_array_elements(d->'sources') where value->>'kind'='bank'
  union select ch.value->>'classification_line_id' from jsonb_array_elements(d->'sources') s cross join lateral jsonb_array_elements(s.value->'descendants') ch where s.value->>'kind'='bank') x where id is not null order by id loop
  perform pg_advisory_xact_lock(hashtextextended('financeiro:s1c:line:'||r.id,0));end loop;
end $$;

-- Typed complete row images; names only come from recurrence_key's whitelist.
create function private.s4a_plan_row(plan jsonb,t text,b jsonb,a jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare normalized jsonb;k jsonb;
begin
 k:=private.recurrence_key(t,coalesce(a,b));
 if a is not null then execute format('select to_jsonb(jsonb_populate_record(null::public.%I,$1))',t) into normalized using a;end if;
 if b is not distinct from normalized then return plan;end if;
 if exists(select 1 from jsonb_array_elements(plan) x where x->>'table'=t and x->'key'=k) then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
 return plan||jsonb_build_array(jsonb_build_object('table',t,'key',k,'before',b,'after',normalized));
end $$;

create function private.s4a_apply_plan(plan jsonb) returns void
language plpgsql volatile security definer set search_path='' as $$
declare item jsonb;t text;predicate text;assignments text;
begin
 for item in select value from jsonb_array_elements(plan) order by
  array_position(array['recurrence_space_heads','recurrence_series','recurrence_versions','recurrence_segments',
   'recurrence_version_ranges','recurrence_occurrences','recurrence_events','recurrence_origins','recurrence_allocations',
   'recurrence_allocation_releases','recurrence_refund_proofs','recurrence_operation_receipts'],value->>'table'),(value->'key')::text loop
  t:=item->>'table';perform private.recurrence_key(t,item->'key');
  select string_agg(format('target.%I=source.%I',key,key),' and ') into predicate from jsonb_object_keys(item->'key') key;
  if item->'after'='null'::jsonb then
   if t<>'recurrence_version_ranges' then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
   execute format('delete from public.%I target using jsonb_populate_record(null::public.%I,$1) source where %s',t,t,predicate) using item->'before';
  elsif item->'before'='null'::jsonb then
   execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I,$1)',t,t) using item->'after';
  else
   select string_agg(format('%I=source.%I',key,key),',') into assignments from jsonb_object_keys(item->'after') key where not (item->'key') ? key;
   execute format('update public.%I target set %s from jsonb_populate_record(null::public.%I,$1) source where %s',t,assignments,t,predicate) using item->'after';
  end if;
 end loop;
end $$;

do $$ declare r record;begin
 for r in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and left(p.proname,4)='s4a_' loop
 execute format('revoke all on function %s from public,anon,authenticated,service_role',r.signature);end loop;
end $$;
