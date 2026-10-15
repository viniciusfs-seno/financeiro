-- Read models only; all underlying reads run with the caller's RLS.
create view public.personal_movement_facts with(security_invoker=true) as
select e.id,e.space_id,e.kind,e.effective_on,e.description,e.origin,e.created_at,
  e.created_by,
  (select coalesce(sum(l.amount_minor::numeric) filter(where l.amount_minor>0),0)::text
    from public.journal_lines l where l.space_id=e.space_id and l.entry_id=e.id) as amount_minor,
  (select jsonb_agg(jsonb_build_object('id',l.id,'account_id',a.id,'account_name',a.name,
    'account_kind',a.kind,'archived_at',a.archived_at,'amount_minor',l.amount_minor::text) order by l.id)
    from public.journal_lines l join public.accounts a on a.space_id=l.space_id and a.id=l.account_id
    where l.space_id=e.space_id and l.entry_id=e.id) as lines,
  cl.line_id is not null as classifiable,cl.line_id,
  ce.category_id,c.name as category_name,c.archived_at as category_archived_at,
  case when cl.line_id is not null then coalesce(ce.revision,0)::text else null end as revision
from public.journal_entries e
left join lateral(select min(l.id::text)::uuid as line_id from public.journal_lines l
  join public.accounts a on a.space_id=l.space_id and a.id=l.account_id
  where l.space_id=e.space_id and l.entry_id=e.id and e.kind in ('income','expense') and a.kind=e.kind
  having count(*)=1) cl on true
left join lateral(select v.* from public.line_category_events v
  where v.space_id=e.space_id and v.line_id=cl.line_id order by v.revision desc limit 1) ce on true
left join public.categories c on c.space_id=e.space_id and c.id=ce.category_id;
revoke all on public.personal_movement_facts from public,anon,authenticated;
grant select on public.personal_movement_facts to authenticated;

create function public.list_personal_movements(p_from date default null,p_to date default null,
  p_kind text default null,p_account_id uuid default null,p_category_id uuid default null,
  p_unclassified boolean default false,p_search text default null,p_limit integer default 30,p_cursor jsonb default null)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare ctx jsonb; sid uuid; zone text; today date; first_day date; last_day date;
  filters jsonb; cursor_date date; cursor_id uuid; result jsonb; next_cursor jsonb; last_item jsonb;
