-- S2 approved contract: managed liabilities, immutable operations and civil agenda.
alter table public.journal_entries drop constraint journal_entries_kind_check;
alter table public.journal_entries add constraint journal_entries_kind_check check
 (kind in ('opening','income','expense','transfer','card_purchase','card_payment','reversal','card_refund','card_reversal'));

create table public.credit_cards (
 id uuid primary key default gen_random_uuid(), space_id uuid not null references public.personal_space_bootstraps(space_id),
 liability_account_id uuid not null unique, created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(), unique(space_id,id),
 foreign key(space_id,liability_account_id) references public.accounts(space_id,id)
);
create table public.card_operations (
 id uuid primary key default gen_random_uuid(), space_id uuid not null, card_id uuid not null,
 request_id uuid not null, revision bigint not null check(revision>0),
 action text not null check(action in('create','settings','cycle','purchase','payment','refund','correct','classify')),
 request_payload jsonb not null check(jsonb_typeof(request_payload)='object'),
 result jsonb not null check(jsonb_typeof(result)='object'),
 reference_timezone text not null,
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 unique(space_id,id), unique(space_id,request_id), unique(space_id,card_id,revision),
 foreign key(space_id,card_id) references public.credit_cards(space_id,id)
);
create index card_operations_actor_idx on public.card_operations(created_by);
create table public.card_settings (
 space_id uuid not null, card_id uuid not null, operation_id uuid primary key,
 name text not null check(name=btrim(name) and char_length(name) between 1 and 120),
 limit_minor bigint check(limit_minor between 1 and 900000000000000), preferred_account_id uuid,
 archived boolean not null default false,
 foreign key(space_id,card_id) references public.credit_cards(space_id,id),
 foreign key(space_id,operation_id) references public.card_operations(space_id,id),
 foreign key(space_id,preferred_account_id) references public.accounts(space_id,id)
);
create table public.card_cycle_versions (
 id uuid primary key default gen_random_uuid(), space_id uuid not null, card_id uuid not null,
 operation_id uuid not null unique, effective_from date not null check(effective_from between date '1900-01-01' and date '9999-12-31'),
 closing_day integer not null check(closing_day between 1 and 31), due_day integer not null check(due_day between 1 and 31),
 unique(space_id,id), unique(space_id,card_id,effective_from),
 foreign key(space_id,card_id) references public.credit_cards(space_id,id),
 foreign key(space_id,operation_id) references public.card_operations(space_id,id)
);
create table public.card_invoices (
 id uuid primary key default gen_random_uuid(), space_id uuid not null, card_id uuid not null, cycle_version_id uuid not null,
 starts_on date not null, closes_on date not null, due_on date not null,
 check(starts_on>=date '1900-01-01' and starts_on<closes_on and closes_on<due_on and due_on<=date '9999-12-31'),
 unique(space_id,id), unique(space_id,card_id,cycle_version_id,closes_on),
 foreign key(space_id,card_id) references public.credit_cards(space_id,id),
 foreign key(space_id,cycle_version_id) references public.card_cycle_versions(space_id,id)
);
create table public.card_transactions (
 id uuid primary key default gen_random_uuid(), space_id uuid not null, card_id uuid not null, operation_id uuid not null,
 entry_id uuid not null unique, kind text not null check(kind in('purchase','payment','refund','reverse')),
 amount_minor bigint not null check(amount_minor between 1 and 900000000000000), effective_on date not null,
 description text not null check(char_length(description)<=300), account_id uuid not null,
 installment_count integer not null default 1 check(installment_count between 1 and 120),
 purchase_root_id uuid, reversal_of uuid unique, unique(space_id,id),
 foreign key(space_id,card_id) references public.credit_cards(space_id,id),
 foreign key(space_id,operation_id) references public.card_operations(space_id,id),
 foreign key(space_id,entry_id) references public.journal_entries(space_id,id),
 foreign key(space_id,account_id) references public.accounts(space_id,id),
 foreign key(space_id,purchase_root_id) references public.card_transactions(space_id,id) deferrable initially deferred,
 foreign key(space_id,reversal_of) references public.card_transactions(space_id,id),
 check((kind='reverse')=(reversal_of is not null)),
 check((kind in('purchase','refund'))=(purchase_root_id is not null))
);
create index card_transactions_operation_idx on public.card_transactions(space_id,operation_id);
create index card_transactions_root_idx on public.card_transactions(space_id,purchase_root_id);
create index card_transactions_card_date_idx on public.card_transactions(space_id,card_id,effective_on,id);
create table public.card_items (
 space_id uuid not null, transaction_id uuid not null, invoice_id uuid not null,
 installment_index integer not null check(installment_index between 1 and 120), amount_minor bigint not null check(amount_minor<>0),
 primary key(transaction_id,installment_index),
 foreign key(space_id,transaction_id) references public.card_transactions(space_id,id),
 foreign key(space_id,invoice_id) references public.card_invoices(space_id,id)
);
create index card_items_invoice_idx on public.card_items(space_id,invoice_id);
create table public.card_classifications (
 space_id uuid not null, transaction_id uuid not null, operation_id uuid primary key, category_id uuid,
 reason text not null check(char_length(btrim(reason)) between 1 and 300),
 foreign key(space_id,transaction_id) references public.card_transactions(space_id,id),
 foreign key(space_id,operation_id) references public.card_operations(space_id,id),
 foreign key(space_id,category_id) references public.categories(space_id,id)
);
create index card_classifications_transaction_idx on public.card_classifications(space_id,transaction_id);
create table public.card_credit_audits (
 space_id uuid not null, card_id uuid not null, operation_id uuid primary key,
 as_of date not null, applications jsonb not null check(jsonb_typeof(applications)='array'),
 foreign key(space_id,card_id) references public.credit_cards(space_id,id),
 foreign key(space_id,operation_id) references public.card_operations(space_id,id)
);
do $$ declare t text; begin
 foreach t in array array['credit_cards','card_operations','card_settings','card_cycle_versions','card_invoices',
  'card_transactions','card_items','card_classifications','card_credit_audits'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy owner_read on public.%I for select to authenticated using
   (exists(select 1 from public.financial_spaces s where s.id=space_id and s.owner_user_id=(select auth.uid())))',t);
  execute format('create trigger immutable before update or delete on public.%I for each row execute function private.deny_operation_mutation()',t);
 end loop;
end $$;

create function private.card_date_in_month(p_month date,p_day integer) returns date
language plpgsql immutable set search_path='' as $$
declare d date;
begin
 if p_day is null or p_day not between 1 and 31 or p_month is null then raise exception 'Calendário inválido' using errcode='22023'; end if;
 d:=date_trunc('month',p_month::timestamp)::date+least(p_day,extract(day from (date_trunc('month',p_month::timestamp)+interval '1 month - 1 day'))::integer)-1;
 if d not between date '1900-01-01' and date '9999-12-31' then raise exception 'Calendário fora do limite' using errcode='22023'; end if;
 return d;
end $$;

-- First transition window starts exactly at the previous version's boundary.
create function private.card_cycle(p_version uuid,p_date date,p_offset integer default 0)
returns table(starts_on date,closes_on date,due_on date)
language plpgsql stable set search_path='' as $$
declare v public.card_cycle_versions; m date;
begin
 select * into strict v from public.card_cycle_versions where id=p_version;
 if p_date<v.effective_from or p_offset not between 0 and 119 then raise exception 'Calendário inválido' using errcode='22023'; end if;
 m:=date_trunc('month',p_date)::date;
 if p_date>=private.card_date_in_month(m,v.closing_day) then m:=(m+interval '1 month')::date; end if;
 m:=(m+make_interval(months=>p_offset))::date;
 closes_on:=private.card_date_in_month(m,v.closing_day);
 starts_on:=greatest(private.card_date_in_month((m-interval '1 month')::date,v.closing_day),v.effective_from);
 due_on:=private.card_date_in_month(m,v.due_day);
 if due_on<=closes_on then due_on:=private.card_date_in_month((m+interval '1 month')::date,v.due_day); end if;
 return next;
end $$;

create function private.card_invoice(p_card uuid,p_date date,p_offset integer default 0) returns uuid
language plpgsql set search_path='' as $$
declare v public.card_cycle_versions; c record; result uuid;
begin
 select * into strict v from public.card_cycle_versions where card_id=p_card and effective_from<=p_date order by effective_from desc limit 1;
 select * into c from private.card_cycle(v.id,p_date,p_offset);
 select id into result from public.card_invoices where card_id=p_card and cycle_version_id=v.id and closes_on=c.closes_on;
 if result is null then
  insert into public.card_invoices(space_id,card_id,cycle_version_id,starts_on,closes_on,due_on)
   values(v.space_id,p_card,v.id,c.starts_on,c.closes_on,c.due_on) returning id into result;
 end if;
 return result;
end $$;

-- Derived waterfall, per cutoff AND immutable operation revision. It never posts money.
create function private.card_agenda(p_card uuid,p_cutoff date,p_revision bigint default 9223372036854775807) returns jsonb
language plpgsql stable set search_path='' as $$
declare r record; invoices jsonb:='[]'::jsonb; applications jsonb:='[]'::jsonb; sources jsonb:='[]'::jsonb; s jsonb;
 debt numeric; credit numeric; used numeric; total numeric:=0;
begin
 for r in select inv.*,coalesce(sum(item.amount_minor::numeric) filter(where tx.effective_on<=p_cutoff and op.revision<=p_revision),0) as raw,
  max(tx.effective_on) filter(where tx.effective_on<=p_cutoff and op.revision<=p_revision) as available_on
  from public.card_invoices inv left join public.card_items item on item.space_id=inv.space_id and item.invoice_id=inv.id
  left join public.card_transactions tx on tx.space_id=item.space_id and tx.id=item.transaction_id
  left join public.card_operations op on op.space_id=tx.space_id and op.id=tx.operation_id
  where inv.card_id=p_card group by inv.id order by inv.due_on,inv.closes_on,inv.id loop
  total:=total+r.raw;debt:=greatest(r.raw,0);
  if r.raw<0 then sources:=sources||jsonb_build_array(jsonb_build_object('invoice_id',r.id,'remaining',(-r.raw)::text,'available_on',r.available_on)); end if;
  if debt>0 and jsonb_array_length(sources)>0 then
   for i in 0..jsonb_array_length(sources)-1 loop
    s:=sources->i;credit:=(s->>'remaining')::numeric;used:=least(debt,credit);
    if used>0 then
     applications:=applications||jsonb_build_array(jsonb_build_object('source_invoice_id',s->>'invoice_id','target_invoice_id',r.id,
       'amount_minor',used::text,'applied_on',greatest((s->>'available_on')::date,r.available_on)));
     sources:=jsonb_set(sources,array[i::text,'remaining'],to_jsonb((credit-used)::text));debt:=debt-used;
    end if;
   end loop;
  end if;
  invoices:=invoices||jsonb_build_array(jsonb_build_object('id',r.id,'cycle_version_id',r.cycle_version_id,
   'starts_on',r.starts_on,'closes_on',r.closes_on,'due_on',r.due_on,'raw_minor',r.raw::text,'remaining_minor',debt::text));
 end loop;
 return jsonb_build_object('invoices',invoices,'applications',applications,'credit_sources',sources,'net_liability_minor',total::text);
end $$;

create function private.protect_card_account() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.credit_cards where liability_account_id=old.id) then
  raise exception 'Passivo gerenciado protegido' using errcode='23514',detail='MANAGED_CARD_ACCOUNT_PROTECTED';
 end if;
 if tg_op='DELETE' then return old; end if;return new;
end $$;
create trigger accounts_card_protection before update or delete on public.accounts for each row execute function private.protect_card_account();

revoke all on all functions in schema private from public,anon,authenticated;
