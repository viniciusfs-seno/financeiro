-- S3 D1-D7 approved in conversation, 2026-10-24. Additive only.
create table public.import_batches (
 id uuid primary key, space_id uuid not null references public.personal_space_bootstraps(space_id),
 account_id uuid not null, request_payload jsonb not null, file_digest text not null check(file_digest ~ '^[a-f0-9]{64}$'),
 parser text not null check(char_length(parser) between 1 and 80), source_digest text,
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 unique(space_id,id), foreign key(space_id,account_id) references public.accounts(space_id,id),
 check(source_digest is null or source_digest ~ '^[a-f0-9]{64}$')
);
create index import_batches_account_idx on public.import_batches(space_id,account_id,created_at,id);
create index import_batches_digest_idx on public.import_batches(space_id,account_id,file_digest);
create index import_batches_author_idx on public.import_batches(created_by);
create table public.import_rows (
 id uuid primary key default gen_random_uuid(), space_id uuid not null, batch_id uuid not null,
 ordinal integer not null check(ordinal between 1 and 10000), decision text not null check(decision in('income','expense','link','duplicate','ignore','exclude')),
 effective_on date, amount_minor bigint, description text, external_id text,
 reason text, entry_id uuid, line_id uuid, posting_request uuid, rule_id uuid, rule_revision bigint,
 unique(space_id,id), unique(batch_id,ordinal),
 foreign key(space_id,batch_id) references public.import_batches(space_id,id),
 foreign key(space_id,entry_id) references public.journal_entries(space_id,id),
 foreign key(space_id,line_id) references public.journal_lines(space_id,id),
 check(amount_minor is null or (amount_minor<>0 and abs(amount_minor::numeric)<=900000000000000)),
 check(description is null or char_length(description)<=300),
 check(external_id is null or char_length(external_id) between 1 and 300),
 check((decision in('ignore','exclude'))=(reason is not null)),
 check(reason is null or char_length(btrim(reason)) between 1 and 300),
 check((decision in('income','expense','link','duplicate'))=(entry_id is not null and line_id is not null)),
 check((decision in('income','expense'))=(posting_request is not null))
 ,check((rule_id is null)=(rule_revision is null)),check(rule_revision is null or rule_revision>0)
);
create index import_rows_entry_idx on public.import_rows(space_id,entry_id);
create index import_rows_line_idx on public.import_rows(space_id,line_id);
create index import_rows_batch_idx on public.import_rows(space_id,batch_id);
create table public.import_undos (
 batch_id uuid primary key, space_id uuid not null, request_id uuid not null,
 payload jsonb not null, result jsonb not null, created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 unique(space_id,request_id), foreign key(space_id,batch_id) references public.import_batches(space_id,id)
);
create index import_undos_author_idx on public.import_undos(created_by);
create index import_undos_batch_idx on public.import_undos(space_id,batch_id);
create table public.import_claims (
 space_id uuid not null, row_id uuid primary key, account_id uuid not null, source_digest text not null,
 external_id text, line_id uuid not null, active boolean not null default true,
 unique(space_id,row_id),
 foreign key(space_id,row_id) references public.import_rows(space_id,id),
 foreign key(space_id,account_id) references public.accounts(space_id,id),
 foreign key(space_id,line_id) references public.journal_lines(space_id,id)
);
create unique index import_claims_identity_idx on public.import_claims(space_id,account_id,source_digest,external_id) where active and external_id is not null;
create index import_claims_identity_history_idx on public.import_claims(space_id,account_id,source_digest,external_id) where external_id is not null;
create unique index import_claims_line_idx on public.import_claims(space_id,line_id,source_digest) where active;
create index import_claims_account_idx on public.import_claims(space_id,account_id);
create index import_claims_row_idx on public.import_claims(space_id,row_id);
create index import_claims_journal_idx on public.import_claims(space_id,line_id);

-- A corrected fact changes its effective bank posting, not its bank identity.
-- Each explicit link owns a new claim; an immutable event retires its predecessor.
create table public.import_claim_reconciliations (
 space_id uuid not null, row_id uuid primary key, previous_row_id uuid not null,
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 unique(space_id,row_id), check(row_id<>previous_row_id),
 foreign key(space_id,row_id) references public.import_rows(space_id,id),
 foreign key(space_id,previous_row_id) references public.import_claims(space_id,row_id)
);
create index import_claim_reconciliations_previous_idx on public.import_claim_reconciliations(space_id,previous_row_id);
create index import_claim_reconciliations_author_idx on public.import_claim_reconciliations(created_by);

create function private.guard_import_claim() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or (to_jsonb(new)-'active') is distinct from (to_jsonb(old)-'active') or not old.active or new.active
  or (not exists(select 1 from public.import_rows r join public.import_undos u on u.batch_id=r.batch_id where r.id=old.row_id)
   and not exists(select 1 from public.import_claim_reconciliations x where x.space_id=old.space_id and x.previous_row_id=old.row_id
    and private.import_reconciliation_valid(x.row_id))) then
  raise exception 'Vínculo imutável' using errcode='23514',detail='IMPORT_INTEGRITY_ERROR';end if;
 return new;
end $$;
create trigger claim_guard before update or delete on public.import_claims for each row execute function private.guard_import_claim();