begin
  ctx:=public.get_personal_onboarding_context();
  if ctx->>'state' is distinct from 'ready' then raise exception 'Contexto indisponível' using errcode='55000',detail='CONTEXT_NOT_READY'; end if;
  sid:=(ctx->>'space_id')::uuid;
  select timezone into zone from public.financial_spaces where id=sid;
  today:=(statement_timestamp() at time zone zone)::date;
  first_day:=coalesce(p_from,date_trunc('month',today)::date);last_day:=coalesce(p_to,today);
  p_search:=nullif(btrim(p_search),'');
  if p_limit is null or p_limit not between 1 and 100 or p_unclassified is null
    or (p_kind is not null and p_kind not in ('opening','income','expense','transfer','card_purchase','card_payment','reversal'))
    or first_day<date '1900-01-01' or last_day>today or first_day>last_day
    or char_length(p_search)>100 or (p_category_id is not null and p_unclassified) then
    raise exception 'Filtros inválidos' using errcode='22023',detail='INVALID_INPUT';
  end if;
  if (p_account_id is not null and not exists(select 1 from public.accounts where space_id=sid and id=p_account_id and kind='asset'))
    or (p_category_id is not null and not exists(select 1 from public.categories where space_id=sid and id=p_category_id)) then
    raise exception 'Recurso indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE';
  end if;
  filters:=jsonb_build_object('space_id',sid,'from',first_day,'to',last_day,'kind',p_kind,'account_id',p_account_id,
    'category_id',p_category_id,'unclassified',p_unclassified,'search',p_search);
  if p_cursor is not null then
    begin
      if jsonb_typeof(p_cursor) is distinct from 'object' or p_cursor->>'version' is distinct from '1'
        or p_cursor->'filters' is distinct from filters or jsonb_typeof(p_cursor->'id') is distinct from 'string'
        or jsonb_typeof(p_cursor->'date') is distinct from 'string' then raise exception 'cursor'; end if;
      cursor_date:=(p_cursor->>'date')::date;cursor_id:=(p_cursor->>'id')::uuid;
      if cursor_date not between first_day and last_day then raise exception 'cursor'; end if;
    exception when others then raise exception 'Cursor inválido' using errcode='22023',detail='INVALID_CURSOR'; end;
  end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.effective_on desc,r.id),'[]'::jsonb) into result from (
    select f.* from public.personal_movement_facts f where f.space_id=sid
      and f.effective_on between first_day and last_day and (p_kind is null or f.kind=p_kind)
      and (p_account_id is null or exists(select 1 from public.journal_lines l where l.space_id=sid and l.entry_id=f.id and l.account_id=p_account_id))
      and (p_category_id is null or f.category_id=p_category_id)
      and (not p_unclassified or (f.classifiable and f.category_id is null))
      and (p_search is null or position(lower(p_search) in lower(f.description))>0)
      and (cursor_id is null or f.effective_on<cursor_date or (f.effective_on=cursor_date and f.id>cursor_id))
    order by f.effective_on desc,f.id limit p_limit+1
  ) r;
  if jsonb_array_length(result)>p_limit then
    result:=result-p_limit;last_item:=result->(p_limit-1);
    next_cursor:=jsonb_build_object('version',1,'filters',filters,'date',last_item->>'effective_on','id',last_item->>'id');
  end if;
  return jsonb_build_object('version',1,'space_id',sid,'timezone',zone,'as_of',today,'from',first_day,'to',last_day,'items',result,'next_cursor',next_cursor);
end;
$$;

create function public.get_personal_movement(p_entry_id uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare ctx jsonb; item jsonb; sid uuid;
begin
  ctx:=public.get_personal_onboarding_context();
  if ctx->>'state' is distinct from 'ready' then raise exception 'Contexto indisponível' using errcode='55000',detail='CONTEXT_NOT_READY'; end if;
  sid:=(ctx->>'space_id')::uuid;
  select to_jsonb(f) into item from public.personal_movement_facts f where f.space_id=sid and f.id=p_entry_id;
  if item is null then raise exception 'Recurso indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
  return jsonb_build_object('version',1,'space_id',sid,'item',item,'receipts',
    (select coalesce(jsonb_agg(jsonb_build_object('operation',r.operation,'request_id',r.request_id) order by r.created_at),'[]')
     from public.personal_operation_receipts r where r.space_id=sid and r.entry_id=p_entry_id));
end;
$$;

create function public.list_personal_categories(p_kind text default null,p_include_archived boolean default false,
  p_limit integer default 30,p_cursor jsonb default null) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare ctx jsonb; sid uuid; filters jsonb; ck text; cn text; ci uuid; items jsonb; last_item jsonb; next_cursor jsonb;
begin
  ctx:=public.get_personal_onboarding_context();
  if ctx->>'state' is distinct from 'ready' then raise exception 'Contexto indisponível' using errcode='55000',detail='CONTEXT_NOT_READY'; end if;
  sid:=(ctx->>'space_id')::uuid;
  if p_limit is null or p_limit not between 1 and 100 or p_include_archived is null
    or (p_kind is not null and p_kind not in ('income','expense')) then
    raise exception 'Filtros inválidos' using errcode='22023',detail='INVALID_INPUT'; end if;
  filters:=jsonb_build_object('space_id',sid,'kind',p_kind,'include_archived',p_include_archived);
  if p_cursor is not null then
    begin
      if jsonb_typeof(p_cursor) is distinct from 'object' or p_cursor->>'version' is distinct from '1'
        or p_cursor->'filters' is distinct from filters or jsonb_typeof(p_cursor->'name') is distinct from 'string'
        or p_cursor->>'kind' not in ('income','expense') or p_cursor->>'kind' is null then raise exception 'cursor'; end if;
      ck:=p_cursor->>'kind';cn:=p_cursor->>'name';ci:=(p_cursor->>'id')::uuid;
      if ci is null then raise exception 'cursor'; end if;
    exception when others then raise exception 'Cursor inválido' using errcode='22023',detail='INVALID_CURSOR'; end;
  end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.kind,lower(r.name),r.id),'[]') into items from (
    select c.id,c.space_id,c.kind,c.name,c.archived_at from public.categories c where c.space_id=sid
      and (p_kind is null or c.kind=p_kind) and (p_include_archived or c.archived_at is null)
      and (ci is null or (c.kind,lower(c.name),c.id)>(ck,cn,ci)) order by c.kind,lower(c.name),c.id limit p_limit+1
  ) r;
  if jsonb_array_length(items)>p_limit then
    items:=items-p_limit;last_item:=items->(p_limit-1);
    next_cursor:=jsonb_build_object('version',1,'filters',filters,'kind',last_item->>'kind','name',lower(last_item->>'name'),'id',last_item->>'id');
  end if;
  return jsonb_build_object('version',1,'space_id',sid,'items',items,'next_cursor',next_cursor);
