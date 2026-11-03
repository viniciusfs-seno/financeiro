-- Read-only Central queries. Windows are inclusive; no heterogeneous total.
create function public.get_personal_payables(p_from jsonb default null,p_to jsonb default null,p_cursor jsonb default null,p_limit integer default 20)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();ctx jsonb:=private.s4a_context(sid);day date:=(ctx->>'financial_day')::date;
 first_day date:=case when p_from is null or p_from='null'::jsonb then day else private.s4a_date(p_from) end;
 last_day date:=case when p_to is null or p_to='null'::jsonb then least(day+89,date '9999-12-31') else private.s4a_date(p_to) end;
 universe jsonb:='[]'::jsonb;item jsonb;page jsonb;fingerprint text;cursor_day date;cursor_id uuid;next_cursor jsonb;more boolean;outside boolean:=false;r record;last_item jsonb;revision text;
begin
 if p_limit is null or p_limit not between 1 and 100 or first_day>last_day or last_day>=(first_day+interval '12 months')::date then raise exception 'CENTRAL_RANGE_INVALID' using errcode='22023';end if;
 -- Fail explicitly when a complete evaluation would exceed the bounded budget.
 if (select count(*) from(select 1 from public.payable_obligations where space_id=sid and due_on<=last_day and (due_on>=first_day or intent='active') limit 501) bounded)>500 then raise exception 'CENTRAL_COVERAGE_LIMIT' using errcode='54000';end if;
 for r in select id,due_on,intent from public.payable_obligations where space_id=sid and due_on<=last_day and (due_on>=first_day or intent='active') order by due_on,id loop
  item:=private.central_payable_projection(sid,r.id,day);universe:=universe||jsonb_build_array(item);
  if r.due_on<first_day and r.intent='active' and item->'attendance'->>'state' in('pending','partial','needs_review','excess') then outside:=true;end if;
 end loop;
 select h.revision::text into revision from public.central_space_heads h where h.space_id=sid;
 fingerprint:=md5(jsonb_build_object('space_id',sid,'revision',coalesce(revision,'0'),'context',ctx,'from',first_day,'to',last_day,'universe',universe)::text);
 if p_cursor is not null and p_cursor<>'null'::jsonb then
  perform private.s4a_object(p_cursor,array['fingerprint','after_on','after_id']);
  if p_cursor->>'fingerprint' is distinct from fingerprint then raise exception 'CENTRAL_CURSOR_CONFLICT' using errcode='55000';end if;
  cursor_day:=private.s4a_date(p_cursor->'after_on');cursor_id:=private.s4a_uuid(p_cursor->'after_id');
  if cursor_day not between first_day and last_day or not exists(select 1 from jsonb_array_elements(universe) x where x->'obligation'->>'id'=cursor_id::text and x->'obligation'->>'due_on'=cursor_day::text) then raise exception 'CENTRAL_CURSOR_CONFLICT' using errcode='55000';end if;
 end if;
 select coalesce(jsonb_agg(value order by value->'obligation'->>'due_on',value->'obligation'->>'id'),'[]') into page from (
  select value from jsonb_array_elements(universe) where (value->'obligation'->>'due_on')::date>=first_day and (cursor_day is null or ((value->'obligation'->>'due_on')::date,(value->'obligation'->>'id')::uuid)>(cursor_day,cursor_id))
  order by value->'obligation'->>'due_on',value->'obligation'->>'id' limit p_limit+1) q;
 more:=jsonb_array_length(page)>p_limit;if more then page:=page-(jsonb_array_length(page)-1);last_item:=page->(jsonb_array_length(page)-1);next_cursor:=jsonb_build_object('fingerprint',fingerprint,'after_on',last_item->'obligation'->'due_on','after_id',last_item->'obligation'->'id');end if;
 return jsonb_build_object('version','1','space_id',sid,'space_revision',coalesce(revision,'0'),'context',ctx,'range',jsonb_build_object('from',first_day,'to',last_day,'end_inclusive',true),
  'items',page,'next_cursor',next_cursor,'coverage',jsonb_build_object('interval_evaluation','complete','page',jsonb_build_object('complete',true,'has_more',more,'returned_count',jsonb_array_length(page)),'overdue_outside',jsonb_build_object('exists',outside)));
end $$;

