-- S4A-M1. Additive operational boundary; no S0-S3 writer is called or changed.
create function private.s4a_object(p jsonb, p_keys text[], p_required text[] default null)
returns void language plpgsql stable set search_path='' as $$
begin
 if jsonb_typeof(p) is distinct from 'object' or (p-p_keys)<>'{}'::jsonb
  or not p ?& coalesce(p_required,p_keys) then
  raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
end $$;

create function private.s4a_natural(p jsonb,p_max numeric default 9223372036854775807)
returns bigint language plpgsql stable set search_path='' as $$
declare t text:=p#>>'{}';
begin
 if jsonb_typeof(p) is distinct from 'string' or length(t)>19 or t!~'^(0|[1-9][0-9]*)$' then
  raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
 if t::numeric>p_max then raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
 return t::bigint;
end $$;
create function private.s4a_money(p jsonb,p_zero boolean default false) returns bigint
language plpgsql stable set search_path='' as $$
declare v bigint;
begin
 v:=private.s4a_natural(p,900000000000000);
 if not p_zero and v=0 then raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if; return v;
end $$;
create function private.s4a_uuid(p jsonb) returns uuid
language plpgsql stable set search_path='' as $$
begin
 if jsonb_typeof(p) is distinct from 'string' or p#>>'{}'!~'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
  raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if; return (p#>>'{}')::uuid;
end $$;
create function private.s4a_date(p jsonb) returns date
language plpgsql stable set search_path='' as $$
declare d date;
begin
 if jsonb_typeof(p) is distinct from 'string' or p#>>'{}'!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
  raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
 begin d:=(p#>>'{}')::date; exception when datetime_field_overflow or invalid_datetime_format then
  raise exception 'S4_INVALID_INPUT' using errcode='22023'; end;
 if d not between date '1900-01-01' and date '9999-12-31' then raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
 return d;
end $$;
create function private.s4a_text(p jsonb,p_max integer) returns text
language plpgsql stable set search_path='' as $$
declare t text:=btrim(p#>>'{}');
begin
 if jsonb_typeof(p) is distinct from 'string' or char_length(t) not between 1 and p_max then
  raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if; return t;
end $$;
create function private.s4a_key(p jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
begin
 perform private.s4a_object(p,array['series_id','segment_id','ordinal']);
 return jsonb_build_object('series_id',private.s4a_uuid(p->'series_id'),'segment_id',private.s4a_uuid(p->'segment_id'),
  'ordinal',private.s4a_natural(p->'ordinal')::text);
end $$;
create function private.s4a_expected(p jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
begin
 perform private.s4a_object(p,array['space_revision','series_revision','occurrence_revision']);
 return jsonb_build_object('space_revision',private.s4a_natural(p->'space_revision')::text,
  'series_revision',case when p->'series_revision'='null'::jsonb then null else private.s4a_natural(p->'series_revision')::text end,
  'occurrence_revision',case when p->'occurrence_revision'='null'::jsonb then null else private.s4a_natural(p->'occurrence_revision')::text end);
end $$;
create function private.s4a_forecast(p jsonb,p_due boolean default false) returns jsonb
language plpgsql stable set search_path='' as $$
declare m text;
begin
 perform private.s4a_object(p,array['mode','amount_minor']);m:=p->>'mode';
 if jsonb_typeof(p->'mode') is distinct from 'string'
  or (p_due and m not in('unknown','confirmed')) or (not p_due and m not in('unknown','fixed','estimated'))
  or (m='unknown' and p->'amount_minor'<>'null'::jsonb) then raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
 return jsonb_build_object('mode',m,'amount_minor',case when m='unknown' then null else private.s4a_money(p->'amount_minor',not p_due)::text end);
end $$;
create function private.s4a_payment(p jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare a uuid;c uuid;m text;
begin
 perform private.s4a_object(p,array['medium','account_id','card_id']);m:=p->>'medium';
 if p->'account_id'<>'null'::jsonb then a:=private.s4a_uuid(p->'account_id'); end if;
 if p->'card_id'<>'null'::jsonb then c:=private.s4a_uuid(p->'card_id'); end if;
 if jsonb_typeof(p->'medium') is distinct from 'string' or m not in('bank','card')
  or (m='bank' and c is not null) or (m='card' and a is not null) then raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
 return jsonb_build_object('medium',m,'account_id',a,'card_id',c);
end $$;
create function private.s4a_terms(p jsonb,p_override boolean default false) returns jsonb
language plpgsql stable set search_path='' as $$
declare r jsonb:='{}'::jsonb;
begin
 if p_override then perform private.s4a_object(p,array['name','payment','category_id','forecast'],array[]::text[]);
 else perform private.s4a_object(p,array['name','direction','nature','payment','category_id','forecast']); end if;
 if p ? 'name' then r:=r||jsonb_build_object('name',private.s4a_text(p->'name',100)); end if;
 if not p_override then
  if jsonb_typeof(p->'direction') is distinct from 'string' or p->>'direction' not in('income','expense')
   or jsonb_typeof(p->'nature') is distinct from 'string' or p->>'nature' not in('recurring_bill','subscription') then
    raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
  r:=r||jsonb_build_object('direction',p->>'direction','nature',p->>'nature');
 end if;
 if p ? 'payment' then r:=r||jsonb_build_object('payment',private.s4a_payment(p->'payment')); end if;
 if not p_override and r->'payment'->>'medium'='card' and r->>'direction'<>'expense' then
  raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
 if p ? 'category_id' then r:=r||jsonb_build_object('category_id',case when p->'category_id'='null'::jsonb then null else private.s4a_uuid(p->'category_id') end); end if;
 if p ? 'forecast' then r:=r||jsonb_build_object('forecast',private.s4a_forecast(p->'forecast')); end if;
 return r;
end $$;
create function private.s4a_schedule(p jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare a date;s date;e date;f text;
begin
 perform private.s4a_object(p,array['frequency','anchor_on','starts_on','ends_before']);
 f:=p->>'frequency';a:=private.s4a_date(p->'anchor_on');s:=private.s4a_date(p->'starts_on');
 if p->'ends_before'<>'null'::jsonb then e:=private.s4a_date(p->'ends_before'); end if;
 if jsonb_typeof(p->'frequency') is distinct from 'string' or f not in('weekly','monthly','yearly') or e<=s then
  raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
 return jsonb_build_object('frequency',f,'anchor_on',a,'starts_on',s,'ends_before',e);
end $$;
create function private.s4a_origin(p jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
begin
 if p->>'kind'='bank' then
  perform private.s4a_object(p,array['kind','entry_id','account_id']);
  return jsonb_build_object('kind','bank','entry_id',private.s4a_uuid(p->'entry_id'),'account_id',private.s4a_uuid(p->'account_id'));
 elsif p->>'kind'='card_purchase' then
  perform private.s4a_object(p,array['kind','transaction_id']);
  return jsonb_build_object('kind','card_purchase','transaction_id',private.s4a_uuid(p->'transaction_id'));
 end if;raise exception 'S4_INVALID_INPUT' using errcode='22023';
end $$;
create function private.s4a_allocation(p jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
begin
 perform private.s4a_object(p,array['origin','amount_minor','expected_origin_revision','replaces_allocation_id']);
 return jsonb_build_object('origin',private.s4a_origin(p->'origin'),'amount_minor',private.s4a_money(p->'amount_minor')::text,
  'expected_origin_revision',private.s4a_natural(p->'expected_origin_revision')::text,
  'replaces_allocation_id',case when p->'replaces_allocation_id'='null'::jsonb then null else private.s4a_uuid(p->'replaces_allocation_id') end);
end $$;

-- Every RPC has a fixed wrapper. This whitelist is validation, not SQL dispatch.
create function private.s4a_arguments(c text,p jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare r jsonb:='{}'::jsonb;k text;v jsonb;items jsonb:='[]'::jsonb;ids jsonb;seen text[]:='{}'::text[];token text;
 keys text[];
begin
 keys:=case c
 when 'C01' then array['p_terms','p_schedule']
 when 'C02' then array['p_series_id','p_segment_id','p_from_ordinal','p_terms','p_reason']
 when 'C03' then array['p_series_id','p_segment_id','p_cutoff_on','p_schedule','p_terms','p_reason']
 when 'C04' then array['p_series_id','p_segment_id','p_action','p_from_ordinal','p_until_ordinal','p_reason']
 when 'C05' then array['p_key','p_adjusted_on','p_reason']
 when 'C06' then array['p_key','p_mode','p_due_minor','p_reason']
 when 'C07' then array['p_key','p_reason','p_supplier_waiver_confirmed']
 when 'C08' then array['p_key','p_due_minor','p_reason','p_supplier_reduction_confirmed']
 when 'C09' then array['p_key','p_due','p_reason']
 when 'C10' then array['p_key','p_allocations','p_due_confirmation','p_override','p_accept_excess','p_reason']
 when 'C11' then array['p_key','p_allocation_ids','p_reason']
 when 'C12' then array['p_key','p_previous_allocation_id','p_replacement','p_override','p_reason']
 when 'C13' then array['p_key','p_proofs','p_obligation_closed_confirmed','p_reason']
 when 'C14' then array['p_key','p_override','p_intent','p_reason'] else null end;
 if keys is null then raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
 perform private.s4a_object(p,keys);
 foreach k in array keys loop
  v:=p->k;
  if k in('p_series_id','p_segment_id','p_previous_allocation_id') then v:=to_jsonb(private.s4a_uuid(v));
  elsif k='p_key' then v:=private.s4a_key(v);
  elsif k='p_terms' then v:=private.s4a_terms(v);
  elsif k='p_override' then v:=private.s4a_terms(v,true);
  elsif k='p_schedule' then v:=private.s4a_schedule(v);
  elsif k='p_reason' then v:=to_jsonb(private.s4a_text(v,300));
  elsif k in('p_adjusted_on','p_cutoff_on') then v:=to_jsonb(private.s4a_date(v));
  elsif k='p_due_minor' then v:=to_jsonb(private.s4a_money(v)::text);
  elsif k='p_from_ordinal' or (k='p_until_ordinal' and v<>'null'::jsonb) then v:=to_jsonb(private.s4a_natural(v)::text);
  elsif k in('p_due','p_due_confirmation') and v<>'null'::jsonb then v:=private.s4a_forecast(v,true);
  elsif k in('p_supplier_waiver_confirmed','p_supplier_reduction_confirmed','p_obligation_closed_confirmed','p_accept_excess') then
   if jsonb_typeof(v) is distinct from 'boolean' then raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
  elsif k='p_action' then
   if jsonb_typeof(v) is distinct from 'string' or v#>>'{}' not in('pause','resume','cancel') then raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
  elsif k='p_mode' then
   if jsonb_typeof(v) is distinct from 'string' or v#>>'{}' not in('confirm','revise') then raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
  elsif k='p_intent' and v<>'null'::jsonb then
   if jsonb_typeof(v) is distinct from 'string' or v#>>'{}' not in('active','paused','cancelled') then raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
  elsif k='p_replacement' then v:=private.s4a_allocation(v);
  elsif k in('p_allocations','p_allocation_ids','p_proofs') then
   if jsonb_typeof(v) is distinct from 'array' or jsonb_array_length(v)=0 then raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
   items:='[]'::jsonb;seen:=array[]::text[];
   for ids in select value from jsonb_array_elements(v) loop
    if k='p_allocations' then ids:=private.s4a_allocation(ids);token:=(ids->'origin')::text;
    elsif k='p_allocation_ids' then ids:=to_jsonb(private.s4a_uuid(ids));token:=ids::text;
    else
     perform private.s4a_object(ids,array['allocation_id','refund_transaction_ids']);
     if jsonb_typeof(ids->'refund_transaction_ids') is distinct from 'array' or jsonb_array_length(ids->'refund_transaction_ids')=0 then raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
     token:=private.s4a_uuid(ids->'allocation_id')::text;
     select coalesce(jsonb_agg(to_jsonb(private.s4a_uuid(value)) order by private.s4a_uuid(value)),'[]') into ids from jsonb_array_elements(ids->'refund_transaction_ids');
     if (select count(distinct value) from jsonb_array_elements(ids))<>jsonb_array_length(ids) then raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
     ids:=jsonb_build_object('allocation_id',token,'refund_transaction_ids',ids);
    end if;
    if token=any(seen) then raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
    seen:=array_append(seen,token);items:=items||jsonb_build_array(ids);
   end loop;
   select jsonb_agg(value order by value::text) into v from jsonb_array_elements(items);
  end if;
  r:=r||jsonb_build_object(k,v);
 end loop;
 if c in('C06','C08') and r->>'p_due_minor' is null
  or c='C09' and r->'p_due'='null'::jsonb
  or c='C10' and r->'p_due_confirmation'<>'null'::jsonb and r->'p_due_confirmation'->>'mode'<>'confirmed' then
   raise exception 'S4_INVALID_INPUT' using errcode='22023'; end if;
 return r;
end $$;

-- SQL bigint fields exposed in dependencies remain decimal strings at the wire.
create function private.s4a_wire(p jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare k text;r jsonb:='{}'::jsonb;v jsonb;
begin
 if jsonb_typeof(p)='array' then
  select coalesce(jsonb_agg(private.s4a_wire(value) order by ordinality),'[]') into r from jsonb_array_elements(p) with ordinality;return r;
 end if;
 if jsonb_typeof(p) is distinct from 'object' then return p;end if;
 for k,v in select key,value from jsonb_each(p) loop
  if (k like '%\_minor' escape '\' or k like '%revision' or k like '%ordinal') and v<>'null'::jsonb then v:=to_jsonb(v#>>'{}');
  else v:=private.s4a_wire(v);end if;
  r:=r||jsonb_build_object(k,v);
 end loop;return r;
end $$;

do $$ declare r record;begin
 for r in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='private' and p.proname like 's4a\_%' escape '\' loop
  execute format('revoke all on function %s from public,anon,authenticated,service_role',r.signature);
 end loop;
end $$;