create function private.require_import_integrity() returns trigger language plpgsql security definer set search_path='' as $$
declare b public.import_batches; r public.import_rows; l public.journal_lines; e public.journal_entries; receipt public.personal_operation_receipts;
begin
 select * into b from public.import_batches where id=coalesce((to_jsonb(new)->>'batch_id')::uuid,(to_jsonb(new)->>'id')::uuid);
 if (select count(*) from public.import_rows where batch_id=b.id)<>jsonb_array_length(b.request_payload->'rows') then
  raise exception 'Lote incompleto' using errcode='23514',detail='IMPORT_INTEGRITY_ERROR';end if;
 for r in select * from public.import_rows where batch_id=b.id and (tg_table_name='import_batches' or id=(to_jsonb(new)->>'id')::uuid) loop
  if r.decision in('income','expense','link','duplicate') then
   select * into l from public.journal_lines where space_id=b.space_id and id=r.line_id;
   select * into e from public.journal_entries where space_id=b.space_id and id=r.entry_id;
   if l.entry_id is distinct from r.entry_id or l.account_id is distinct from b.account_id or l.amount_minor is distinct from r.amount_minor
    or e.effective_on is distinct from r.effective_on then raise exception 'Partida divergente' using errcode='23514',detail='IMPORT_INTEGRITY_ERROR';end if;
  end if;
  if r.decision in('income','expense') then
   select * into receipt from public.personal_operation_receipts where space_id=b.space_id and operation='movement_post' and request_id=r.posting_request;
   if receipt.entry_id is distinct from r.entry_id or e.kind is distinct from r.decision or e.description is distinct from r.description then
    raise exception 'Postagem sem recibo' using errcode='23514',detail='IMPORT_INTEGRITY_ERROR';end if;
  end if;
  if r.decision in('income','expense','link') and not exists(select 1 from public.import_claims c where c.row_id=r.id and c.space_id=b.space_id and c.line_id=r.line_id and c.account_id=b.account_id
   and c.active = (not exists(select 1 from public.import_undos u where u.batch_id=b.id)
    and not exists(select 1 from public.import_claim_reconciliations x where x.previous_row_id=r.id))) then
   raise exception 'Identidade sem vínculo' using errcode='23514',detail='IMPORT_INTEGRITY_ERROR';end if;
  if r.decision='duplicate' and b.source_digest is not null and r.external_id is not null and not exists(
   select 1 from public.import_claims c join public.import_rows origin on origin.id=c.row_id
   where c.space_id=b.space_id and c.account_id=b.account_id and c.source_digest=b.source_digest and c.external_id=r.external_id
    and c.line_id=r.line_id and origin.effective_on=r.effective_on and origin.amount_minor=r.amount_minor and origin.description=r.description
    and (c.active or exists(select 1 from public.import_claim_reconciliations x where x.previous_row_id=c.row_id)
     or exists(select 1 from public.import_undos u where u.batch_id=b.id))) then
   raise exception 'Observação forte sem identidade' using errcode='23514',detail='IMPORT_INTEGRITY_ERROR';end if;
 end loop;
 return null;
end $$;
create constraint trigger batch_integrity after insert on public.import_batches deferrable initially deferred for each row execute function private.require_import_integrity();
create constraint trigger row_integrity after insert on public.import_rows deferrable initially deferred for each row execute function private.require_import_integrity();