end;
$$;

create function public.list_personal_classification_history(p_entry_id uuid,p_before_revision text default null,p_limit integer default 30)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare ctx jsonb; sid uuid; lid uuid; items jsonb; next_revision text;
begin
  ctx:=public.get_personal_onboarding_context();
  if ctx->>'state' is distinct from 'ready' then raise exception 'Contexto indisponível' using errcode='55000',detail='CONTEXT_NOT_READY'; end if;
  sid:=(ctx->>'space_id')::uuid;
  if p_limit is null or p_limit not between 1 and 100 or (p_before_revision is not null and p_before_revision !~ '^[1-9][0-9]{0,18}$') then
    raise exception 'Filtros inválidos' using errcode='22023',detail='INVALID_INPUT'; end if;
  select f.line_id into lid from public.personal_movement_facts f where f.space_id=sid and f.id=p_entry_id;
  if not found then raise exception 'Recurso indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.revision::numeric desc),'[]') into items from (
    select e.id,e.revision::text,e.category_id,c.name as category_name,c.archived_at,e.reason,e.source,e.created_by,e.created_at
    from public.line_category_events e left join public.categories c on c.space_id=e.space_id and c.id=e.category_id
    where e.space_id=sid and e.line_id=lid and (p_before_revision is null or e.revision::numeric<p_before_revision::numeric)
    order by e.revision desc limit p_limit+1
  ) r;
  if jsonb_array_length(items)>p_limit then items:=items-p_limit;next_revision:=items->(p_limit-1)->>'revision'; end if;
  return jsonb_build_object('version',1,'space_id',sid,'items',items,'next_revision',next_revision);
end;
$$;

revoke all on function public.list_personal_movements(date,date,text,uuid,uuid,boolean,text,integer,jsonb) from public,anon,authenticated;
revoke all on function public.get_personal_movement(uuid) from public,anon,authenticated;
revoke all on function public.list_personal_categories(text,boolean,integer,jsonb) from public,anon,authenticated;
revoke all on function public.list_personal_classification_history(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.list_personal_movements(date,date,text,uuid,uuid,boolean,text,integer,jsonb) to authenticated;
grant execute on function public.get_personal_movement(uuid) to authenticated;
grant execute on function public.list_personal_categories(text,boolean,integer,jsonb) to authenticated;
grant execute on function public.list_personal_classification_history(uuid,text,integer) to authenticated;
