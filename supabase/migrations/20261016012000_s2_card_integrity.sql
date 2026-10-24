-- Complete-set validation, including privileged incomplete inserts and JWT changes.
create function private.require_card_integrity() returns trigger
language plpgsql security definer set search_path='' as $$
declare card uuid; c public.credit_cards; o public.card_operations; t public.card_transactions; orig public.card_transactions;
 e public.journal_entries; body jsonb; owner uuid; debt_sign integer; inv record; expected record;
 expected_count integer; expected_amount numeric; purpose uuid; expected_version uuid; item record;
begin
 if tg_table_name='journal_lines' then
  select id into card from public.credit_cards where liability_account_id=new.account_id;
  -- A new non-liability line can adulterate a managed entry after its receipt exists.
  if card is null then select card_id into card from public.card_transactions where entry_id=new.entry_id;end if;
 elsif tg_table_name='journal_entries' then
  select card_id into card from public.card_transactions where entry_id=new.id;
 elsif tg_table_name='card_items' then
  select card_id into card from public.card_transactions where id=new.transaction_id;
 elsif tg_table_name='card_classifications' then
  select card_id into card from public.card_transactions where id=new.transaction_id;
 elsif tg_table_name='credit_cards' then card:=new.id;
 else card:=new.card_id;end if;
 if card is null then
  if tg_table_name='journal_entries' then
   if new.kind in('card_refund','card_reversal') then
    raise exception 'Operação de cartão sem vínculo' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
  end if;
  return null;
 end if;
 select * into strict c from public.credit_cards where id=card;
 select owner_user_id into owner from public.financial_spaces where id=c.space_id;
 if c.created_by is distinct from owner or not exists(select 1 from public.accounts where id=c.liability_account_id and space_id=c.space_id and kind='liability')
  or (select count(*) from public.card_operations where card_id=card and action='create')<>1
  or not exists(select 1 from public.card_cycle_versions where card_id=card and effective_from=date '1900-01-01')
  or (select max(revision) from public.card_operations where card_id=card)<>(select count(*) from public.card_operations where card_id=card)
  or exists(select 1 from public.journal_lines l where l.account_id=c.liability_account_id and not exists
     (select 1 from public.card_transactions t2 where t2.entry_id=l.entry_id and t2.card_id=card)) then
  raise exception 'Cartão sem evidência completa' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
 for o in select * from public.card_operations where card_id=card loop
  if o.space_id<>c.space_id or o.created_by<>owner or o.request_payload->>'version' is distinct from '1'
   or o.request_payload->>'action' is distinct from o.action
   or o.request_payload->>'expected_revision' is distinct from (o.revision-1)::text
   or (o.action='create' and (o.revision<>1 or o.request_payload->>'card_id' is not null))
   or (o.action<>'create' and o.request_payload->>'card_id' is distinct from card::text)
   or o.result is distinct from (jsonb_build_object('version',1,'space_id',o.space_id,'card_id',o.card_id,'request_id',o.request_id,
    'operation_id',o.id,'action',o.action,'revision',o.revision::text,'replayed',false)||
     case when o.action in('purchase','payment','refund') then jsonb_build_object('transaction_id',
      (select id from public.card_transactions where operation_id=o.id and kind=o.action))
     when o.action='correct' then jsonb_build_object('original_transaction_id',o.request_payload->'data'->>'transaction_id',
      'reversal_transaction_id',(select id from public.card_transactions where operation_id=o.id and kind='reverse'),
      'transaction_id',(select id from public.card_transactions where operation_id=o.id and kind<>'reverse')) else '{}'::jsonb end)
   or not exists(select 1 from public.card_credit_audits a where a.operation_id=o.id and a.space_id=c.space_id and a.card_id=card
    and a.as_of=(o.created_at at time zone o.reference_timezone)::date
    and a.applications=private.card_agenda(card,a.as_of,o.revision)->'applications') then
   raise exception 'Recibo de cartão incompleto' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
  body:=o.request_payload->'data';
  if body is distinct from private.card_normalize(o.action,body) then raise exception 'Payload não canônico' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
  expected_count:=case when o.action in('purchase','payment','refund') then 1 when o.action='correct' then
    case when body->'replacement'='null'::jsonb then 1 else 2 end else 0 end;
  if (select count(*) from public.card_transactions where operation_id=o.id)<>expected_count then
   raise exception 'Partes de operação incompletas' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
  if o.action='correct' then
   select * into strict orig from public.card_transactions where id=(body->>'transaction_id')::uuid;
   if orig.card_id<>card or orig.kind='reverse' or exists(select 1 from public.card_transactions sub
    where sub.operation_id=o.id and sub.kind<>'reverse' and
     (sub.kind<>orig.kind or (sub.kind='purchase' and sub.purchase_root_id is distinct from orig.purchase_root_id)
      or (sub.kind='refund' and sub.purchase_root_id is distinct from orig.purchase_root_id)
      or (sub.kind='payment' and (select invoice_id from public.card_items where transaction_id=sub.id)
         is distinct from (select invoice_id from public.card_items where transaction_id=orig.id)))) then
    raise exception 'Substituto incompatível com original' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
  end if;
  if o.action in('create','settings') and not exists(select 1 from public.card_settings s where s.operation_id=o.id and s.card_id=card and s.space_id=c.space_id
   and s.name=body->>'name' and s.limit_minor::text is not distinct from body->>'limit_minor'
   and s.preferred_account_id::text is not distinct from body->>'preferred_account_id'
   and s.archived=coalesce((body->>'archived')::boolean,false)) then
   raise exception 'Configuração incompleta' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
  if o.action in('create','cycle') and not exists(select 1 from public.card_cycle_versions v where v.operation_id=o.id and v.card_id=card
   and v.space_id=c.space_id and v.closing_day=(body->>'closing_day')::integer and v.due_day=(body->>'due_day')::integer
   and v.effective_from=case when o.action='create' then date '1900-01-01' else (body->>'effective_from')::date end) then
   raise exception 'Versão incompleta' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
  expected_count:=case when o.action='classify' or o.action='purchase' or
   (o.action='correct' and body->'replacement'->>'kind'='purchase') then 1 else 0 end;
  if (select count(*) from public.card_classifications where operation_id=o.id)<>expected_count
   or exists(select 1 from public.card_classifications cl where cl.operation_id=o.id and
    (cl.space_id<>c.space_id or cl.transaction_id::text is distinct from
       (case when o.action='classify' then body->>'transaction_id' else o.result->>'transaction_id' end)
     or cl.category_id::text is distinct from
       (case when o.action='correct' then body->'replacement'->>'category_id' else body->>'category_id' end)
     or cl.reason is distinct from (case when o.action='classify' then body->>'reason' else 'Classificação inicial' end)))
   or (select count(*) from public.card_settings where operation_id=o.id)<>(case when o.action in('create','settings') then 1 else 0 end)
   or (select count(*) from public.card_cycle_versions where operation_id=o.id)<>(case when o.action in('create','cycle') then 1 else 0 end) then
   raise exception 'Metadados sem recibo correspondente' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
 end loop;
 for inv in select i.* from public.card_invoices i where i.card_id=card loop
  select * into expected from private.card_cycle(inv.cycle_version_id,inv.starts_on);
  if (inv.starts_on,inv.closes_on,inv.due_on) is distinct from (expected.starts_on,expected.closes_on,expected.due_on)
   or inv.space_id<>c.space_id or not exists(select 1 from public.card_cycle_versions v where v.id=inv.cycle_version_id and v.card_id=card)
   or not exists(select 1 from public.card_items where invoice_id=inv.id) then
   raise exception 'Fatura incompatível com ciclo' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
 end loop;
 for t in select * from public.card_transactions where card_id=card loop
  select * into strict e from public.journal_entries where id=t.entry_id;
  select * into strict o from public.card_operations where id=t.operation_id;
  body:=o.request_payload->'data';if o.action='correct' and t.kind<>'reverse' then body:=body->'replacement';end if;
  select tech.account_id into purpose from public.technical_accounts tech where tech.space_id=c.space_id and tech.purpose='general_expense';
  if t.space_id<>c.space_id or e.space_id<>c.space_id or o.card_id<>card or e.created_by<>owner
   or e.effective_on<>t.effective_on or e.description<>t.description or e.idempotency_key<>'s2:v1:'||t.id::text
   or (select count(*) from public.journal_lines where entry_id=t.entry_id)<>2
   or (select sum(amount_minor::numeric) from public.journal_lines where entry_id=t.entry_id)<>0 then
   raise exception 'Diário de cartão incompatível' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
  if t.kind='reverse' then
   select * into strict orig from public.card_transactions where id=t.reversal_of;
   if o.action<>'correct' or body->>'transaction_id'<>orig.id::text or t.card_id<>orig.card_id or orig.kind='reverse'
    or e.kind<>'card_reversal' or t.effective_on<>orig.effective_on or t.amount_minor<>orig.amount_minor
    or t.description<>body->>'reason' or t.account_id<>orig.account_id or t.installment_count<>orig.installment_count
    or exists((select account_id,amount_minor from public.journal_lines where entry_id=t.entry_id)
     except(select account_id,-amount_minor from public.journal_lines where entry_id=orig.entry_id))
    or exists((select invoice_id,installment_index,amount_minor from public.card_items where transaction_id=t.id)
     except(select invoice_id,installment_index,-amount_minor from public.card_items where transaction_id=orig.id))
    or (select count(*) from public.card_items where transaction_id=t.id)<>(select count(*) from public.card_items where transaction_id=orig.id) then
    raise exception 'Inversão incompatível' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
  else
   debt_sign:=case when t.kind='purchase' then 1 else -1 end;
   if e.kind<>(case t.kind when 'purchase' then 'card_purchase' when 'payment' then 'card_payment' else 'card_refund' end)
    or t.amount_minor::text<>body->>'amount_minor' or t.effective_on::text<>body->>'effective_on' or t.description<>body->>'description'
    or (t.kind in('purchase','refund') and t.account_id<>purpose)
    or (t.kind='payment' and (t.account_id::text<>body->>'account_id' or not exists(select 1 from public.accounts where id=t.account_id and kind='asset')))
    or not exists(select 1 from public.journal_lines where entry_id=t.entry_id and account_id=c.liability_account_id and amount_minor=-debt_sign*t.amount_minor)
    or not exists(select 1 from public.journal_lines where entry_id=t.entry_id and account_id=t.account_id and amount_minor=debt_sign*t.amount_minor) then
    raise exception 'Partidas de cartão incompatíveis' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
   if (t.kind='purchase' and o.action='purchase' and t.purchase_root_id<>t.id)
    or (t.kind='refund' and t.purchase_root_id::text<>body->>'purchase_root_id')
    or (t.purchase_root_id is not null and not exists(select 1 from public.card_transactions root
     where root.id=t.purchase_root_id and root.space_id=c.space_id and root.card_id=card and root.kind='purchase' and root.purchase_root_id=root.id)) then
    raise exception 'Vínculo de compra incompatível' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
   expected_count:=case when t.kind='purchase' then (body->>'installment_count')::integer else 1 end;
   if t.installment_count<>expected_count or (select count(*) from public.card_items where transaction_id=t.id)<>expected_count
    or (select sum(amount_minor::numeric) from public.card_items where transaction_id=t.id)<>debt_sign*t.amount_minor then
    raise exception 'Agenda incompatível' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
   select v.id into expected_version from public.card_cycle_versions v join public.card_operations config on config.id=v.operation_id
    where v.card_id=card and v.effective_from<=t.effective_on and config.revision<=o.revision order by v.effective_from desc limit 1;
   for item in select it.*,i.card_id as invoice_card,i.cycle_version_id,i.starts_on,i.closes_on,i.due_on from public.card_items it
    join public.card_invoices i on i.id=it.invoice_id where it.transaction_id=t.id loop
    if item.invoice_card<>card or item.space_id<>c.space_id then raise exception 'Fatura de outro cartão' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
    if t.kind='purchase' then
     select * into expected from private.card_cycle(item.cycle_version_id,t.effective_on,item.installment_index-1);
     expected_amount:=t.amount_minor/expected_count+case when item.installment_index<=t.amount_minor%expected_count then 1 else 0 end;
     if item.cycle_version_id is distinct from expected_version or item.installment_index>expected_count or item.amount_minor<>expected_amount
      or (item.starts_on,item.closes_on,item.due_on) is distinct from (expected.starts_on,expected.closes_on,expected.due_on) then
      raise exception 'Parcela adulterada' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
    elsif t.kind='payment' and item.invoice_id::text<>body->>'invoice_id' then
     raise exception 'Alocação adulterada' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
    if t.kind='refund' then
     select * into expected from private.card_cycle(expected_version,t.effective_on);
     if item.cycle_version_id is distinct from expected_version or (item.starts_on,item.closes_on,item.due_on)
      is distinct from (expected.starts_on,expected.closes_on,expected.due_on) then
      raise exception 'Estorno fora do ciclo' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
    end if;
   end loop;
  end if;
 end loop;
 if exists(select 1 from public.card_transactions root where root.card_id=card and root.kind='purchase' and root.purchase_root_id=root.id and
  (select coalesce(sum(case when tr.kind='purchase' then tr.amount_minor when tr.kind='refund' then -tr.amount_minor
    when prior.kind='purchase' then -tr.amount_minor when prior.kind='refund' then tr.amount_minor else 0 end),0)
   from public.card_transactions tr left join public.card_transactions prior on prior.id=tr.reversal_of
   where tr.card_id=card and (tr.purchase_root_id=root.id or prior.purchase_root_id=root.id))<0) then
  raise exception 'Estornos excedem compra válida' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
 -- Any independent classification requires its own immutable operation receipt.
 if exists(select 1 from public.card_classifications cl join public.card_operations cop on cop.id=cl.operation_id
   join public.card_transactions tr on tr.id=cl.transaction_id left join public.categories cat on cat.id=cl.category_id
   where tr.card_id=card and (cl.space_id<>c.space_id or cop.card_id<>card or tr.kind<>'purchase'
    or (cl.category_id is not null and (cat.space_id<>c.space_id or cat.kind<>'expense'))
    or cop.action not in('purchase','correct','classify'))) then
  raise exception 'Classificação incompatível' using errcode='23514',detail='CARD_OPERATION_INTEGRITY_ERROR';end if;
 return null;
end $$;
do $$ declare t text;begin
 foreach t in array array['credit_cards','card_operations','card_settings','card_cycle_versions','card_invoices',
  'card_transactions','card_items','card_classifications','card_credit_audits','journal_entries','journal_lines'] loop
  execute format('create constraint trigger card_integrity after insert on public.%I deferrable initially deferred for each row execute function private.require_card_integrity()',t);
 end loop;
end $$;
revoke all on all functions in schema private from public,anon,authenticated;
