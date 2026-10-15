-- Approved S1-D: explicit reversal, original civil date, immutable audit trail.
alter table public.journal_entries drop constraint journal_entries_kind_check;
alter table public.journal_entries add constraint journal_entries_kind_check check
  (kind in ('opening','income','expense','transfer','card_purchase','card_payment','reversal'));

-- The correction record is also the dedicated immutable request receipt.
create table public.personal_corrections (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.personal_space_bootstraps(space_id),
  request_id uuid not null,
  request_payload jsonb not null,
  original_entry_id uuid not null,
  reversal_entry_id uuid not null,
  replacement_entry_id uuid,
  replacement_request_id uuid,
  reason text not null check(reason=btrim(reason) and char_length(reason) between 1 and 300),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique(space_id,id),unique(space_id,request_id),unique(space_id,original_entry_id),
  unique(space_id,reversal_entry_id),unique(space_id,replacement_entry_id),
  foreign key(space_id,original_entry_id) references public.journal_entries(space_id,id),
  foreign key(space_id,reversal_entry_id) references public.journal_entries(space_id,id),
  foreign key(space_id,replacement_entry_id) references public.journal_entries(space_id,id),
  check(original_entry_id<>reversal_entry_id and (replacement_entry_id is null or replacement_entry_id not in(original_entry_id,reversal_entry_id))),
  check(jsonb_typeof(request_payload)='object' and request_payload->>'version'='1')
);
create index personal_corrections_author_idx on public.personal_corrections(created_by);
alter table public.personal_corrections enable row level security;
create policy corrections_owner_read on public.personal_corrections for select to authenticated using
  (exists(select 1 from public.financial_spaces s where s.id=space_id and s.owner_user_id=(select auth.uid())));
revoke all on public.personal_corrections from public,anon,authenticated;
grant select on public.personal_corrections to authenticated;
create trigger correction_immutable before update or delete on public.personal_corrections
for each row execute function private.deny_operation_mutation();

create function private.correction_result(c public.personal_corrections,p_replayed boolean) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('version',1,'operation','movement_correct','space_id',c.space_id,
    'request_id',c.request_id,'original_entry_id',c.original_entry_id,'reversal_entry_id',c.reversal_entry_id,
    'replacement_entry_id',c.replacement_entry_id,'replayed',p_replayed);
$$;