do $$ declare t text; begin
 foreach t in array array['import_batches','import_rows','import_undos','import_claims','import_claim_reconciliations'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy owner_read on public.%I for select to authenticated using (exists(select 1 from public.financial_spaces s where s.id=space_id and s.owner_user_id=(select auth.uid())))',t);
  if t<>'import_claims' then execute format('create trigger immutable before update or delete on public.%I for each row execute function private.deny_operation_mutation()',t); end if;
 end loop;
end $$;

create function private.import_entry_effective(p_space uuid,p_entry uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select 1 from public.journal_entries e where e.space_id=p_space and e.id=p_entry
  and e.kind in('opening','income','expense','transfer','card_payment')
  and not exists(select 1 from public.personal_corrections c where c.space_id=p_space and c.original_entry_id=e.id)
  and not exists(select 1 from public.card_transactions t join public.card_transactions r on r.reversal_of=t.id where t.space_id=p_space and t.entry_id=e.id));
$$;

-- UNION terminates even a defensively malformed cycle; real S1/S2 edges are immutable.
create function private.import_entry_lineage(p_space uuid,p_entry uuid) returns table(entry_id uuid)
language sql stable set search_path='' as $$
 with recursive edges(original,replacement) as (
  select c.original_entry_id,c.replacement_entry_id from public.personal_corrections c
   where c.space_id=p_space and c.replacement_entry_id is not null
  union all
  select original.entry_id,replacement.entry_id from public.card_transactions original
   join public.card_transactions inverse on inverse.space_id=original.space_id and inverse.reversal_of=original.id
   join public.card_transactions replacement on replacement.space_id=inverse.space_id and replacement.operation_id=inverse.operation_id
    and replacement.kind=original.kind
   where original.space_id=p_space and original.entry_id is not null and replacement.entry_id is not null
 ), lineage(id) as (
  select p_entry union select e.replacement from lineage l join edges e on e.original=l.id
 )
 select id from lineage;
$$;

create function private.import_identity_entries(p_space uuid,p_entry uuid) returns table(entry_id uuid)
language sql stable set search_path='' as $$
 select entry_id from private.import_entry_lineage(p_space,p_entry) where private.import_entry_effective(p_space,entry_id);
$$;

create function private.import_reconciliation_valid(p_row uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select 1 from public.import_claim_reconciliations x
  join public.import_rows r on r.space_id=x.space_id and r.id=x.row_id
  join public.import_batches b on b.space_id=r.space_id and b.id=r.batch_id
  join public.import_claims c on c.space_id=x.space_id and c.row_id=x.previous_row_id
  join public.import_rows original on original.space_id=c.space_id and original.id=c.row_id
  join public.financial_spaces s on s.id=x.space_id
  where x.row_id=p_row and r.decision='link' and r.entry_id<>original.entry_id
   and x.created_by=b.created_by and x.created_by=s.owner_user_id
   and c.account_id=b.account_id and c.source_digest=b.source_digest and c.external_id=r.external_id
   and c.external_id is not null and r.external_id=original.external_id
   and r.effective_on=original.effective_on and r.amount_minor=original.amount_minor and r.description=original.description
   and exists(select 1 from private.import_entry_lineage(x.space_id,original.entry_id) path where path.entry_id=r.entry_id));
$$;

-- Validate the projection itself at COMMIT, including privileged incomplete writes.
create function private.require_import_claim_integrity() returns trigger
language plpgsql security definer set search_path='' as $$
declare c public.import_claims; r public.import_rows; b public.import_batches;
begin
 select * into c from public.import_claims where row_id=new.row_id;
 select * into r from public.import_rows where id=new.row_id;
 select * into b from public.import_batches where id=r.batch_id;
 if c.row_id is null or c.space_id is distinct from r.space_id or c.account_id is distinct from b.account_id
  or c.line_id is distinct from r.line_id or c.source_digest is distinct from coalesce(b.source_digest,'')
  or c.external_id is distinct from (case when b.source_digest is not null then r.external_id end)
  or r.decision not in('income','expense','link','duplicate')
  or c.active is distinct from (not exists(select 1 from public.import_undos u where u.batch_id=b.id)
   and not exists(select 1 from public.import_claim_reconciliations x where x.previous_row_id=c.row_id))
  or exists(select 1 from public.import_claim_reconciliations x where (x.row_id=c.row_id or x.previous_row_id=c.row_id)
   and (not private.import_reconciliation_valid(x.row_id)
    or not exists(select 1 from public.import_claims next_claim where next_claim.row_id=x.row_id))) then
  raise exception 'Transição de identidade inconsistente' using errcode='23514',detail='IMPORT_INTEGRITY_ERROR';end if;
 return null;
end $$;
create constraint trigger claim_integrity after insert or update on public.import_claims deferrable initially deferred for each row execute function private.require_import_claim_integrity();
create constraint trigger reconciliation_integrity after insert on public.import_claim_reconciliations deferrable initially deferred for each row execute function private.require_import_claim_integrity();

create function private.import_result(p_space uuid,p_batch uuid,p_replay boolean) returns jsonb
language plpgsql stable set search_path='' as $$
declare result jsonb;
begin
 select jsonb_build_object('version',1,'space_id',p_space,'batch_id',b.id,'request_id',b.id,'account_id',b.account_id,
  'created_at',b.created_at,'parser',b.parser,'replayed',p_replay,'undone',exists(select 1 from public.import_undos u where u.batch_id=b.id),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('ordinal',r.ordinal,'decision',r.decision,'date',r.effective_on,
   'amount_minor',r.amount_minor::text,'description',r.description,'entry_id',r.entry_id,'line_id',r.line_id,'reason',r.reason,'rule_id',r.rule_id,'rule_revision',r.rule_revision::text,
   'reconciled_from_entry_id',(select origin.entry_id from public.import_claim_reconciliations x join public.import_rows origin on origin.id=x.previous_row_id where x.space_id=p_space and x.row_id=r.id),
   'rule',(select jsonb_build_object('pattern',rv.pattern,'operator',rv.operator,'revision',rv.revision::text) from public.classification_rule_versions rv where rv.space_id=p_space and rv.rule_id=r.rule_id and rv.revision=r.rule_revision)) order by r.ordinal)
   from public.import_rows r where r.batch_id=b.id),'[]'::jsonb))
 into result from public.import_batches b where b.space_id=p_space and b.id=p_batch;
 return result;
end;
$$;

-- Candidate snapshot includes every eligible posting, its category revision and active links.
create function private.import_candidates(p_space uuid,p_account uuid,p_rows jsonb) returns jsonb
language sql stable set search_path='' as $$
 with candidates as materialized (
  select e.id,e.effective_on,e.kind,e.description,l.id line_id,l.amount_minor
  from public.journal_lines l join public.journal_entries e on e.id=l.entry_id and e.space_id=l.space_id
  where l.space_id=p_space and l.account_id=p_account and private.import_entry_effective(p_space,e.id)
  and exists(select 1 from jsonb_array_elements(p_rows) r where r->>'date' is not null and e.effective_on between (r->>'date')::date-3 and (r->>'date')::date+3
   and l.amount_minor=(r->>'amount_minor')::bigint) limit 1001
 )
 select coalesce(jsonb_agg(jsonb_build_object('entry_id',e.id,'line_id',e.line_id,'date',e.effective_on,'amount_minor',e.amount_minor::text,
  'kind',e.kind,'description',e.description,'category_revision',coalesce((select max(ce.revision)::text from public.line_category_events ce
    where ce.space_id=p_space and ce.line_id in(select id from public.journal_lines where entry_id=e.id)),'0'),
  'claimed',exists(select 1 from public.import_claims c where c.space_id=p_space and c.line_id=e.line_id and c.active)) order by e.id),'[]'::jsonb) from candidates e;
$$;

