-- Keep the S1 invoker contract, RLS and monetary filters unchanged. A fresh
-- space may be estimated as one row. Correlating the correction lookup prevents
-- reassociation into repeated scans of all corrections and original entries
-- when a 500-row S3 import is undone. OFFSET 0 is a planning fence, not a limit.
create or replace function public.get_personal_period_summary(p_from date default null,p_to date default null) returns jsonb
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
    left join lateral (
      select original.kind from public.personal_corrections pc
      join public.journal_entries original on original.space_id=pc.space_id and original.id=pc.original_entry_id
      where pc.space_id=e.space_id and pc.reversal_entry_id=e.id
      offset 0
    ) original on true
    where e.space_id=sid;
  return result;
end;
$$;
