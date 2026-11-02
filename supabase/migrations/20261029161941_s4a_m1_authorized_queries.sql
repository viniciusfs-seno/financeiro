create function private.s4a_occurrence_view(p_space uuid,k jsonb,cut date,ctx jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare slot jsonb:=private.s4a_slot(p_space,k);att jsonb;later boolean;invoice jsonb:='[]'::jsonb;
begin
 att:=private.s4a_attendance(p_space,slot,cut);
 select exists(select 1 from public.recurrence_events where space_id=p_space and series_id=(k->>'series_id')::uuid
  and (occurrence_id is null or occurrence_id=(slot->>'occurrence_id')::uuid) and (created_at at time zone (ctx->>'timezone'))::date>cut) into later;
 select jsonb_agg(jsonb_build_object('card_id',card_id,'agenda',private.card_agenda(card_id,cut)) order by card_id) into invoice
  from (select distinct (value->'source'->>'card_id')::uuid card_id from jsonb_array_elements(att->'evidence') where value->'source'->>'kind'='card_purchase') cards;
 return jsonb_build_object('version','1','key',k,'occurrence_id',slot->'occurrence_id','revisions',jsonb_build_object('series',slot->'series_revision','occurrence',slot->'revision'),
  'conditions',slot->'conditions','applied_version_id',slot->'applied_version_id','nominal_on',slot->'nominal_on','adjusted_on',slot->'adjusted_on','forecast',slot->'conditions'->'forecast','due',slot->'due','intent',slot->'intent',
  'attendance',att-array['evidence','allocation_ids'],'configuration',private.s4a_configuration(p_space,slot->'conditions'),
  'closure',jsonb_build_object('requested_event_id',slot->'closure_event_id','current_valid',att->'closure_valid','reason',case when slot->>'closure_event_id' is not null and not(att->>'closure_valid')::boolean then 'CLOSURE_PROOF_INVALID' else null end),
  'evidence',att->'evidence','invoice_context',invoice,'context',ctx||jsonb_build_object('cutoff',cut,'recomposed',true,'later_revisions',later));
end $$;

create function public.get_personal_recurrence_occurrence(p_key jsonb,p_cutoff jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();ctx jsonb:=private.s4a_context(sid);cut date:=case when p_cutoff is null or p_cutoff='null'::jsonb then (ctx->>'financial_day')::date else private.s4a_date(p_cutoff) end;
begin
 if cut<date '1900-01-01' or cut>(ctx->>'financial_day')::date then raise exception 'S4_RANGE_INVALID' using errcode='22023';end if;
 return private.s4a_occurrence_view(sid,private.s4a_key(p_key),cut,ctx);
end $$;

create function public.get_personal_recurrence_receipt(p_request_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();r jsonb;
begin
 select result into r from public.recurrence_operation_receipts where space_id=sid and request_id=p_request_id;
 if not found then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;return r;
end $$;

create function private.s4a_page_size(n integer) returns integer
language plpgsql stable set search_path='' as $$
begin if n is not null and (n<1 or n>100) then raise exception 'S4_INVALID_INPUT' using errcode='22023';end if;return coalesce(n,50);end $$;

create function public.get_personal_recurrence_series(p_series_id uuid,p_cursor jsonb,p_page_size integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();ctx jsonb:=private.s4a_context(sid);rev text;n integer:=private.s4a_page_size(p_page_size);
 after_id uuid;items jsonb;more boolean;cursor jsonb;filter jsonb:=jsonb_build_object('series_id',p_series_id);last_id uuid;
begin
 if p_series_id is not null and not exists(select 1 from public.recurrence_series where space_id=sid and id=p_series_id) then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
 select coalesce((select revision::text from public.recurrence_space_heads where space_id=sid),'0') into rev;
 if p_cursor is not null then
  perform private.s4a_object(p_cursor,array['version','query','context','space_revision','filter','after']);
  if p_cursor-array['after'] is distinct from jsonb_build_object('version','1','query','Q02','context',ctx,'space_revision',rev,'filter',filter) then raise exception 'S4_CURSOR_CONFLICT' using errcode='55000';end if;
  after_id:=private.s4a_uuid(p_cursor->'after');
  if not exists(select 1 from public.recurrence_series where space_id=sid and id=after_id and (p_series_id is null or id=p_series_id)) then raise exception 'S4_CURSOR_CONFLICT' using errcode='55000';end if;
 end if;
 with selected as(select s.* from public.recurrence_series s where space_id=sid and (p_series_id is null or id=p_series_id) and (after_id is null or id>after_id) order by id limit n+1),
 page as(select * from selected order by id limit n)
 select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(s))||jsonb_build_object(
  'versions',(select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(v))||jsonb_build_object('conditions',private.s4a_conditions(to_jsonb(v)),
   'configuration',private.s4a_configuration(sid,private.s4a_conditions(to_jsonb(v)))) order by v.series_revision),'[]') from public.recurrence_versions v where v.space_id=sid and v.series_id=s.id),
  'segments',(select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(v)) order by v.nominal_start,v.id),'[]') from public.recurrence_segments v where v.space_id=sid and v.series_id=s.id),
  'ranges',(select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(v)) order by v.segment_id,v.from_ordinal),'[]') from public.recurrence_version_ranges v where v.space_id=sid and v.series_id=s.id)) order by s.id),'[]'),
  (select count(*)>n from selected) into items,more from page s;
 if more then last_id:=(items->(jsonb_array_length(items)-1)->>'id')::uuid;cursor:=jsonb_build_object('version','1','query','Q02','context',ctx,'space_revision',rev,'filter',filter,'after',last_id);end if;
 return jsonb_build_object('version','1','context',ctx,'space_revision',rev,'items',items,'next_cursor',cursor,'has_more',more);
