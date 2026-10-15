-- Append audit links without replacing any pre-existing column or signature.
create or replace view public.personal_movement_facts with(security_invoker=true) as
select e.id,e.space_id,e.kind,e.effective_on,e.description,e.origin,e.created_at,e.created_by,
  (select coalesce(sum(l.amount_minor::numeric) filter(where l.amount_minor>0),0)::text
    from public.journal_lines l where l.space_id=e.space_id and l.entry_id=e.id) as amount_minor,
  (select jsonb_agg(jsonb_build_object('id',l.id,'account_id',a.id,'account_name',a.name,
    'account_kind',a.kind,'archived_at',a.archived_at,'amount_minor',l.amount_minor::text) order by l.id)
    from public.journal_lines l join public.accounts a on a.space_id=l.space_id and a.id=l.account_id
    where l.space_id=e.space_id and l.entry_id=e.id) as lines,
  cl.line_id is not null as classifiable,cl.line_id,ce.category_id,c.name as category_name,c.archived_at as category_archived_at,
  case when cl.line_id is not null then coalesce(ce.revision,0)::text else null end as revision,
  (select coalesce(jsonb_agg(jsonb_build_object('id',pc.id,'original_entry_id',pc.original_entry_id,
    'reversal_entry_id',pc.reversal_entry_id,'replacement_entry_id',pc.replacement_entry_id,
    'reason',pc.reason,'created_by',pc.created_by,'created_at',pc.created_at) order by pc.created_at,pc.id),'[]')
    from public.personal_corrections pc where pc.space_id=e.space_id and e.id in(pc.original_entry_id,pc.reversal_entry_id,pc.replacement_entry_id)) as corrections
from public.journal_entries e
left join lateral(select min(l.id::text)::uuid as line_id from public.journal_lines l
  join public.accounts a on a.space_id=l.space_id and a.id=l.account_id
  where l.space_id=e.space_id and l.entry_id=e.id and e.kind in('income','expense') and a.kind=e.kind having count(*)=1) cl on true
left join lateral(select v.* from public.line_category_events v where v.space_id=e.space_id and v.line_id=cl.line_id order by v.revision desc limit 1) ce on true
left join public.categories c on c.space_id=e.space_id and c.id=ce.category_id;

-- Extend only the new S1 history filter, preserving the six S0 RPC types.
-- Reversal filtering uses an explicit kind and never masquerades as new income.
create function public.get_personal_period_summary(p_from date default null,p_to date default null) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare ctx jsonb; sid uuid; zone text; today date; first_day date; last_day date; result jsonb;
begin
  ctx:=public.get_personal_onboarding_context();
  if ctx->>'state' is distinct from 'ready' then raise exception 'Contexto indisponível' using errcode='55000',detail='CONTEXT_NOT_READY'; end if;
  sid:=(ctx->>'space_id')::uuid;select timezone into zone from public.financial_spaces where id=sid;
  today:=(statement_timestamp() at time zone zone)::date;first_day:=coalesce(p_from,date_trunc('month',today)::date);last_day:=coalesce(p_to,today);
  if first_day<date '1900-01-01' or first_day>last_day or last_day>today then
    raise exception 'Período inválido' using errcode='22023',detail='INVALID_INPUT'; end if;
  select jsonb_build_object('version',1,'space_id',sid,'timezone',zone,'as_of',today,'from',first_day,'to',last_day,
    'opening_balance_minor',coalesce(sum(l.amount_minor::numeric) filter(where a.kind='asset' and e.effective_on<first_day),0)::text,
    'closing_balance_minor',coalesce(sum(l.amount_minor::numeric) filter(where a.kind='asset' and e.effective_on<=last_day),0)::text,
    'income_minor',(-coalesce(sum(l.amount_minor::numeric) filter(where a.kind='income' and e.effective_on between first_day and last_day
      and (e.kind='income' or (e.kind='reversal' and original.kind='income'))),0))::text,
    'expense_minor',coalesce(sum(l.amount_minor::numeric) filter(where a.kind='expense' and e.effective_on between first_day and last_day
      and (e.kind='expense' or (e.kind='reversal' and original.kind='expense'))),0)::text)
    into result from public.journal_entries e join public.journal_lines l on l.space_id=e.space_id and l.entry_id=e.id
    join public.accounts a on a.space_id=l.space_id and a.id=l.account_id
    left join public.personal_corrections pc on pc.space_id=e.space_id and pc.reversal_entry_id=e.id
    left join public.journal_entries original on original.space_id=pc.space_id and original.id=pc.original_entry_id
    where e.space_id=sid;
  return result;
end;
$$;
revoke all on function public.get_personal_period_summary(date,date) from public,anon,authenticated;
grant execute on function public.get_personal_period_summary(date,date) to authenticated;