create function public.correct_personal_movement(p_request_id uuid,p_entry_id uuid,p_reason text,p_replacement jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare sid uuid; payload jsonb; c public.personal_corrections; original public.journal_entries;
  replacement jsonb; reversal uuid:=gen_random_uuid(); substitute uuid; subrequest uuid;
  replacement_kind text; account uuid; destination uuid; category uuid; amount bigint; day date; description text;
  original_asset uuid; equity uuid; result jsonb;
  debit_kind text;credit_kind text;
begin
  sid:=private.personal_operation_space();
  if p_request_id is null or p_entry_id is null or p_reason is null or char_length(btrim(p_reason)) not between 1 and 300 then
    raise exception 'Pedido inválido' using errcode='22023',detail='INVALID_INPUT'; end if;
  if p_replacement is not null and p_replacement<>'null'::jsonb then
    begin
      if jsonb_typeof(p_replacement)<>'object' or p_replacement->>'version' is distinct from '1'
        or (p_replacement-array['version','kind','account_id','destination_account_id','category_id','amount_minor','effective_on','description'])<>'{}'::jsonb
        or jsonb_typeof(p_replacement->'amount_minor') is distinct from 'string'
        or p_replacement->>'amount_minor' !~ '^(0|[1-9][0-9]{0,14})$'
        or jsonb_typeof(p_replacement->'effective_on') is distinct from 'string'
        or p_replacement->>'effective_on' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        or jsonb_typeof(p_replacement->'account_id') is distinct from 'string'
        or (p_replacement ? 'description' and jsonb_typeof(p_replacement->'description') is distinct from 'string') then raise exception 'shape'; end if;
      replacement_kind:=p_replacement->>'kind';account:=(p_replacement->>'account_id')::uuid;
      destination:=(p_replacement->>'destination_account_id')::uuid;category:=(p_replacement->>'category_id')::uuid;
      amount:=(p_replacement->>'amount_minor')::bigint;day:=(p_replacement->>'effective_on')::date;
      description:=btrim(coalesce(p_replacement->>'description',''));
      if replacement_kind is null or replacement_kind not in('opening','income','expense','transfer') or account is null
        or amount>900000000000000 or day not between date '1900-01-01' and date '9999-12-31' or char_length(description)>300
        or (replacement_kind='transfer' and (destination is null or destination=account or category is not null))
        or (replacement_kind<>'transfer' and destination is not null) or (replacement_kind='opening' and category is not null)
        or (replacement_kind<>'opening' and amount=0) then raise exception 'fields'; end if;
      replacement:=jsonb_build_object('version',1,'kind',replacement_kind,'account_id',account,'destination_account_id',destination,
        'amount_minor',amount::text,'effective_on',day::text,'description',description,'category_id',category);
    exception when others then raise exception 'Substituto inválido' using errcode='22023',detail='INVALID_INPUT'; end;
  end if;
  payload:=jsonb_build_object('version',1,'entry_id',p_entry_id,'reason',btrim(p_reason),'replacement',replacement);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s1d:request:'||sid::text||':'||p_request_id::text,0));
  select * into c from public.personal_corrections where space_id=sid and request_id=p_request_id;
  if found then
    if c.request_payload is distinct from payload then raise exception 'Pedido divergente' using errcode='23505',detail='IDEMPOTENCY_CONFLICT'; end if;
    return private.correction_result(c,true);
  end if;
  select * into original from public.journal_entries where space_id=sid and id=p_entry_id;
  if not found or original.kind not in('opening','income','expense','transfer')
    or original.effective_on<date '1900-01-01'
    or (select count(*) from public.journal_lines where space_id=sid and entry_id=p_entry_id)<>2
    or (select count(*) from public.journal_lines where space_id=sid and entry_id=p_entry_id and amount_minor>0)<>1 then
    raise exception 'Registro indisponível para correção' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
  select a.kind into debit_kind from public.journal_lines l join public.accounts a on a.space_id=l.space_id and a.id=l.account_id
    where l.space_id=sid and l.entry_id=p_entry_id and l.amount_minor>0;
  select a.kind into credit_kind from public.journal_lines l join public.accounts a on a.space_id=l.space_id and a.id=l.account_id
    where l.space_id=sid and l.entry_id=p_entry_id and l.amount_minor<0;
  if exists(select 1 from public.journal_lines where space_id=sid and entry_id=p_entry_id and abs(amount_minor::numeric)>900000000000000)
    or not ((original.kind='opening' and debit_kind='asset' and credit_kind='equity')
      or (original.kind='income' and debit_kind='asset' and credit_kind='income')
      or (original.kind='expense' and debit_kind='expense' and credit_kind='asset')
      or (original.kind='transfer' and debit_kind='asset' and credit_kind='asset')) then
    raise exception 'Formato indisponível para correção' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
  perform private.validate_operation_date(sid,original.effective_on);
  if replacement is not null then
    perform private.validate_operation_date(sid,day);
    if original.kind='opening' then
      select l.account_id into original_asset from public.journal_lines l join public.accounts a on a.space_id=l.space_id and a.id=l.account_id
        where l.space_id=sid and l.entry_id=p_entry_id and a.kind='asset';
      if replacement_kind<>'opening' or account is distinct from original_asset then raise exception 'Abertura exige o mesmo ativo' using errcode='22023',detail='INVALID_INPUT'; end if;
    elsif replacement_kind='opening' then raise exception 'Substituto inválido' using errcode='22023',detail='INVALID_INPUT'; end if;
    -- Same category -> accounts order as S1-C, before serializing the original.
    if category is not null then perform 1 from public.categories where space_id=sid and id=category for share; end if;
  end if;
  perform 1 from public.accounts a where a.space_id=sid and (a.id in
    (select account_id from public.journal_lines where space_id=sid and entry_id=p_entry_id) or a.id in(account,destination)
    or a.id in(select account_id from public.technical_accounts where space_id=sid)) order by a.id for share;
  if replacement is not null and not exists(select 1 from public.accounts where space_id=sid and id=account and kind='asset' and archived_at is null) then
    raise exception 'Conta indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s1d:original:'||sid::text||':'||p_entry_id::text,0));
  if exists(select 1 from public.personal_corrections where space_id=sid and original_entry_id=p_entry_id) then
    raise exception 'Registro já corrigido' using errcode='55000',detail='ALREADY_CORRECTED'; end if;
  insert into public.journal_entries(id,space_id,kind,effective_on,description,idempotency_key,request_fingerprint,origin,created_by)
    values(reversal,sid,'reversal',original.effective_on,btrim(p_reason),'s1d:v1:reverse:'||reversal::text,md5(payload::text),'system',auth.uid());
  insert into public.journal_lines(space_id,entry_id,account_id,amount_minor)
    select sid,reversal,account_id,-amount_minor from public.journal_lines where space_id=sid and entry_id=p_entry_id;
  if replacement is not null and amount>0 then
    subrequest:=gen_random_uuid();
    if replacement_kind='opening' then
      select account_id into equity from public.technical_accounts where space_id=sid and purpose='opening_equity';
      perform private.lock_operation_posting(sid,'s1d:v1:replacement:'||subrequest::text);
      substitute:=public.post_financial_event(sid,'opening',account,equity,amount,day,description,'s1d:v1:replacement:'||subrequest::text);
    else
      result:=public.post_personal_movement(subrequest,replacement_kind,account,destination,amount::text,day,description,category);
      substitute:=(result->>'entry_id')::uuid;
    end if;
  end if;
  insert into public.personal_corrections(space_id,request_id,request_payload,original_entry_id,reversal_entry_id,replacement_entry_id,replacement_request_id,reason,created_by)
    values(sid,p_request_id,payload,p_entry_id,reversal,substitute,subrequest,btrim(p_reason),auth.uid()) returning * into c;
  return private.correction_result(c,false);