create index central_receipts_revision_idx on public.central_operation_receipts(space_id,((result->>'space_revision')::bigint) desc);
create function public.get_personal_central_history(p_obligation_id jsonb default null,p_cursor jsonb default null,p_limit integer default 20)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();oid uuid;before_revision bigint:=9223372036854775807;items jsonb;more boolean;next_cursor jsonb;
begin
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
 if p_obligation_id is not null and p_obligation_id<>'null'::jsonb then oid:=private.s4a_uuid(p_obligation_id);
  if not exists(select 1 from public.payable_obligations where space_id=sid and id=oid) then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;
 end if;
 if p_cursor is not null and p_cursor<>'null'::jsonb then perform private.s4a_object(p_cursor,array['before_revision']);before_revision:=private.s4a_natural(p_cursor->'before_revision');end if;
 select coalesce(jsonb_agg(item order by revision desc),'[]') into items from (
  select private.s4a_wire(to_jsonb(e))||jsonb_build_object('space_revision',r.result->'space_revision') item,(r.result->>'space_revision')::bigint revision
   from public.central_operation_receipts r join public.central_events e on e.space_id=r.space_id and e.operation_id=r.request_id
   where r.space_id=sid and (oid is null or(e.target_table='payable_obligations' and e.target_key=jsonb_build_object('space_id',sid,'id',oid)))
    and (r.result->>'space_revision')::bigint<before_revision order by (r.result->>'space_revision')::bigint desc limit p_limit+1) q;
 more:=jsonb_array_length(items)>p_limit;if more then items:=items-(jsonb_array_length(items)-1);next_cursor:=jsonb_build_object('before_revision',items->(jsonb_array_length(items)-1)->'space_revision');end if;
 return jsonb_build_object('version','1','space_id',sid,'items',items,'has_more',more,'next_cursor',next_cursor);
end $$;
create function public.get_personal_central_reminders(p_targets jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();items jsonb:='[]'::jsonb;t jsonb;seen text[]:=array[]::text[];
begin
 if jsonb_typeof(p_targets) is distinct from 'array' or jsonb_array_length(p_targets)>100 then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
 for t in select value from jsonb_array_elements(p_targets) loop t:=private.central_target(t);if t::text=any(seen) then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;seen:=array_append(seen,t::text);items:=items||jsonb_build_array(private.central_reminder_view(sid,t));end loop;
 return jsonb_build_object('version','1','space_id',sid,'items',items,'complete',true);
end $$;

-- Exact candidate metadata replaces global/truncated scans. IDs travel in POST JSON.
create function public.get_personal_central_origins(p_kind text,p_ids jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.personal_operation_space();ids uuid[];canonical uuid;ref jsonb;control public.recurrence_origins;claim private.central_origin_claims;items jsonb:='[]'::jsonb;
begin
 if p_kind is null or p_kind not in('bank','card_purchase') or jsonb_typeof(p_ids) is distinct from 'array' or jsonb_array_length(p_ids)>30 then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
 select coalesce(array_agg(private.s4a_uuid(value) order by private.s4a_uuid(value)),array[]::uuid[]) into ids from jsonb_array_elements(p_ids);
 if (select count(distinct id) from unnest(ids) id)<>cardinality(ids) then raise exception 'CENTRAL_INVALID_INPUT' using errcode='22023';end if;
 foreach canonical in array ids loop
  ref:=null;
  if p_kind='bank' then select jsonb_build_object('kind','bank','entry_id',l.entry_id,'account_id',l.account_id) into ref from public.journal_lines l join public.accounts a on a.space_id=l.space_id and a.id=l.account_id where l.space_id=sid and l.id=canonical and a.kind='asset';
  else select jsonb_build_object('kind','card_purchase','transaction_id',t.id) into ref from public.card_transactions t where t.space_id=sid and t.id=canonical and t.kind='purchase';end if;
  if ref is null then raise exception 'CENTRAL_RESOURCE_NOT_AVAILABLE' using errcode='22023';end if;perform private.s4a_origin_projection(sid,ref);
  select * into control from public.recurrence_origins o where o.space_id=sid and o.kind=p_kind and coalesce(o.bank_line_id,o.card_transaction_id)=canonical;
  select * into claim from private.central_origin_claims o where o.space_id=sid and o.kind=p_kind and o.canonical_id=canonical;
  items:=items||jsonb_build_array(jsonb_build_object('canonical_id',canonical,'revision',coalesce(control.revision::text,'0'),'current_allocation_id',claim.allocation_id,'source_kind',claim.source_kind));
 end loop;
 return jsonb_build_object('version','1','space_id',sid,'kind',p_kind,'items',items,'complete',true);
end $$;
do $$ declare r record;begin
 for r in select p.proname,pg_get_function_identity_arguments(p.oid) args from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname=any(array['get_personal_payables','get_personal_central_history','get_personal_central_reminders','get_personal_central_origins']) loop
  execute format('revoke all on function public.%I(%s) from public,anon,authenticated,service_role',r.proname,r.args);
  execute format('grant execute on function public.%I(%s) to authenticated',r.proname,r.args);
 end loop;
end $$;
