-- An additional semantic guard for trusted operational constructors. Legacy T2
-- physical fixtures have no M1 receipt/marker and still exercise the exact-set
-- guard; they cannot enter through any public RPC.
create function private.require_s4a_operational_commit() returns trigger
language plpgsql volatile security definer set search_path='' as $$
declare ctx jsonb;f jsonb;actual jsonb;ev public.recurrence_events;o public.recurrence_occurrences;s public.recurrence_series;
 r jsonb:=new.expected_receipt;args jsonb:=new.canonical_request->'arguments';att jsonb;slot jsonb;ids jsonb;basis jsonb:=new.financial_dependencies->'dependencies';
 ver public.recurrence_versions;seg public.recurrence_segments;allowed text[];adds jsonb;item jsonb;requested jsonb;
begin
 if new.financial_dependencies->>'operational_contract' is distinct from 'M1-1' and r->>'version' is distinct from '1' then return null;end if;
 if new.financial_dependencies->>'operational_contract' is distinct from 'M1-1' or r->>'version' is distinct from '1'
  or new.canonical_request->>'version' is distinct from '1' or new.canonical_request->>'command' is distinct from new.command
  or private.s4a_arguments(new.command,args) is distinct from args then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
 if new.canonical_request->'review'->'dependencies'->'proposal' is distinct from r->'result'->'decision'
  or (new.canonical_request->'review'->'dependencies')-'proposal' is distinct from basis
  or new.canonical_request->'review'->'arguments' is distinct from args||jsonb_build_object('p_expected',new.canonical_request->'expected') then
  raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
 perform private.s4a_check_expected(new.canonical_request->'expected',basis);
 allowed:=array['recurrence_space_heads','recurrence_series','recurrence_events','recurrence_operation_receipts'];
 if new.command in('C01','C02','C03') then allowed:=allowed||array['recurrence_versions','recurrence_version_ranges'];end if;
 if new.command in('C01','C03','C04') then allowed:=allowed||array['recurrence_segments','recurrence_version_ranges'];end if;
 if new.command not in('C01','C02','C03','C04') then allowed:=allowed||array['recurrence_occurrences'];end if;
 if new.command in('C10','C11','C12') then allowed:=allowed||array['recurrence_origins','recurrence_allocation_releases'];end if;
 if new.command in('C10','C12') then allowed:=allowed||array['recurrence_allocations'];end if;
 if new.command='C13' then allowed:=allowed||array['recurrence_refund_proofs'];end if;
 if exists(select 1 from jsonb_array_elements(new.write_plan) p where not(p.value->>'table'=any(allowed))) then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
 select jsonb_build_object('timezone',timezone,'financial_day',(clock_timestamp() at time zone timezone)::date) into ctx
  from public.financial_spaces where id=new.space_id and owner_user_id=new.actor_id;
 if ctx is distinct from new.financial_dependencies->'context' or r->'review_context' is distinct from ctx then raise exception 'S4_REVIEW_CONFLICT' using errcode='55000';end if;
 for f in select value from jsonb_array_elements(new.financial_dependencies->'dependencies'->'sources') loop
  actual:=private.s4a_wire(private.s4a_origin_projection(new.space_id,f->'ref'));
  if actual is distinct from f-'control' then raise exception 'S4_REVIEW_CONFLICT' using errcode='55000';end if;
 end loop;
 select * into strict ev from public.recurrence_events where space_id=new.space_id and operation_id=new.request_id;
 select * into strict s from public.recurrence_series where space_id=new.space_id and id=ev.series_id;
 if (new.command<>'C01' and s.id::text is distinct from basis->'series'->>'id')
  or s.lifecycle is distinct from (case when new.command='C04' and args->>'p_action'='cancel' then 'cancelled'
    when new.command='C01' then 'active' else basis->'series'->>'lifecycle' end)
  or (new.command in('C02','C03','C04') and s.id::text is distinct from args->>'p_series_id')
  or (new.command in('C02','C04') and r->'result'->>'segment_id' is distinct from args->>'p_segment_id') then
  raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
 if new.command in('C01','C02','C03') then
  if (select count(*) from public.recurrence_versions where space_id=new.space_id and operation_id=new.request_id)<>1 then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
  select * into strict ver from public.recurrence_versions where space_id=new.space_id and operation_id=new.request_id;
  if ver.id::text is distinct from r->'result'->>'version_id' or private.s4a_conditions(to_jsonb(ver)) is distinct from args->'p_terms' then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
 end if;
 if new.command in('C01','C03') then
  if (select count(*) from public.recurrence_segments where space_id=new.space_id and created_operation_id=new.request_id)<>1 then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
  select * into strict seg from public.recurrence_segments where space_id=new.space_id and created_operation_id=new.request_id;
  if seg.id::text is distinct from r->'result'->>'segment_id' or jsonb_build_object('frequency',seg.frequency,'anchor_on',seg.anchor_on,'starts_on',seg.nominal_start,'ends_before',seg.initial_ends_before) is distinct from args->'p_schedule' then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
 end if;
 if r->>'request_id' is distinct from new.request_id::text or r->>'space_id' is distinct from new.space_id::text
  or r->>'created_by' is distinct from new.actor_id::text or r->>'command' is distinct from new.command or r->'replayed'<>'false'::jsonb
  or (r->>'created_at')::timestamptz is distinct from new.created_at
  or r->'revisions'->>'series' is distinct from s.revision::text
  or r->'revisions'->>'space' is distinct from (select revision::text from public.recurrence_space_heads where space_id=new.space_id)
  or r->'changes'->>'series_id' is distinct from s.id::text or r->'changes'->'event_ids' is distinct from jsonb_build_array(ev.id)
  or r->'changes'->>'closure_event_id' is distinct from (case when new.command='C13' then ev.id::text else null end) then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
 select coalesce(jsonb_agg(to_jsonb(id) order by id),'[]') into ids from public.recurrence_allocations where space_id=new.space_id and operation_id=new.request_id;
 if ids is distinct from (select coalesce(jsonb_agg(value order by value#>>'{}'),'[]') from jsonb_array_elements(r->'changes'->'allocation_ids')) then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
 select coalesce(jsonb_agg(to_jsonb(allocation_id) order by allocation_id),'[]') into ids from public.recurrence_allocation_releases where space_id=new.space_id and operation_id=new.request_id;
 if ids is distinct from (select coalesce(jsonb_agg(value order by value#>>'{}'),'[]') from jsonb_array_elements(r->'changes'->'release_ids')) then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
 if ev.occurrence_id is not null then
  select * into strict o from public.recurrence_occurrences where space_id=new.space_id and id=ev.occurrence_id;
  if args->'p_key' is distinct from jsonb_build_object('series_id',o.series_id,'segment_id',o.segment_id,'ordinal',o.ordinal::text)
   or r->'revisions'->>'occurrence' is distinct from o.revision::text or r->'changes'->'occurrence_key' is distinct from
   jsonb_build_object('series_id',o.series_id,'segment_id',o.segment_id,'ordinal',o.ordinal::text) then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
  slot:=private.s4a_slot(new.space_id,r->'changes'->'occurrence_key');att:=private.s4a_attendance(new.space_id,slot,(ctx->>'financial_day')::date);
  if r->'result'->'decision'->>'due_after_minor' is distinct from o.due_minor::text
   or r->'result'->'decision'->>'effective_after_minor' is distinct from att->>'gross_effective_minor'
   or r->'result'->'decision'->'terms' is distinct from slot->'conditions'
   or r->'result'->'decision'->>'intent_after' is distinct from o.intent
   or r->'result'->'decision'->>'adjusted_after_on' is distinct from o.adjusted_on::text then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
  -- Reconstruct the pre-command occupation from immutable allocations/releases.
  -- Releases of THIS command were active in C0 and may not disappear from it.
  if exists(select 1 from public.recurrence_allocations a join public.recurrence_origins origin on origin.space_id=a.space_id and origin.id=a.origin_id
   where a.space_id=new.space_id and a.occurrence_id=o.id and a.operation_id<>new.request_id
    and not exists(select 1 from public.recurrence_allocation_releases released where released.space_id=a.space_id and released.allocation_id=a.id and released.operation_id<>new.request_id)
    and not exists(select 1 from jsonb_array_elements(basis->'sources') source where source.value->'control'->>'id'=a.origin_id::text and source.value->'control'->>'current_allocation_id'=a.id::text
     and ((origin.kind='bank' and source.value->>'canonical_id'=origin.bank_line_id::text) or (origin.kind='card_purchase' and source.value->>'canonical_id'=origin.card_transaction_id::text)))) then
   raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
  if new.command in('C06','C08') and o.due_minor::text is distinct from args->>'p_due_minor'
   or new.command='C09' and jsonb_build_object('mode',o.due_mode,'amount_minor',o.due_minor::text) is distinct from args->'p_due'
   or new.command='C05' and o.adjusted_on::text is distinct from args->>'p_adjusted_on' then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
  adds:=case when new.command='C10' then args->'p_allocations' when new.command='C12' then jsonb_build_array(args->'p_replacement') else '[]'::jsonb end;
  if new.command in('C10','C12') then
   if jsonb_array_length(adds)<>(select count(*) from public.recurrence_allocations where space_id=new.space_id and operation_id=new.request_id) then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
   for item in select value from jsonb_array_elements(adds) loop
    select value into f from jsonb_array_elements(basis->'sources') source where source.value->'ref'=item->'origin';
    if f is null or not exists(select 1 from public.recurrence_allocations a join public.recurrence_origins origin on origin.space_id=a.space_id and origin.id=a.origin_id
     where a.space_id=new.space_id and a.operation_id=new.request_id and a.occurrence_id=o.id and a.amount_minor::text=item->>'amount_minor'
      and ((origin.kind='bank' and origin.bank_line_id::text=f->>'canonical_id') or (origin.kind='card_purchase' and origin.card_transaction_id::text=f->>'canonical_id'))) then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
   end loop;
  end if;
  if new.command='C13' then
   for requested in select value from jsonb_array_elements(args->'p_proofs') loop
    select coalesce(jsonb_agg(to_jsonb(refund_transaction_id) order by refund_transaction_id),'[]') into ids from public.recurrence_refund_proofs
     where space_id=new.space_id and closure_event_id=ev.id and allocation_id=(requested->>'allocation_id')::uuid;
    if ids is distinct from requested->'refund_transaction_ids' then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
   end loop;
  end if;
  if new.command='C07' and ((att->>'gross_effective_minor')::numeric<>0 or args->>'p_supplier_waiver_confirmed'<>'true')
   or new.command='C13' and not (att->>'closure_valid')::boolean then raise exception 'S4_INTEGRITY_ERROR' using errcode='23514';end if;
 end if;
 return null;
end $$;
revoke all on function private.require_s4a_operational_commit() from public,anon,authenticated,service_role;
create constraint trigger require_s4a_operational_commit after insert on private.recurrence_operation_manifests
 deferrable initially deferred for each row execute function private.require_s4a_operational_commit();
