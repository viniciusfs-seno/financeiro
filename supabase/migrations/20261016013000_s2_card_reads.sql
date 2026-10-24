-- Definer only to reuse revoked private agenda helpers; owner is authenticated
-- before any financial read and every query is constrained to that personal space.
create function public.get_personal_cards(p_as_of date default null,p_horizon date default null,
 p_card_id uuid default null,p_before uuid default null,p_limit integer default 30,p_from date default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid; zone text; today date; cutoff date; horizon date; first_day date; cards jsonb:='[]'::jsonb; card record; agenda jsonb;
 transactions jsonb; invoices jsonb; due numeric:=0; total_due numeric:=0; total_credit numeric:=0;
 manual jsonb; cash numeric; cash_flow numeric; consumption numeric; credit numeric; cursor_revision bigint; more boolean; next_cursor uuid; settings jsonb;
begin
 sid:=private.personal_operation_space();select timezone into zone from public.financial_spaces where id=sid;
 today:=(statement_timestamp() at time zone zone)::date;cutoff:=coalesce(p_as_of,today);horizon:=coalesce(p_horizon,(cutoff+interval '1 month')::date);
 first_day:=coalesce(p_from,date_trunc('month',cutoff)::date);
 if cutoff not between date '1900-01-01' and today or horizon<cutoff or horizon>date '9999-12-31'
  or first_day<date '1900-01-01' or first_day>cutoff or p_limit is null or p_limit not between 1 and 50 then
  raise exception 'Consulta inválida' using errcode='22023',detail='INVALID_INPUT';end if;
 if p_card_id is not null and not exists(select 1 from public.credit_cards where space_id=sid and id=p_card_id) then
  raise exception 'Cartão indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE';end if;
 if p_before is not null then
  select o.revision into cursor_revision from public.card_transactions t join public.card_operations o on o.id=t.operation_id
   where t.space_id=sid and t.card_id=p_card_id and t.id=p_before;
  if not found then raise exception 'Cursor inválido' using errcode='22023',detail='INVALID_INPUT';end if;
 end if;
 for card in select c.*,(select max(o.revision) from public.card_operations o where o.card_id=c.id) as revision
   from public.credit_cards c where c.space_id=sid order by c.created_at,c.id loop
  agenda:=private.card_agenda(card.id,cutoff);invoices:=agenda->'invoices';
  select coalesce(sum((v->>'remaining_minor')::numeric) filter(where (v->>'due_on')::date<=horizon),0) into due from jsonb_array_elements(invoices) v;
  select coalesce(sum((v->>'remaining')::numeric),0) into credit from jsonb_array_elements(agenda->'credit_sources') v;
  total_due:=total_due+due;total_credit:=total_credit+credit;
  select jsonb_build_object('name',s.name,'limit_minor',s.limit_minor::text,'preferred_account_id',s.preferred_account_id,'archived',s.archived)
   into settings from public.card_settings s join public.card_operations o on o.id=s.operation_id where s.card_id=card.id order by o.revision desc limit 1;
  transactions:='[]'::jsonb;next_cursor:=null;
  if card.id=p_card_id then
   select count(*)>p_limit into more from (select 1 from public.card_transactions t join public.card_operations o on o.id=t.operation_id
    where t.card_id=card.id and t.effective_on<=cutoff and (p_before is null or (o.revision,t.id)<(cursor_revision,p_before)) limit p_limit+1) q;
   select coalesce(jsonb_agg(x.item order by x.revision desc,x.id desc),'[]') into transactions from (
    select t.id,o.revision,jsonb_build_object('id',t.id,'kind',t.kind,'entry_id',t.entry_id,'amount_minor',t.amount_minor::text,
     'effective_on',t.effective_on,'description',t.description,'account_id',t.account_id,'installment_count',t.installment_count,
     'purchase_root_id',t.purchase_root_id,'reversal_of',t.reversal_of,'revision',o.revision::text,
     'corrected',exists(select 1 from public.card_transactions rev where rev.reversal_of=t.id),
     'category_id',(select cl.category_id from public.card_classifications cl join public.card_operations cop on cop.id=cl.operation_id where cl.transaction_id=t.id order by cop.revision desc limit 1),
     'items',(select coalesce(jsonb_agg(jsonb_build_object('invoice_id',it.invoice_id,'index',it.installment_index,'amount_minor',it.amount_minor::text) order by it.installment_index),'[]') from public.card_items it where it.transaction_id=t.id)) as item
    from public.card_transactions t join public.card_operations o on o.id=t.operation_id
    where t.card_id=card.id and t.effective_on<=cutoff and (p_before is null or (o.revision,t.id)<(cursor_revision,p_before))
    order by o.revision desc,t.id desc limit p_limit) x;
   if more then next_cursor:=(transactions->(jsonb_array_length(transactions)-1)->>'id')::uuid;end if;
  end if;
  cards:=cards||jsonb_build_array(jsonb_build_object('id',card.id,'liability_account_id',card.liability_account_id,
   'revision',card.revision::text,'settings',settings,'agenda',agenda,'due_minor',due::text,'credit_minor',credit::text,
   'cycles',(select jsonb_agg(jsonb_build_object('id',v.id,'effective_from',v.effective_from,'closing_day',v.closing_day,'due_day',v.due_day) order by v.effective_from) from public.card_cycle_versions v where v.card_id=card.id),
   'transactions',transactions,'next_cursor',next_cursor));
 end loop;
 manual:=public.get_personal_period_summary(first_day,cutoff);
 cash:=(manual->>'closing_balance_minor')::numeric;
 select coalesce(sum(l.amount_minor::numeric),0) into consumption from public.journal_entries e
  join public.journal_lines l on l.space_id=e.space_id and l.entry_id=e.id
  join public.accounts a on a.space_id=l.space_id and a.id=l.account_id and a.kind='expense'
  where e.space_id=sid and e.effective_on between first_day and cutoff and e.kind in('card_purchase','card_refund','card_reversal');
 select coalesce(sum(l.amount_minor::numeric),0) into cash_flow from public.journal_entries e
  join public.journal_lines l on l.space_id=e.space_id and l.entry_id=e.id
  join public.accounts a on a.space_id=l.space_id and a.id=l.account_id and a.kind='asset'
  left join public.personal_corrections correction on correction.reversal_entry_id=e.id
  left join public.journal_entries original on original.id=correction.original_entry_id
  where e.space_id=sid and e.effective_on between first_day and cutoff and e.kind<>'opening' and original.kind is distinct from 'opening';
 return jsonb_build_object('version',1,'space_id',sid,'timezone',zone,'as_of',cutoff,'today',today,'horizon',horizon,'from',first_day,
  'cards',cards,'cash_minor',cash::text,'cash_flow_minor',cash_flow::text,'card_consumption_minor',consumption::text,'consumption_minor',(consumption+(manual->>'expense_minor')::numeric)::text,
  'card_obligations_minor',total_due::text,'card_credit_minor',total_credit::text,'projected_cash_minor',(cash-total_due)::text);
end $$;
revoke all on function public.get_personal_cards(date,date,uuid,uuid,integer,date) from public,anon,authenticated;
grant execute on function public.get_personal_cards(date,date,uuid,uuid,integer,date) to authenticated;
