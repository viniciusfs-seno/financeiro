-- Additive S1 history filter: preserve signature and all existing semantics.
create or replace function public.list_personal_movements(p_from date default null,p_to date default null,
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
    or (p_kind is not null and p_kind not in ('opening','income','expense','transfer','card_purchase','card_payment','reversal','card_refund','card_reversal'))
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
