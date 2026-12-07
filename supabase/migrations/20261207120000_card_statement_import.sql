-- Card bill import: one call previews or posts a whole bill through the existing card writer.
-- Each line gets a request id derived from card + line key, so the S2 writer's own
-- idempotency (card_operations.request_id) makes re-imports of CSV or OFX a no-op.
-- The writer (public.mutate_personal_card) is called, never changed.
create function public.import_personal_card_statement(p_card_id uuid,p_account_id uuid,p_lines jsonb,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare sid uuid; today date; n integer; l jsonb; i integer; j integer; k integer; rid uuid; day date; amt numeric; v_kind text;
 statuses text[]:=array[]::text[]; seen text[]:=array[]::text[]; posted integer:=0; rev bigint; root uuid; remaining numeric; pay numeric;
 inv jsonb; now_remaining numeric; invoice uuid; result jsonb:='[]'::jsonb;
begin
 sid:=private.personal_operation_space();
 if p_card_id is null or p_confirm is null or jsonb_typeof(p_lines) is distinct from 'array'
  or jsonb_array_length(p_lines) not between 1 and 500 then
  raise exception 'Pedido inválido' using errcode='22023',detail='INVALID_INPUT'; end if;
 perform 1 from public.credit_cards where id=p_card_id and space_id=sid;
 if not found then raise exception 'Cartão indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
 -- Same per-card lock the writer takes, so preview and posting see one consistent card.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s2:card:'||p_card_id::text,0));
 today:=(statement_timestamp() at time zone (select timezone from public.financial_spaces where id=sid))::date;
 n:=jsonb_array_length(p_lines);

 -- Pass 1: classify every line against the state before this call.
 j:=0;
 while j<n loop i:=j;j:=j+1;
  l:=p_lines->i;
  if jsonb_typeof(l) is distinct from 'object'
   or (l-array['key','kind','amount_minor','effective_on','description','target','accept_similar'])<>'{}'::jsonb
   or jsonb_typeof(l->'key') is distinct from 'string' or char_length(l->>'key') not between 1 and 400
   or l->>'kind' is null or l->>'kind' not in('purchase','payment','refund')
   or jsonb_typeof(l->'amount_minor') is distinct from 'string' or l->>'amount_minor' !~ '^[1-9][0-9]{0,14}$'
   or jsonb_typeof(l->'effective_on') is distinct from 'string' or l->>'effective_on' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
   or jsonb_typeof(l->'description') is distinct from 'string' or char_length(btrim(l->>'description')) not between 1 and 300
   or (l->>'kind'='refund' and (jsonb_typeof(l->'target') is distinct from 'string' or char_length(btrim(l->>'target')) not between 1 and 300))
   or (l ? 'accept_similar' and jsonb_typeof(l->'accept_similar') is distinct from 'boolean')
   or (l->>'key')=any(seen) then
   raise exception 'Linha de fatura inválida' using errcode='22023',detail='INVALID_INPUT'; end if;
  seen:=seen||(l->>'key');
  day:=(l->>'effective_on')::date;amt:=(l->>'amount_minor')::numeric;v_kind:=l->>'kind';
  rid:=md5('financeiro:card-import:v1:'||p_card_id::text||':'||(l->>'key'))::uuid;
  if exists(select 1 from public.card_operations where space_id=sid and request_id=rid) then statuses:=statuses||'already'::text;
  elsif day>today then statuses:=statuses||'future'::text;
  elsif v_kind='payment' and p_account_id is null then statuses:=statuses||'needs_account'::text;
  elsif v_kind='refund' and not exists(select 1 from public.card_transactions t where t.card_id=p_card_id and t.kind='purchase' and t.purchase_root_id=t.id
     and upper(btrim(t.description))=upper(btrim(l->>'target')) and t.effective_on<=day and t.amount_minor>=amt
     and not exists(select 1 from public.card_transactions r where r.reversal_of=t.id))
   and not exists(select 1 from jsonb_array_elements(p_lines) b where b->>'kind'='purchase' and upper(btrim(b->>'description'))=upper(btrim(l->>'target'))
     and (b->>'effective_on')<=(l->>'effective_on') and (b->>'amount_minor')::numeric>=amt) then statuses:=statuses||'unmatched'::text;
  elsif coalesce((l->>'accept_similar')::boolean,false)=false and exists(select 1 from public.card_transactions t where t.card_id=p_card_id and t.kind=v_kind
     and t.amount_minor=amt and t.effective_on between day-1 and day+1 and not exists(select 1 from public.card_transactions r where r.reversal_of=t.id)) then
   statuses:=statuses||'similar'::text;
  else statuses:=statuses||'new'::text; end if;
 end loop;

 -- Pass 2: post new lines by date; purchases before refunds before payments on the same day.
 if p_confirm then
  for l,i in select e.value,e.ordinality::integer from jsonb_array_elements(p_lines) with ordinality e
   order by e.value->>'effective_on',case e.value->>'kind' when 'purchase' then 0 when 'refund' then 1 else 2 end,e.ordinality loop
   continue when statuses[i]<>'new';
   day:=(l->>'effective_on')::date;amt:=(l->>'amount_minor')::numeric;
   rid:=md5('financeiro:card-import:v1:'||p_card_id::text||':'||(l->>'key'))::uuid;
   select coalesce(max(revision),0) into rev from public.card_operations where card_id=p_card_id;
   if l->>'kind'='purchase' then
    perform public.mutate_personal_card(rid,p_card_id,rev::text,'purchase',
     jsonb_build_object('amount_minor',l->>'amount_minor','effective_on',l->>'effective_on','description',btrim(l->>'description')));
   elsif l->>'kind'='refund' then
    select t.id into root from public.card_transactions t where t.card_id=p_card_id and t.kind='purchase' and t.purchase_root_id=t.id
     and upper(btrim(t.description))=upper(btrim(l->>'target')) and t.effective_on<=day and t.amount_minor>=amt
     and not exists(select 1 from public.card_transactions r where r.reversal_of=t.id) order by t.effective_on desc,t.id limit 1;
    if root is null then statuses[i]:='unmatched';continue; end if;
    perform public.mutate_personal_card(rid,p_card_id,rev::text,'refund',
     jsonb_build_object('amount_minor',l->>'amount_minor','effective_on',l->>'effective_on','description',btrim(l->>'description'),'purchase_root_id',root));
   else
    -- Payment settles the oldest known invoices first. What the app does not know
    -- (purchases from before the app) becomes one explicit purchase, then is paid.
    remaining:=amt;k:=0;
    for inv in select v from jsonb_array_elements(private.card_agenda(p_card_id,day)->'invoices') v
     where (v->>'remaining_minor')::numeric>0 order by v->>'due_on',v->>'closes_on' loop
     select (v->>'remaining_minor')::numeric into now_remaining from jsonb_array_elements(private.card_agenda(p_card_id,today)->'invoices') v where v->>'id'=inv->>'id';
     pay:=least(remaining,(inv->>'remaining_minor')::numeric,coalesce(now_remaining,0));
     continue when pay<=0;
     select coalesce(max(revision),0) into rev from public.card_operations where card_id=p_card_id;
     perform public.mutate_personal_card(case when k=0 then rid else md5(rid::text||':'||k)::uuid end,p_card_id,rev::text,'payment',
      jsonb_build_object('amount_minor',pay::text,'effective_on',l->>'effective_on','description',btrim(l->>'description'),'account_id',p_account_id,'invoice_id',inv->>'id'));
     remaining:=remaining-pay;k:=k+1;
     exit when remaining=0;
    end loop;
    if remaining>0 then
     select coalesce(max(revision),0) into rev from public.card_operations where card_id=p_card_id;
     perform public.mutate_personal_card(case when k=0 then rid else md5(rid::text||':'||k)::uuid end,p_card_id,rev::text,'purchase',
      jsonb_build_object('amount_minor',remaining::text,'effective_on',l->>'effective_on','description','Compras anteriores ao app (pagamento de fatura)'));
     k:=k+1;invoice:=private.card_invoice(p_card_id,day);
     select coalesce(max(revision),0) into rev from public.card_operations where card_id=p_card_id;
     perform public.mutate_personal_card(md5(rid::text||':'||k)::uuid,p_card_id,rev::text,'payment',
      jsonb_build_object('amount_minor',remaining::text,'effective_on',l->>'effective_on','description',btrim(l->>'description'),'account_id',p_account_id,'invoice_id',invoice));
    end if;
   end if;
   statuses[i]:='posted';posted:=posted+1;
  end loop;
 end if;

 select jsonb_agg(jsonb_build_object('key',p_lines->(g-1)->>'key','status',statuses[g]) order by g) into result from generate_series(1,n) g;
 return jsonb_build_object('lines',result,'posted',posted,'confirmed',p_confirm);
end $$;
revoke all on function public.import_personal_card_statement(uuid,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.import_personal_card_statement(uuid,uuid,jsonb,boolean) to authenticated;