end $$;

create function public.get_personal_recurrence_history(p_series_id uuid,p_key jsonb,p_cursor jsonb,p_page_size integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();ctx jsonb:=private.s4a_context(sid);s public.recurrence_series;slot jsonb;
 n integer:=private.s4a_page_size(p_page_size);rev text;start_rev bigint;items jsonb;more boolean;cursor jsonb;filter jsonb;last_rev text;
begin
 select * into s from public.recurrence_series where space_id=sid and id=p_series_id;
 if not found then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
 if p_key is not null then p_key:=private.s4a_key(p_key);slot:=private.s4a_slot(sid,p_key);
  if p_key->>'series_id'<>p_series_id::text then raise exception 'S4_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;end if;
 rev:=s.revision::text;filter:=jsonb_build_object('series_id',s.id,'key',p_key);
 if p_cursor is not null then
  perform private.s4a_object(p_cursor,array['version','query','context','series_revision','filter','after']);
  if p_cursor-array['after'] is distinct from jsonb_build_object('version','1','query','Q05','context',ctx,'series_revision',rev,'filter',filter) then raise exception 'S4_CURSOR_CONFLICT' using errcode='55000';end if;
  start_rev:=private.s4a_natural(p_cursor->'after');
  if not exists(select 1 from public.recurrence_events where space_id=sid and series_id=s.id and (case when p_key is null then series_revision else entity_revision end)=start_rev and (p_key is null or occurrence_id=(slot->>'occurrence_id')::uuid)) then raise exception 'S4_CURSOR_CONFLICT' using errcode='55000';end if;
 end if;
 with selected as(select ev.* from public.recurrence_events ev where space_id=sid and series_id=s.id and (p_key is null or occurrence_id=(slot->>'occurrence_id')::uuid)
  and (start_rev is null or (case when p_key is null then series_revision else entity_revision end)>start_rev) order by (case when p_key is null then series_revision else entity_revision end),id limit n+1),
 page as(select * from selected order by (case when p_key is null then series_revision else entity_revision end),id limit n)
 select coalesce(jsonb_agg(private.s4a_wire(to_jsonb(ev)) order by (case when p_key is null then series_revision else entity_revision end),id),'[]'),(select count(*)>n from selected) into items,more from page ev;
 if more then last_rev:=items->(jsonb_array_length(items)-1)->>(case when p_key is null then 'series_revision' else 'entity_revision' end);cursor:=jsonb_build_object('version','1','query','Q05','context',ctx,'series_revision',rev,'filter',filter,'after',last_rev);end if;
 return jsonb_build_object('version','1','context',ctx,'series_revision',rev,'items',items,'next_cursor',cursor,'has_more',more,
  'ordering',case when p_key is null then 'series_revision,id' else 'entity_revision,id' end,
  'applied_conditions_version',case when p_key is null then null else (select private.s4a_wire(to_jsonb(v)) from public.recurrence_versions v where v.space_id=sid and v.id=(slot->>'applied_version_id')::uuid) end);
end $$;

do $$ declare r record;begin
 for r in select p.oid::regprocedure signature,n.nspname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname='private' and left(p.proname,4)='s4a_') or (n.nspname='public' and p.proname in('get_personal_recurrence_occurrence','get_personal_recurrence_receipt','get_personal_recurrence_series','get_personal_recurrence_history')) loop
 execute format('revoke all on function %s from public,anon,authenticated,service_role',r.signature);
 if r.nspname='public' then execute format('grant execute on function %s to authenticated',r.signature);end if;end loop;
end $$;
