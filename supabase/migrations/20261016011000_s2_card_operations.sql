-- Requests carry canonical JSON monetary strings and an optimistic card revision.
create function private.card_normalize(p_action text,p_data jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare d jsonb:=p_data; allowed text[]; k text; n numeric; replacement jsonb;
begin
 if jsonb_typeof(d) is distinct from 'object' then raise exception 'shape'; end if;
 case p_action
 when 'create' then allowed:=array['name','closing_day','due_day','limit_minor','preferred_account_id'];
 when 'settings' then allowed:=array['name','limit_minor','preferred_account_id','archived'];
 when 'cycle' then allowed:=array['closing_day','due_day','effective_from'];
 when 'purchase' then allowed:=array['amount_minor','effective_on','description','installment_count','category_id'];
 when 'payment' then allowed:=array['amount_minor','effective_on','description','account_id','invoice_id'];
 when 'refund' then allowed:=array['amount_minor','effective_on','description','purchase_root_id'];
 when 'classify' then allowed:=array['transaction_id','category_id','reason'];
 when 'correct' then allowed:=array['transaction_id','reason','replacement'];
 else raise exception 'action';end case;
 if (d-allowed)<>'{}'::jsonb then raise exception 'keys'; end if;
 for k in select jsonb_object_keys(d) loop
  if k in('name','description','reason') then
   if jsonb_typeof(d->k)<>'string' then raise exception 'text'; end if;
   d:=jsonb_set(d,array[k],to_jsonb(btrim(d->>k)));
  elsif k in('amount_minor','limit_minor') and d->k<>'null'::jsonb then
   if jsonb_typeof(d->k)<>'string' or d->>k !~ '^[1-9][0-9]{0,14}$' or (d->>k)::numeric>900000000000000 then raise exception 'money'; end if;
  elsif k in('closing_day','due_day','installment_count') then
   if jsonb_typeof(d->k)<>'number' or d->>k !~ '^[1-9][0-9]{0,2}$' then raise exception 'integer'; end if;
   n:=(d->>k)::numeric;
   if n>(case when k='installment_count' then 120 else 31 end) then raise exception 'integer'; end if;
  elsif k in('effective_on','effective_from') then
   if jsonb_typeof(d->k)<>'string' or d->>k !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or (d->>k)::date not between date '1900-01-01' and date '9999-12-31' then raise exception 'date'; end if;
  elsif k in('category_id','account_id','invoice_id','preferred_account_id','transaction_id','purchase_root_id') and d->k<>'null'::jsonb then
   if jsonb_typeof(d->k)<>'string' then raise exception 'uuid'; end if;
   d:=jsonb_set(d,array[k],to_jsonb((d->>k)::uuid::text));
  end if;
 end loop;
 if p_action in('create','settings') then
  if char_length(d->>'name') not between 1 and 100 or d->>'name' is null then raise exception 'name'; end if;
  d:=jsonb_build_object('name',d->>'name','limit_minor',d->>'limit_minor','preferred_account_id',d->>'preferred_account_id')||
   case when p_action='create' then jsonb_build_object('closing_day',d->'closing_day','due_day',d->'due_day')
   else jsonb_build_object('archived',coalesce(d->'archived','false'::jsonb)) end;
  if p_action='settings' and jsonb_typeof(d->'archived')<>'boolean' then raise exception 'boolean'; end if;
 end if;
 if p_action in('create','cycle') and (d->>'closing_day' is null or d->>'due_day' is null) then raise exception 'days'; end if;
 if p_action='cycle' and d->>'effective_from' is null then raise exception 'date'; end if;
 if p_action in('purchase','payment','refund') then
  if d->>'amount_minor' is null or d->>'effective_on' is null then raise exception 'fields'; end if;
  d:=jsonb_build_object('amount_minor',d->>'amount_minor','effective_on',d->>'effective_on','description',coalesce(d->>'description',''))||
   case p_action when 'purchase' then jsonb_build_object('installment_count',coalesce(d->'installment_count','1'::jsonb),'category_id',d->>'category_id')
   when 'payment' then jsonb_build_object('account_id',d->>'account_id','invoice_id',d->>'invoice_id')
   else jsonb_build_object('purchase_root_id',d->>'purchase_root_id') end;
  if char_length(d->>'description')>300 or (p_action='purchase' and ((d->>'installment_count')::integer is null or (d->>'installment_count')::integer>(d->>'amount_minor')::numeric))
   or (p_action='payment' and (d->>'account_id' is null or d->>'invoice_id' is null))
   or (p_action='refund' and (d->>'purchase_root_id' is null or char_length(d->>'description')=0)) then raise exception 'fields'; end if;
 end if;
 if p_action in('correct','classify') then
  if d->>'transaction_id' is null or d->>'reason' is null or char_length(d->>'reason') not between 1 and 300 then raise exception 'reason'; end if;
  if p_action='classify' then d:=d||jsonb_build_object('category_id',d->>'category_id');
  else
   replacement:=d->'replacement';
   if replacement is not null and replacement<>'null'::jsonb then
    replacement:=jsonb_build_object('kind',replacement->>'kind')||private.card_normalize(replacement->>'kind',replacement-'kind');
   end if;
   d:=d||jsonb_build_object('replacement',replacement);
  end if;
 end if;
 return d;
exception when others then raise exception 'Campos de cartão inválidos' using errcode='22023',detail='INVALID_INPUT';
end $$;

create function private.card_post(p_transaction uuid,p_card uuid,p_operation uuid,p_kind text,p_data jsonb,p_root uuid default null)
returns void language plpgsql set search_path='' as $$
declare c public.credit_cards; sid uuid; amount bigint:=(p_data->>'amount_minor')::bigint; day date:=(p_data->>'effective_on')::date;
 account uuid; entry uuid:=gen_random_uuid(); invoice uuid; debt numeric; current_debt numeric; root uuid:=p_root;
 count_parts integer:=coalesce((p_data->>'installment_count')::integer,1); part bigint; category uuid;
begin
 select * into strict c from public.credit_cards where id=p_card;sid:=c.space_id;
 perform private.validate_operation_date(sid,day);
 if p_kind='payment' then
  account:=(p_data->>'account_id')::uuid;invoice:=(p_data->>'invoice_id')::uuid;
  perform 1 from public.accounts where space_id=sid and id=account and kind='asset' and archived_at is null for share;
  if not found or not exists(select 1 from public.card_invoices where space_id=sid and card_id=p_card and id=invoice) then
   raise exception 'Conta/fatura indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
  select (v->>'remaining_minor')::numeric into debt from jsonb_array_elements(private.card_agenda(p_card,day)->'invoices') v where v->>'id'=invoice::text;
  select (v->>'remaining_minor')::numeric into current_debt from jsonb_array_elements(private.card_agenda(p_card,
    (statement_timestamp() at time zone (select timezone from public.financial_spaces where id=sid))::date)->'invoices') v where v->>'id'=invoice::text;
  if amount>least(coalesce(debt,0),coalesce(current_debt,0)) then raise exception 'Pagamento excede obrigação' using errcode='22023',detail='PAYMENT_EXCEEDS_OUTSTANDING'; end if;
  entry:=public.post_financial_event(sid,'card_payment',c.liability_account_id,account,amount,day,p_data->>'description','s2:v1:'||p_transaction::text);
 else
  select account_id into account from public.technical_accounts where space_id=sid and purpose='general_expense';
  if p_kind='purchase' then
   root:=coalesce(root,p_transaction);
   entry:=public.post_financial_event(sid,'card_purchase',account,c.liability_account_id,amount,day,p_data->>'description','s2:v1:'||p_transaction::text);
  elsif p_kind='refund' then
   root:=(p_data->>'purchase_root_id')::uuid;
   if not exists(select 1 from public.card_transactions where id=root and card_id=p_card and kind='purchase' and purchase_root_id=id)
    or exists(select 1 from public.card_transactions purchase where purchase.card_id=p_card and purchase.purchase_root_id=root and purchase.kind='purchase' and purchase.effective_on>day
     and not exists(select 1 from public.card_transactions reversed where reversed.reversal_of=purchase.id)) then
    raise exception 'Compra indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
   select coalesce(sum(case when t.kind='purchase' then t.amount_minor when t.kind='refund' then -t.amount_minor
     when orig.kind='purchase' then -t.amount_minor when orig.kind='refund' then t.amount_minor else 0 end),0)
    into debt from public.card_transactions t left join public.card_transactions orig on orig.id=t.reversal_of
    where t.card_id=p_card and (t.purchase_root_id=root or orig.purchase_root_id=root);
   if amount>debt then raise exception 'Estorno excede compra' using errcode='22023',detail='REFUND_EXCEEDS_PURCHASE'; end if;
   insert into public.journal_entries(id,space_id,kind,effective_on,description,idempotency_key,request_fingerprint,origin,created_by)
    values(entry,sid,'card_refund',day,p_data->>'description','s2:v1:'||p_transaction::text,md5(p_data::text),'manual',auth.uid());
   insert into public.journal_lines(space_id,entry_id,account_id,amount_minor) values(sid,entry,c.liability_account_id,amount),(sid,entry,account,-amount);
   invoice:=private.card_invoice(p_card,day);
  else raise exception 'Natureza inválida' using errcode='22023',detail='INVALID_INPUT'; end if;
 end if;
 insert into public.card_transactions(id,space_id,card_id,operation_id,entry_id,kind,amount_minor,effective_on,description,account_id,installment_count,purchase_root_id)
  values(p_transaction,sid,p_card,p_operation,entry,p_kind,amount,day,p_data->>'description',account,count_parts,root);
 if p_kind='purchase' then
  for i in 1..count_parts loop
   part:=amount/count_parts+case when i<=amount%count_parts then 1 else 0 end;
   insert into public.card_items(space_id,transaction_id,invoice_id,installment_index,amount_minor)
    values(sid,p_transaction,private.card_invoice(p_card,day,i-1),i,part);
  end loop;
  category:=(p_data->>'category_id')::uuid;
  if category is not null then
   perform 1 from public.categories where id=category and space_id=sid and kind='expense' and archived_at is null for share;
   if not found then raise exception 'Categoria indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
  end if;
  insert into public.card_classifications(space_id,transaction_id,operation_id,category_id,reason) values(sid,p_transaction,p_operation,category,'Classificação inicial');
 else
  insert into public.card_items(space_id,transaction_id,invoice_id,installment_index,amount_minor) values(sid,p_transaction,invoice,1,-amount);
 end if;
end $$;

create function public.mutate_personal_card(p_request_id uuid,p_card_id uuid,p_expected_revision text,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare sid uuid; d jsonb; payload jsonb; op public.card_operations; settings public.card_settings;
 current_revision bigint; operation uuid:=gen_random_uuid(); card uuid:=p_card_id; account uuid; tx uuid:=gen_random_uuid(); reversed uuid;
 entry uuid; original public.card_transactions; root uuid; day date; today date; refundable numeric;
 version public.card_cycle_versions; receipt jsonb; replacement jsonb; reason text;
begin
 sid:=private.personal_operation_space(); d:=private.card_normalize(p_action,p_data);
 if p_request_id is null or p_expected_revision is null or p_expected_revision !~ '^(0|[1-9][0-9]{0,14})$'
  or (p_action='create') is distinct from (p_card_id is null) then raise exception 'Pedido inválido' using errcode='22023',detail='INVALID_INPUT'; end if;
 payload:=jsonb_build_object('version',1,'card_id',p_card_id,'expected_revision',p_expected_revision,'action',p_action,'data',d);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s2:request:'||sid::text||':'||p_request_id::text,0));
 select * into op from public.card_operations where space_id=sid and request_id=p_request_id;
 if found then
  if op.request_payload is distinct from payload then raise exception 'Pedido divergente' using errcode='23505',detail='IDEMPOTENCY_CONFLICT'; end if;
  return op.result||jsonb_build_object('replayed',true);
 end if;
 today:=(statement_timestamp() at time zone (select timezone from public.financial_spaces where id=sid))::date;
 if p_action='create' then
  if p_expected_revision<>'0' then raise exception 'Revisão inválida' using errcode='22023',detail='INVALID_INPUT'; end if;
  card:=gen_random_uuid();account:=gen_random_uuid();current_revision:=0;
  insert into public.accounts(id,space_id,kind,name) values(account,sid,'liability',d->>'name');
  insert into public.credit_cards(id,space_id,liability_account_id,created_by) values(card,sid,account,auth.uid());
 else
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s2:card:'||card::text,0));
  perform 1 from public.credit_cards where space_id=sid and id=card;
  if not found then raise exception 'Cartão indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
  select max(revision) into current_revision from public.card_operations where card_id=card;
  if current_revision::text<>p_expected_revision then raise exception 'Revisão desatualizada' using errcode='55000',detail='CARD_REVISION_CONFLICT'; end if;
  select s.* into settings from public.card_settings s join public.card_operations o on o.id=s.operation_id where s.card_id=card order by o.revision desc limit 1;
  if settings.archived and p_action in('purchase','cycle') then raise exception 'Cartão arquivado' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
 end if;
 receipt:=jsonb_build_object('version',1,'space_id',sid,'card_id',card,'request_id',p_request_id,'operation_id',operation,
   'action',p_action,'revision',(current_revision+1)::text,'replayed',false);
 if p_action in('purchase','payment','refund') then receipt:=receipt||jsonb_build_object('transaction_id',tx);end if;
 if p_action='correct' then
  select * into original from public.card_transactions where space_id=sid and card_id=card and id=(d->>'transaction_id')::uuid;
  if not found or original.kind='reverse' then raise exception 'Registro indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
  if exists(select 1 from public.card_transactions where reversal_of=original.id) then raise exception 'Já corrigido' using errcode='55000',detail='ALREADY_CORRECTED'; end if;
  replacement:=d->'replacement';if replacement='null'::jsonb then replacement:=null;end if;
  if replacement is not null and replacement->>'kind'<>original.kind then raise exception 'Natureza do substituto inválida' using errcode='22023',detail='INVALID_INPUT'; end if;
  reversed:=gen_random_uuid();
  receipt:=receipt||jsonb_build_object('original_transaction_id',original.id,'reversal_transaction_id',reversed,'transaction_id',case when replacement is null then null else tx end);
 end if;
 insert into public.card_operations(id,space_id,card_id,request_id,revision,action,request_payload,result,reference_timezone,created_by,created_at)
  values(operation,sid,card,p_request_id,current_revision+1,p_action,payload,receipt,(select timezone from public.financial_spaces where id=sid),auth.uid(),statement_timestamp());
 if p_action in('create','settings') then
  account:=(d->>'preferred_account_id')::uuid;
  if account is not null then
   perform 1 from public.accounts where space_id=sid and id=account and kind='asset' and archived_at is null for share;
   if not found then raise exception 'Conta indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
  end if;
  insert into public.card_settings(space_id,card_id,operation_id,name,limit_minor,preferred_account_id,archived)
   values(sid,card,operation,d->>'name',(d->>'limit_minor')::bigint,account,coalesce((d->>'archived')::boolean,false));
 end if;
 if p_action in('create','cycle') then
  day:=case when p_action='create' then date '1900-01-01' else (d->>'effective_from')::date end;
  if p_action='cycle' then
   select * into version from public.card_cycle_versions where card_id=card order by effective_from desc limit 1;
   if day<=today or day<=version.effective_from or private.card_date_in_month(day,version.closing_day)<>day then
    raise exception 'Vigência deve ser um fechamento futuro da configuração anterior' using errcode='22023',detail='INVALID_INPUT'; end if;
  end if;
  insert into public.card_cycle_versions(space_id,card_id,operation_id,effective_from,closing_day,due_day)
   values(sid,card,operation,day,(d->>'closing_day')::integer,(d->>'due_day')::integer);
 end if;
 if p_action in('purchase','payment','refund') then perform private.card_post(tx,card,operation,p_action,d);end if;
 if p_action='correct' then
  reason:=d->>'reason';entry:=gen_random_uuid();
  insert into public.journal_entries(id,space_id,kind,effective_on,description,idempotency_key,request_fingerprint,origin,created_by)
   values(entry,sid,'card_reversal',original.effective_on,reason,'s2:v1:'||reversed::text,md5(payload::text),'system',auth.uid());
  insert into public.journal_lines(space_id,entry_id,account_id,amount_minor) select sid,entry,account_id,-amount_minor from public.journal_lines where entry_id=original.entry_id;
  insert into public.card_transactions(id,space_id,card_id,operation_id,entry_id,kind,amount_minor,effective_on,description,account_id,installment_count,reversal_of)
   values(reversed,sid,card,operation,entry,'reverse',original.amount_minor,original.effective_on,reason,original.account_id,original.installment_count,original.id);
  insert into public.card_items(space_id,transaction_id,invoice_id,installment_index,amount_minor)
   select sid,reversed,invoice_id,installment_index,-amount_minor from public.card_items where transaction_id=original.id;
  if original.kind='purchase' then
   root:=original.purchase_root_id;
   select coalesce(sum(case when r.kind='refund' then r.amount_minor else -r.amount_minor end),0) into refundable
    from public.card_transactions r left join public.card_transactions prev on prev.id=r.reversal_of
    where r.card_id=card and (r.kind='refund' and r.purchase_root_id=root or r.kind='reverse' and prev.kind='refund' and prev.purchase_root_id=root);
   if coalesce((replacement->>'amount_minor')::numeric,0)<refundable then
    raise exception 'Estorno vinculado incompatível' using errcode='22023',detail='REFUND_DEPENDENCY_CONFLICT'; end if;
   if replacement is not null and exists(select 1 from public.card_transactions refund where refund.kind='refund' and refund.purchase_root_id=root
     and refund.effective_on<(replacement->>'effective_on')::date and not exists(select 1 from public.card_transactions inverse where inverse.reversal_of=refund.id)) then
    raise exception 'Compra posterior a estorno vinculado' using errcode='22023',detail='REFUND_DEPENDENCY_CONFLICT'; end if;
  elsif replacement is not null and original.kind='payment' then
   if (replacement->>'invoice_id')::uuid is distinct from (select invoice_id from public.card_items where transaction_id=original.id) then
    raise exception 'Substituto deve manter fatura' using errcode='22023',detail='INVALID_INPUT'; end if;
  elsif replacement is not null and original.kind='refund' and (replacement->>'purchase_root_id')::uuid is distinct from original.purchase_root_id then
   raise exception 'Substituto deve manter compra' using errcode='22023',detail='INVALID_INPUT';
  end if;
  if replacement is not null then perform private.card_post(tx,card,operation,original.kind,replacement-'kind',case when original.kind='purchase' then root else null end);end if;
 end if;
 if p_action='classify' then
  select * into original from public.card_transactions where id=(d->>'transaction_id')::uuid and card_id=card and kind='purchase';
  if not found then raise exception 'Compra indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
  if d->>'category_id' is not null then
   perform 1 from public.categories where id=(d->>'category_id')::uuid and space_id=sid and kind='expense' and archived_at is null for share;
   if not found then raise exception 'Categoria indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
  end if;
  insert into public.card_classifications(space_id,transaction_id,operation_id,category_id,reason)
   values(sid,original.id,operation,(d->>'category_id')::uuid,d->>'reason');
 end if;
 insert into public.card_credit_audits(space_id,card_id,operation_id,as_of,applications)
  values(sid,card,operation,today,private.card_agenda(card,today,current_revision+1)->'applications');
 return receipt;
end $$;
revoke all on function public.mutate_personal_card(uuid,uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.mutate_personal_card(uuid,uuid,text,text,jsonb) to authenticated;
revoke all on all functions in schema private from public,anon,authenticated;