create function private.import_normalize(p_data jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare r jsonb; rows jsonb:='[]'::jsonb; d text; a bigint; ord integer;
begin
 if jsonb_typeof(p_data)<>'object' or p_data->>'version' is distinct from '1'
  or (p_data-array['version','account_id','file_digest','source_digest','parser','mapping','rows','snapshot','reimport_of'])<>'{}'::jsonb
  or jsonb_typeof(p_data->'rows') is distinct from 'array' or jsonb_array_length(p_data->'rows') not between 1 and 500
  or p_data->>'file_digest' !~ '^[a-f0-9]{64}$' or p_data->>'file_digest' is null
  or p_data->>'parser' not in('s3:1:csv','s3:1:ofx:102','s3:1:ofx:160','s3:1:ofx:203','s3:1:ofx:230') or p_data->>'parser' is null
  or octet_length(p_data::text)>2097152
  or (p_data->'mapping' is not null and p_data->'mapping'<>'null'::jsonb and (jsonb_typeof(p_data->'mapping')<>'object'
   or ((p_data->'mapping')-array['delimiter','header','date','description','amount','credit','debit','id','decimal','dateFormat','invert','statementIndex','encoding'])<>'{}'::jsonb))
  or (p_data->>'source_digest' is not null and p_data->>'source_digest' !~ '^[a-f0-9]{64}$') then raise exception 'Formato inválido' using errcode='22023',detail='INVALID_INPUT';end if;
 perform (p_data->>'account_id')::uuid;
 if p_data->>'account_id' is null then raise exception 'Conta necessária' using errcode='22023',detail='INVALID_INPUT';end if;
 if jsonb_typeof(p_data->'mapping')='object' then
  if exists(select 1 from jsonb_each(p_data->'mapping') m where
   (key in('date','description','amount','credit','debit','id') and (jsonb_typeof(value)<>'number' or value::text !~ '^([0-9]|[1-5][0-9]|6[0-3])$'))
   or (key='header' and (jsonb_typeof(value)<>'number' or value::text !~ '^[0-9]{1,4}$'))
   or (key='statementIndex' and (jsonb_typeof(value)<>'number' or value::text !~ '^[0-9]{1,5}$'))
   or (key='delimiter' and (jsonb_typeof(value)<>'string' or value#>>'{}' not in(';',',',E'\t')))
   or (key='decimal' and (jsonb_typeof(value)<>'string' or value#>>'{}' not in(',', '.')))
   or (key='dateFormat' and (jsonb_typeof(value)<>'string' or value#>>'{}' not in('br','iso')))
   or (key='encoding' and (jsonb_typeof(value)<>'string' or value#>>'{}' not in('utf-8','windows-1252')))
   or (key='invert' and jsonb_typeof(value)<>'boolean')) then raise exception 'Mapping inválido' using errcode='22023',detail='INVALID_INPUT';end if;
 end if;
 for r in select value from jsonb_array_elements(p_data->'rows') loop
  if jsonb_typeof(r)<>'object' or (r-array['ordinal','decision','date','amount_minor','description','external_id','entry_id','category_id','reason','distinct','rule_id','rule_revision'])<>'{}'::jsonb
   or r->>'decision' not in('income','expense','link','duplicate','ignore','exclude','review') or r->>'decision' is null
   or jsonb_typeof(r->'ordinal') is distinct from 'number' or (r->>'ordinal') !~ '^[1-9][0-9]{0,4}$'
   or (r->>'ordinal')::integer>10000 then raise exception 'Linha inválida' using errcode='22023',detail='INVALID_INPUT';end if;
  ord:=(r->>'ordinal')::integer;
  if r->>'decision'='exclude' then
   if jsonb_typeof(r->'reason') is distinct from 'string' or char_length(btrim(coalesce(r->>'reason',''))) not between 1 and 300 then raise exception 'Motivo necessário' using errcode='22023',detail='INVALID_INPUT';end if;
   rows:=rows||jsonb_build_array(jsonb_build_object('ordinal',ord,'decision','exclude','reason',btrim(r->>'reason'))); continue;
  end if;
  d:=r->>'date';
  if jsonb_typeof(r->'date') is distinct from 'string' or d !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or d::date not between date '1900-01-01' and date '9999-12-31'
   or jsonb_typeof(r->'amount_minor') is distinct from 'string' or r->>'amount_minor' !~ '^-?[1-9][0-9]{0,14}$'
   or jsonb_typeof(r->'description') is distinct from 'string' or char_length(r->>'description')>300
   or (r->>'external_id' is not null and (jsonb_typeof(r->'external_id')<>'string' or char_length(r->>'external_id') not between 1 and 300))
   then raise exception 'Dados da linha inválidos' using errcode='22023',detail='INVALID_INPUT';end if;
  a:=(r->>'amount_minor')::bigint;
  if abs(a)>900000000000000 or (r->>'decision'='income' and a<0) or (r->>'decision'='expense' and a>0)
   or (r->>'decision'<>'ignore' and r->>'reason' is not null)
   or (r->>'decision' not in('link','duplicate') and r->>'entry_id' is not null)
   or (r->>'decision' not in('income','expense','review') and r->>'category_id' is not null)
   or (r->>'decision' not in('income','expense') and r->>'distinct'='true')
   or (r->>'decision' in('ignore') and (jsonb_typeof(r->'reason') is distinct from 'string' or char_length(btrim(coalesce(r->>'reason',''))) not between 1 and 300))
   or (r->>'distinct' is not null and jsonb_typeof(r->'distinct')<>'boolean') then raise exception 'Decisão inválida' using errcode='22023',detail='INVALID_INPUT';end if;
  if r->>'decision' in('link','duplicate') and r->>'entry_id' is null then raise exception 'Vínculo necessário' using errcode='22023',detail='INVALID_INPUT';end if;
  perform (r->>'entry_id')::uuid;perform (r->>'category_id')::uuid;
  perform (r->>'rule_id')::uuid;
  if (r->>'rule_id' is null) is distinct from (r->>'rule_revision' is null)
   or (r->>'rule_revision' is not null and (jsonb_typeof(r->'rule_revision')<>'string' or r->>'rule_revision' !~ '^[1-9][0-9]{0,14}$'))
   or (r->>'rule_id' is not null and r->>'decision' not in('income','expense','review')) then raise exception 'Origem de classificação inválida' using errcode='22023',detail='INVALID_INPUT';end if;
  rows:=rows||jsonb_build_array(jsonb_build_object('ordinal',ord,'decision',r->>'decision','date',d::date::text,'amount_minor',a::text,
    'description',btrim(r->>'description'),'external_id',r->>'external_id','entry_id',r->>'entry_id','category_id',r->>'category_id','reason',btrim(r->>'reason'),'distinct',coalesce((r->>'distinct')::boolean,false),'rule_id',(r->>'rule_id')::uuid,'rule_revision',r->>'rule_revision'));
 end loop;
 if (select count(distinct value->>'ordinal') from jsonb_array_elements(rows))<>jsonb_array_length(rows) then raise exception 'Ordinal repetido' using errcode='22023',detail='INVALID_INPUT';end if;
 return jsonb_build_object('version',1,'account_id',(p_data->>'account_id')::uuid,'file_digest',p_data->>'file_digest','parser',p_data->>'parser',
  'source_digest',p_data->>'source_digest','mapping',p_data->'mapping','rows',(select jsonb_agg(value order by (value->>'ordinal')::integer) from jsonb_array_elements(rows)),
  'snapshot',p_data->'snapshot','reimport_of',(p_data->>'reimport_of')::uuid);
end $$;

create function public.preview_personal_import(p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare sid uuid; d jsonb; latest date; identities jsonb; previous jsonb; candidates jsonb;
 zone text; financial_today date; future_ordinals jsonb;
begin
 sid:=private.personal_operation_space();d:=private.import_normalize(p_data);
 if not exists(select 1 from public.accounts where space_id=sid and id=(d->>'account_id')::uuid and kind='asset' and archived_at is null) then
  raise exception 'Conta indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE';end if;
 -- Every date was strictly normalized and bounded above/below already. Checking
 -- the greatest date proves the whole batch is nonfuture without repeating the
 -- expensive timezone catalog enumeration for each line. S1 still revalidates
 -- each actual posting independently. The additive S3 proof-cache migration
 -- optimizes catalog lookup only; ownership and financial day stay live.
 select max((value->>'date')::date) into latest from jsonb_array_elements(d->'rows') where value->>'decision'<>'exclude';
 if latest is not null then
  begin
   perform private.validate_operation_date(sid,latest);
  exception when invalid_parameter_value then
   -- Keep S1's rejection and authority intact. Only add scoped recovery metadata,
   -- never raw rows/identifiers; confirmation calls this again under its locks.
   select timezone into zone from public.financial_spaces where id=sid and owner_user_id=auth.uid();
   if (position('/' in zone)>0 or zone='UTC') and exists(select 1 from pg_catalog.pg_timezone_names where name=zone) then
    financial_today:=(statement_timestamp() at time zone zone)::date;
    if latest>financial_today then
     select jsonb_agg((value->>'ordinal')::integer order by (value->>'ordinal')::integer) into future_ordinals
      from jsonb_array_elements(d->'rows') where value->>'decision'<>'exclude' and (value->>'date')::date>financial_today;
     raise exception 'Data futura não permitida' using errcode='22023',detail='INVALID_INPUT',
      hint=jsonb_build_object('version',1,'code','IMPORT_FUTURE_ROWS','space_id',sid,'account_id',d->>'account_id',
       'timezone',zone,'as_of',financial_today,'ordinals',future_ordinals)::text;
    end if;
   end if;
   raise;
  end;
 end if;
 candidates:=private.import_candidates(sid,(d->>'account_id')::uuid,d->'rows');
 if jsonb_array_length(candidates)>1000 then raise exception 'Muitos candidatos; use um extrato menor' using errcode='22023',detail='IMPORT_CANDIDATE_LIMIT';end if;
 select coalesce(jsonb_agg(jsonb_build_object('external_id',r.external_id,'date',r.effective_on,'amount_minor',r.amount_minor::text,
  'description',r.description,'entry_id',r.entry_id,'active',c.active,
  'corrected',not private.import_entry_effective(sid,r.entry_id),
  'effective_entry_ids',coalesce((select jsonb_agg(path.entry_id order by path.entry_id) from private.import_identity_entries(sid,r.entry_id) path),'[]'::jsonb)) order by c.external_id,c.row_id),'[]') into identities
 from public.import_claims c join public.import_rows r on r.id=c.row_id
 where c.space_id=sid and c.account_id=(d->>'account_id')::uuid and c.source_digest=d->>'source_digest' and c.active
  and c.external_id in(select value->>'external_id' from jsonb_array_elements(d->'rows'));
 select coalesce(jsonb_agg(jsonb_build_object('batch_id',b.id,'undone',exists(select 1 from public.import_undos u where u.batch_id=b.id))),'[]') into previous
 from public.import_batches b where b.space_id=sid and b.account_id=(d->>'account_id')::uuid and b.file_digest=d->>'file_digest';
 return jsonb_build_object('version',1,'space_id',sid,'candidates',candidates,
  'identities',identities,'previous',previous);
end $$;

create function public.confirm_personal_import(p_request_id uuid,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare sid uuid; d jsonb; b public.import_batches; r jsonb; existing record; rule record; posted jsonb; entry uuid; line uuid; rowid uuid; subrequest uuid;
 account uuid; card uuid; cat uuid; resource uuid; snapshot jsonb; old uuid; a bigint;
 previous_claim uuid; previous_entry uuid; previous_active boolean;
begin
 sid:=private.personal_operation_space();d:=private.import_normalize(p_data);account:=(d->>'account_id')::uuid;
 if p_request_id is null then raise exception 'Pedido necessário' using errcode='22023',detail='INVALID_INPUT';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s3:request:'||sid||':'||p_request_id,0));
 select * into b from public.import_batches where space_id=sid and id=p_request_id;
 if found then if b.request_payload is distinct from d then raise exception 'Pedido divergente' using errcode='23505',detail='IDEMPOTENCY_CONFLICT';end if;
  return private.import_result(sid,b.id,true);end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s3:space:'||sid,0));
 -- All S2 card locks precede shared categories/accounts, matching S2's order.
 for card in select distinct t.card_id from public.card_transactions t join jsonb_array_elements(d->'rows') j on t.entry_id=(j->>'entry_id')::uuid where t.space_id=sid order by t.card_id loop
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s2:card:'||card,0));end loop;
 for cat in select distinct (j->>'category_id')::uuid from jsonb_array_elements(d->'rows') j where j->>'category_id' is not null order by 1 loop
  perform 1 from public.categories where space_id=sid and id=cat for share;end loop;
 for resource in select distinct (j->>'rule_id')::uuid from jsonb_array_elements(d->'rows') j where j->>'rule_id' is not null order by 1 loop
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s3:rule:'||sid||':'||resource,0));end loop;
 perform 1 from public.accounts where space_id=sid order by id for share;
 for resource in select distinct (j->>'entry_id')::uuid from jsonb_array_elements(d->'rows') j where j->>'entry_id' is not null order by 1 loop
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s1d:original:'||sid||':'||resource,0));end loop;
 -- Block concurrent reclassification while comparing the preview snapshot.
 for resource in select l.id from public.journal_lines l join jsonb_array_elements(d->'rows') j on l.entry_id=(j->>'entry_id')::uuid where l.space_id=sid order by l.id loop
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s1c:line:'||resource,0));end loop;
 snapshot:=public.preview_personal_import(d);
 if d->'snapshot' is distinct from snapshot then raise exception 'Revisão desatualizada' using errcode='55000',detail='IMPORT_REVIEW_CONFLICT';end if;
 old:=(d->>'reimport_of')::uuid;
 if old is not null and not exists(select 1 from public.import_batches x join public.import_undos u on u.batch_id=x.id where x.space_id=sid and x.id=old and x.account_id=account and x.file_digest=d->>'file_digest') then
  raise exception 'Reimportação indisponível' using errcode='55000',detail='IMPORT_DEPENDENCY_CONFLICT';end if;
 if exists(select 1 from public.import_batches x where x.space_id=sid and x.account_id=account and x.file_digest=d->>'file_digest'
  and (not exists(select 1 from public.import_undos u where u.batch_id=x.id) or old is null)) then raise exception 'Arquivo já confirmado; consulte o lote' using errcode='55000',detail='IMPORT_FILE_EXISTS';end if;
 -- The additive S3 proof-cache migration supplies this private helper. Existing
 -- local S3 checkouts must reset the disposable database to apply both versions.
 if exists(select 1 from jsonb_array_elements(d->'rows') j where j->>'decision' in('income','expense')) then
  perform private.prime_import_date_validation(sid);
 end if;
 insert into public.import_batches(id,space_id,account_id,request_payload,file_digest,parser,source_digest,created_by)
 values(p_request_id,sid,account,d,d->>'file_digest',d->>'parser',d->>'source_digest',auth.uid());
 for r in select value from jsonb_array_elements(d->'rows') loop
  entry:=null;line:=null;subrequest:=null;previous_claim:=null;previous_entry:=null;previous_active:=false;a:=(r->>'amount_minor')::bigint;
  if r->>'decision'='review' then raise exception 'Existem linhas sem decisão' using errcode='22023',detail='INVALID_INPUT';end if;
  if r->>'decision'<>'exclude' then
   -- Undoing metadata does not neutralize the underlying CSV/manual posting.
   -- An inactive identity still protects that effective fact; it can be linked
   -- again, but cannot authorize a second posting or divergent content.
   select c.row_id,c.line_id,c.active,rw.entry_id,rw.effective_on,rw.amount_minor,rw.description into existing from public.import_claims c join public.import_rows rw on rw.id=c.row_id
    where c.space_id=sid and c.account_id=account and c.source_digest=coalesce(d->>'source_digest','') and c.external_id=r->>'external_id'
     and (c.active or exists(select 1 from private.import_identity_entries(sid,rw.entry_id))) order by c.active desc,rw.id limit 1;
   if found then previous_claim:=existing.row_id;previous_entry:=existing.entry_id;previous_active:=existing.active;end if;
   if found and (existing.effective_on is distinct from (r->>'date')::date or existing.amount_minor is distinct from a or existing.description is distinct from r->>'description') then
    raise exception 'Identificador bancário divergente' using errcode='55000',detail='IMPORT_IDENTITY_CONFLICT';end if;
   if found and (r->>'decision' not in('link','duplicate')
    or not exists(select 1 from private.import_identity_entries(sid,existing.entry_id) effective where effective.entry_id=(r->>'entry_id')::uuid)
    or (existing.active and (r->>'entry_id')::uuid=existing.entry_id and r->>'decision'<>'duplicate')
    or ((r->>'entry_id')::uuid<>existing.entry_id and r->>'decision'<>'link')) then
    raise exception 'Movimentação já identificada' using errcode='55000',detail='IMPORT_IDENTITY_CONFLICT';end if;
  end if;
  if r->>'decision' in('income','expense') then
   if r->>'rule_id' is not null then
    select * into rule from public.classification_rule_versions where space_id=sid and rule_id=(r->>'rule_id')::uuid order by revision desc limit 1;
    if not found or rule.revision::text is distinct from r->>'rule_revision' or not rule.active or rule.removed
     or rule.category_id is distinct from (r->>'category_id')::uuid or rule.direction is distinct from r->>'decision' then
     raise exception 'Regra mudou desde a revisão' using errcode='55000',detail='IMPORT_REVIEW_CONFLICT';end if;
   end if;
   if exists(select 1 from jsonb_array_elements(snapshot->'candidates') c where c->>'amount_minor'=r->>'amount_minor'
    and (c->>'date')::date between (r->>'date')::date-3 and (r->>'date')::date+3)
    and coalesce((r->>'distinct')::boolean,false) is not true then raise exception 'Revise a possível duplicata' using errcode='55000',detail='IMPORT_REVIEW_CONFLICT';end if;
   subrequest:=gen_random_uuid();posted:=public.post_personal_movement(subrequest,r->>'decision',account,null,abs(a)::text,(r->>'date')::date,r->>'description',(r->>'category_id')::uuid);
   entry:=(posted->>'entry_id')::uuid;
   select id into line from public.journal_lines where space_id=sid and entry_id=entry and account_id=account;
  elsif r->>'decision' in('link','duplicate') then
   entry:=(r->>'entry_id')::uuid;
   if not private.import_entry_effective(sid,entry) then raise exception 'Vínculo indisponível' using errcode='55000',detail='IMPORT_DEPENDENCY_CONFLICT';end if;
   select l.id into line from public.journal_lines l join public.journal_entries e on e.id=l.entry_id
    where l.space_id=sid and l.entry_id=entry and l.account_id=account and l.amount_minor=a and e.effective_on=(r->>'date')::date;
   if line is null then raise exception 'Vínculo incompatível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE';end if;
   if r->>'decision'='duplicate' and not exists(select 1 from public.import_rows rw join public.import_batches ib on ib.id=rw.batch_id
    where rw.space_id=sid and rw.line_id=line and ib.account_id=account and not exists(select 1 from public.import_undos u where u.batch_id=ib.id)) then
    raise exception 'Duplicata sem observação anterior' using errcode='22023',detail='INVALID_INPUT';end if;
   if (r->>'decision'<>'duplicate' or (d->>'source_digest' is not null and r->>'external_id' is not null))
    and exists(select 1 from public.import_claims c where c.space_id=sid and c.line_id=line
    and c.source_digest=coalesce(d->>'source_digest','') and c.active
    and c.external_id is distinct from (case when d->>'source_digest' is not null then r->>'external_id' end)) then
    raise exception 'Partida já possui outra identidade nesta fonte' using errcode='55000',detail='IMPORT_IDENTITY_CONFLICT';end if;
  end if;
  insert into public.import_rows(space_id,batch_id,ordinal,decision,effective_on,amount_minor,description,external_id,reason,entry_id,line_id,posting_request,rule_id,rule_revision)
   values(sid,p_request_id,(r->>'ordinal')::integer,r->>'decision',(r->>'date')::date,a,r->>'description',r->>'external_id',r->>'reason',entry,line,subrequest,(r->>'rule_id')::uuid,(r->>'rule_revision')::bigint) returning id into rowid;
  -- The first strong duplicate observation owns its claim; later observations
  -- reuse it instead of competing with the identity/line unique constraints.
  if r->>'decision'='link' and previous_claim is not null and entry<>previous_entry then
   insert into public.import_claim_reconciliations(space_id,row_id,previous_row_id,created_by) values(sid,rowid,previous_claim,auth.uid());
   if previous_active then update public.import_claims set active=false where row_id=previous_claim;end if;
  end if;
  if r->>'decision' in('income','expense','link') or (r->>'decision'='duplicate'
   and d->>'source_digest' is not null and r->>'external_id' is not null
   and not exists(select 1 from public.import_claims c where c.space_id=sid and c.account_id=account
    and c.source_digest=d->>'source_digest' and c.external_id=r->>'external_id' and c.active)) then
   insert into public.import_claims(space_id,row_id,account_id,source_digest,external_id,line_id)
   values(sid,rowid,account,coalesce(d->>'source_digest',''),case when d->>'source_digest' is not null then r->>'external_id' end,line);end if;
 end loop;
 return private.import_result(sid,p_request_id,false);
end $$;

create function public.get_personal_import(p_batch_id uuid default null,p_before uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin sid:=private.personal_operation_space();
 if p_batch_id is not null then return private.import_result(sid,p_batch_id,false);end if;
 return jsonb_build_object('version',1,'space_id',sid,'items',coalesce((select jsonb_agg(v order by id desc) from
  (select id,private.import_result(sid,id,false) v from public.import_batches where space_id=sid and (p_before is null or id<p_before) order by id desc limit 20) x),'[]'));
end $$;

create function public.undo_personal_import(p_request_id uuid,p_batch_id uuid,p_reason text,p_preview boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare sid uuid; u public.import_undos; r record; resource uuid; payload jsonb; result jsonb; receipt jsonb; inverses jsonb:='[]'::jsonb;
begin
 sid:=private.personal_operation_space();payload:=jsonb_build_object('batch_id',p_batch_id,'reason',btrim(p_reason));
 if p_request_id is null or p_batch_id is null or char_length(btrim(coalesce(p_reason,''))) not between 1 and 300 then raise exception 'Motivo necessário' using errcode='22023',detail='INVALID_INPUT';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s3:undo:'||sid||':'||p_request_id,0));
 select * into u from public.import_undos where space_id=sid and request_id=p_request_id;
 if found then if u.payload is distinct from payload then raise exception 'Pedido divergente' using errcode='23505',detail='IDEMPOTENCY_CONFLICT';end if;return u.result||jsonb_build_object('replayed',true);end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s3:space:'||sid,0));
 if not exists(select 1 from public.import_batches where space_id=sid and id=p_batch_id) then raise exception 'Lote indisponível' using errcode='22023',detail='RESOURCE_NOT_AVAILABLE';end if;
 if exists(select 1 from public.import_undos where batch_id=p_batch_id) then raise exception 'Lote já desfeito' using errcode='55000',detail='IMPORT_DEPENDENCY_CONFLICT';end if;
 perform 1 from public.accounts where space_id=sid order by id for share;
 if exists(select 1 from public.import_claim_reconciliations x join public.import_rows previous on previous.id=x.previous_row_id
  join public.import_rows next_row on next_row.id=x.row_id where x.space_id=sid and previous.batch_id=p_batch_id
   and not exists(select 1 from public.import_undos undone_reconciliation where undone_reconciliation.batch_id=next_row.batch_id)) then
  raise exception 'Identidade possui reconciliação posterior' using errcode='55000',detail='IMPORT_DEPENDENCY_CONFLICT';end if;
 -- Historical claims still own their earlier observations after supersession.
 -- Undo dependent observations first, regardless of the current projection flag.
 if exists(select 1 from public.import_claims c join public.import_rows owner on owner.id=c.row_id
  join public.import_rows observation on observation.space_id=c.space_id and observation.line_id=c.line_id and observation.external_id=c.external_id
  join public.import_batches ob on ob.id=observation.batch_id and ob.source_digest=c.source_digest
  where c.space_id=sid and owner.batch_id=p_batch_id and c.external_id is not null
   and observation.batch_id<>p_batch_id and not exists(select 1 from public.import_undos undone where undone.batch_id=observation.batch_id)) then
  raise exception 'Identidade possui observações posteriores' using errcode='55000',detail='IMPORT_DEPENDENCY_CONFLICT';end if;
 for resource in select entry_id from public.import_rows where space_id=sid and batch_id=p_batch_id and decision in('income','expense') order by entry_id loop
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s1d:original:'||sid||':'||resource,0));end loop;
 for resource in select l.id from public.journal_lines l join public.import_rows ir on ir.entry_id=l.entry_id where ir.batch_id=p_batch_id and ir.decision in('income','expense') order by l.id loop
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s1c:line:'||resource,0));end loop;
 for r in select * from public.import_rows where space_id=sid and batch_id=p_batch_id and decision in('income','expense') order by ordinal loop
  if not private.import_entry_effective(sid,r.entry_id)
   or exists(select 1 from public.import_rows other where other.space_id=sid and other.entry_id=r.entry_id and other.batch_id<>p_batch_id and not exists(select 1 from public.import_undos x where x.batch_id=other.batch_id))
   or exists(select 1 from public.line_category_events c join public.journal_lines l on l.id=c.line_id where l.entry_id=r.entry_id and c.revision>1) then
   raise exception 'Lote possui dependências posteriores' using errcode='55000',detail='IMPORT_DEPENDENCY_CONFLICT';end if;
 end loop;
 if not p_preview then
  -- Reuse the transaction's zone-name proof for large atomic reversals too.
  -- Owner and financial day are still checked by every S1 correction call.
  if exists(select 1 from public.import_rows where space_id=sid and batch_id=p_batch_id and decision in('income','expense')) then
   perform private.prime_import_date_validation(sid);
  end if;
  for r in select * from public.import_rows where space_id=sid and batch_id=p_batch_id and decision in('income','expense') order by ordinal loop
   receipt:=public.correct_personal_movement(gen_random_uuid(),r.entry_id,btrim(p_reason),null);inverses:=inverses||jsonb_build_array(receipt);
  end loop;
 end if;
 result:=jsonb_build_object('version',1,'space_id',sid,'request_id',p_request_id,'batch_id',p_batch_id,'replayed',false,'preview',p_preview,'reversals',inverses,
  'effects',coalesce((select jsonb_agg(jsonb_build_object('entry_id',ir.entry_id,'date',ir.effective_on,'cash_delta_minor',(-ir.amount_minor)::text) order by ir.ordinal)
   from public.import_rows ir where ir.batch_id=p_batch_id and ir.decision in('income','expense')),'[]'::jsonb));
 if not p_preview then
  insert into public.import_undos(batch_id,space_id,request_id,payload,result,created_by) values(p_batch_id,sid,p_request_id,payload,result,auth.uid());
  update public.import_claims set active=false where space_id=sid and active and row_id in(select id from public.import_rows where batch_id=p_batch_id);
 end if;
 return result;
end $$;

-- Definer endpoints are intentionally narrow; helper execution is private.
revoke all on function private.import_entry_effective(uuid,uuid),private.import_entry_lineage(uuid,uuid),private.import_identity_entries(uuid,uuid),private.import_reconciliation_valid(uuid),private.require_import_claim_integrity(),private.import_result(uuid,uuid,boolean),private.import_candidates(uuid,uuid,jsonb),private.import_normalize(jsonb) from public,anon,authenticated;
revoke all on function public.preview_personal_import(jsonb),public.confirm_personal_import(uuid,jsonb),public.get_personal_import(uuid,uuid),public.undo_personal_import(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.preview_personal_import(jsonb),public.confirm_personal_import(uuid,jsonb),public.get_personal_import(uuid,uuid),public.undo_personal_import(uuid,uuid,text,boolean) to authenticated;