end;
$$;

create function private.require_correction_integrity() returns trigger
language plpgsql security definer set search_path='' as $$
declare c public.personal_corrections; original public.journal_entries; reversed public.journal_entries; sub public.journal_entries; eid uuid; p jsonb; a uuid; amount numeric;
begin
  if tg_table_name='personal_corrections' then eid:=new.reversal_entry_id;
  elsif tg_table_name='journal_entries' then eid:=new.id; else eid:=new.entry_id; end if;
  for c in select * from public.personal_corrections where space_id=new.space_id and eid in(original_entry_id,reversal_entry_id,replacement_entry_id) loop
    select * into original from public.journal_entries where space_id=c.space_id and id=c.original_entry_id;
    select * into reversed from public.journal_entries where space_id=c.space_id and id=c.reversal_entry_id;
    if original.kind not in('opening','income','expense','transfer') or reversed.kind<>'reversal' or reversed.origin<>'system'
      or reversed.effective_on<>original.effective_on or reversed.created_by<>c.created_by or reversed.description<>c.reason
      or not exists(select 1 from public.financial_spaces where id=c.space_id and owner_user_id=c.created_by)
      or c.request_payload->>'entry_id' is distinct from original.id::text or c.request_payload->>'reason' is distinct from c.reason
      or (select count(*) from public.journal_lines where space_id=c.space_id and entry_id=original.id)<>2
      or exists(select 1 from
        (select account_id,amount_minor from public.journal_lines where space_id=c.space_id and entry_id=original.id) o
        full join (select account_id,amount_minor from public.journal_lines where space_id=c.space_id and entry_id=reversed.id) r using(account_id)
        where o.amount_minor is null or r.amount_minor is null or o.amount_minor::numeric<>-r.amount_minor::numeric) then
      raise exception 'Compensação inconsistente' using errcode='23514',detail='CORRECTION_INTEGRITY_ERROR'; end if;
    p:=c.request_payload->'replacement';
    if p is not null and p<>'null'::jsonb and ((original.kind='opening' and (p->>'kind'<>'opening' or not exists(
      select 1 from public.journal_lines l join public.accounts ac on ac.space_id=l.space_id and ac.id=l.account_id
      where l.space_id=c.space_id and l.entry_id=original.id and ac.kind='asset' and l.account_id::text=p->>'account_id')))
      or (original.kind<>'opening' and p->>'kind'='opening')) then
      raise exception 'Natureza do substituto inconsistente' using errcode='23514',detail='CORRECTION_INTEGRITY_ERROR'; end if;
    if c.replacement_entry_id is null then
      if p is not null and p<>'null'::jsonb and (p->>'kind'<>'opening' or p->>'amount_minor'<>'0') then
        raise exception 'Substituto ausente' using errcode='23514',detail='CORRECTION_INTEGRITY_ERROR'; end if;
    else
      select * into sub from public.journal_entries where space_id=c.space_id and id=c.replacement_entry_id;
      select l.account_id into a from public.journal_lines l join public.accounts ac on ac.space_id=l.space_id and ac.id=l.account_id
        where l.space_id=c.space_id and l.entry_id=sub.id and ac.kind='asset' and (sub.kind<>'transfer' or l.amount_minor<0);
      select sum(amount_minor::numeric) filter(where amount_minor>0) into amount from public.journal_lines where space_id=c.space_id and entry_id=sub.id;
      if p is null or p='null'::jsonb or sub.kind is distinct from p->>'kind' or sub.effective_on::text is distinct from p->>'effective_on'
        or sub.description is distinct from p->>'description' or sub.created_by<>c.created_by or a::text is distinct from p->>'account_id'
        or amount::text is distinct from p->>'amount_minor' or c.replacement_request_id is null
        or (sub.kind<>'opening' and not exists(select 1 from public.personal_operation_receipts r where r.space_id=c.space_id
          and r.operation='movement_post' and r.request_id=c.replacement_request_id and r.entry_id=sub.id
          and r.request_payload->'category_id' is not distinct from p->'category_id'
          and r.request_payload->'destination_account_id' is not distinct from p->'destination_account_id')) then
        raise exception 'Substituto inconsistente' using errcode='23514',detail='CORRECTION_INTEGRITY_ERROR'; end if;
    end if;
  end loop;
  if exists(select 1 from public.journal_entries e where e.space_id=new.space_id and e.id=eid and e.kind='reversal'
    and not exists(select 1 from public.personal_corrections linked where linked.space_id=e.space_id and linked.reversal_entry_id=e.id)) then
    raise exception 'Compensação sem vínculo' using errcode='23514',detail='CORRECTION_INTEGRITY_ERROR'; end if;
  return null;
end;
$$;
create constraint trigger correction_integrity after insert on public.personal_corrections deferrable initially deferred for each row execute function private.require_correction_integrity();
create constraint trigger correction_entry_integrity after insert on public.journal_entries deferrable initially deferred for each row execute function private.require_correction_integrity();
create constraint trigger correction_line_integrity after insert on public.journal_lines deferrable initially deferred for each row execute function private.require_correction_integrity();
revoke all on all functions in schema private from public,anon,authenticated;
revoke all on function public.correct_personal_movement(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.correct_personal_movement(uuid,uuid,text,jsonb) to authenticated;
