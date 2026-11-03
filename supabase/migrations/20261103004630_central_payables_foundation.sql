-- Central de Contas. Additive planning/history only; never a financial ledger.
create table private.central_operation_manifests (
 space_id uuid not null references public.personal_space_bootstraps(space_id),request_id uuid not null,
 transaction_id xid8 not null default pg_current_xact_id(),actor_id uuid not null,
 command text not null check(command in('create','revise','reschedule','due','waive','rebate','reopen','cancel','restore','allocate','release','rebind','close_refund','preferences','reminder')),
 target_table text not null check(target_table in('payable_obligations','central_reminder_preferences','central_reminder_states')),target_key jsonb not null,event_id uuid not null,
 plan jsonb not null check(jsonb_typeof(plan)='array' and jsonb_array_length(plan) between 3 and 200),
 observed jsonb not null default '[]' check(jsonb_typeof(observed)='array'),
 receipt jsonb not null,primary key(space_id,request_id),unique(transaction_id),
 foreign key(space_id,actor_id) references public.financial_spaces(id,owner_user_id)
);
create table public.payable_obligations (
 space_id uuid not null references public.personal_space_bootstraps(space_id),id uuid not null,
 terms jsonb not null check(jsonb_typeof(terms)='object' and terms->>'direction'='expense'),
 due_on date not null check(due_on between date '1900-01-01' and date '9999-12-31'),
 due_minor bigint check(due_minor between 1 and 900000000000000),
 intent text not null check(intent in('active','waived','cancelled')),closure_event_id uuid,
 revision bigint not null check(revision>0),last_operation_id uuid not null,last_event_id uuid not null,
 created_by uuid not null,created_at timestamptz not null,
 primary key(space_id,id),check(intent<>'waived' or due_minor is null),
 foreign key(space_id,created_by) references public.financial_spaces(id,owner_user_id),
 foreign key(space_id,last_operation_id) references private.central_operation_manifests(space_id,request_id)
);
create table public.central_reminder_preferences (
 space_id uuid not null references public.personal_space_bootstraps(space_id),source_kind text not null check(source_kind in('payable','recurrence','invoice')),
 enabled boolean not null,lead_days integer not null check(lead_days between 0 and 365),overdue boolean not null,
 revision bigint not null check(revision>0),last_operation_id uuid not null,
 primary key(space_id,source_kind),foreign key(space_id,last_operation_id) references private.central_operation_manifests(space_id,request_id)
);
create table public.central_reminder_states (
 space_id uuid not null references public.personal_space_bootstraps(space_id),source_kind text not null check(source_kind in('payable','recurrence','invoice')),
 target_key text not null,target jsonb not null check(jsonb_typeof(target)='object'),situation_token text not null,
 seen boolean not null,snoozed_until date check(snoozed_until between date '1900-01-01' and date '9999-12-31'),
 revision bigint not null check(revision>0),last_operation_id uuid not null,
 primary key(space_id,source_kind,target_key),foreign key(space_id,last_operation_id) references private.central_operation_manifests(space_id,request_id),
 check(not seen or snoozed_until is null)
);
create table public.central_events (
 space_id uuid not null,id uuid not null,operation_id uuid not null,target_table text not null,target_key jsonb not null,
 command text not null,reason text not null check(reason=btrim(reason) and char_length(reason) between 1 and 300),
 before_image jsonb,after_image jsonb not null,created_by uuid not null,created_at timestamptz not null,
 primary key(space_id,id),unique(space_id,operation_id),
 foreign key(space_id,operation_id) references private.central_operation_manifests(space_id,request_id),
 foreign key(space_id,created_by) references public.financial_spaces(id,owner_user_id)
);
alter table public.payable_obligations add foreign key(space_id,last_event_id) references public.central_events(space_id,id) deferrable initially deferred;
alter table public.payable_obligations add foreign key(space_id,closure_event_id) references public.central_events(space_id,id) deferrable initially deferred;
create table public.central_operation_receipts (
 space_id uuid not null,request_id uuid not null,command text not null,request_payload jsonb not null,result jsonb not null,
 created_by uuid not null,created_at timestamptz not null,primary key(space_id,request_id),
 foreign key(space_id,request_id) references private.central_operation_manifests(space_id,request_id),
 foreign key(space_id,created_by) references public.financial_spaces(id,owner_user_id)
);
create table public.payable_allocations (
 space_id uuid not null,id uuid not null,obligation_id uuid not null,kind text not null check(kind in('bank','card_purchase')),
 canonical_id uuid not null,origin_ref jsonb not null,
 bank_line_id uuid generated always as (case when kind='bank' then canonical_id end) stored,
 card_transaction_id uuid generated always as (case when kind='card_purchase' then canonical_id end) stored,
 amount_minor bigint not null check(amount_minor between 1 and 900000000000000),
 operation_id uuid not null,event_id uuid not null,created_by uuid not null,created_at timestamptz not null,
 primary key(space_id,id),unique(space_id,obligation_id,id),
 foreign key(space_id,obligation_id) references public.payable_obligations(space_id,id),
 foreign key(space_id,bank_line_id) references public.journal_lines(space_id,id),
 foreign key(space_id,card_transaction_id) references public.card_transactions(space_id,id),
 foreign key(space_id,operation_id) references private.central_operation_manifests(space_id,request_id),
 foreign key(space_id,event_id) references public.central_events(space_id,id),
 foreign key(space_id,created_by) references public.financial_spaces(id,owner_user_id)
);
create table public.payable_allocation_releases (
 space_id uuid not null,allocation_id uuid not null,obligation_id uuid not null,operation_id uuid not null,event_id uuid not null,
 reason text not null check(reason=btrim(reason) and char_length(reason) between 1 and 300),created_by uuid not null,created_at timestamptz not null,
 primary key(space_id,allocation_id),foreign key(space_id,obligation_id,allocation_id) references public.payable_allocations(space_id,obligation_id,id),
 foreign key(space_id,operation_id) references private.central_operation_manifests(space_id,request_id),
 foreign key(space_id,event_id) references public.central_events(space_id,id),
 foreign key(space_id,created_by) references public.financial_spaces(id,owner_user_id)
);
create table public.payable_refund_proofs (
 space_id uuid not null,obligation_id uuid not null,closure_event_id uuid not null,allocation_id uuid not null,refund_transaction_id uuid not null,
 primary key(space_id,closure_event_id,allocation_id,refund_transaction_id),
 foreign key(space_id,obligation_id,allocation_id) references public.payable_allocations(space_id,obligation_id,id),
 foreign key(space_id,closure_event_id) references public.central_events(space_id,id),
 foreign key(space_id,refund_transaction_id) references public.card_transactions(space_id,id)
);
create table private.central_origin_claims (
 space_id uuid not null,kind text not null check(kind in('bank','card_purchase')),canonical_id uuid not null,
 source_kind text not null check(source_kind in('recurrence','payable')),allocation_id uuid not null,
 primary key(space_id,kind,canonical_id),unique(space_id,source_kind,allocation_id)
);
create index payable_calendar_idx on public.payable_obligations(space_id,due_on,id);
create index payable_allocations_obligation_idx on public.payable_allocations(space_id,obligation_id,id);
create index payable_allocations_origin_idx on public.payable_allocations(space_id,kind,canonical_id);
create index central_events_target_idx on public.central_events(space_id,target_table,created_at,id);
create index payable_refund_proofs_allocation_idx on public.payable_refund_proofs(space_id,allocation_id);

create function private.central_key(t text,r jsonb) returns jsonb language plpgsql stable set search_path='' as $$
declare k jsonb;
begin
 if t=any(array['payable_obligations','payable_allocations','central_events']) then k:=jsonb_build_object('space_id',r->'space_id','id',r->'id');
 elsif t='central_operation_receipts' then k:=jsonb_build_object('space_id',r->'space_id','request_id',r->'request_id');
 elsif t='central_reminder_preferences' then k:=jsonb_build_object('space_id',r->'space_id','source_kind',r->'source_kind');
 elsif t='central_reminder_states' then k:=jsonb_build_object('space_id',r->'space_id','source_kind',r->'source_kind','target_key',r->'target_key');
 elsif t='payable_allocation_releases' then k:=jsonb_build_object('space_id',r->'space_id','allocation_id',r->'allocation_id');
 elsif t='payable_refund_proofs' then k:=jsonb_build_object('space_id',r->'space_id','closure_event_id',r->'closure_event_id','allocation_id',r->'allocation_id','refund_transaction_id',r->'refund_transaction_id');
 else raise exception 'CENTRAL_INTEGRITY_ERROR' using errcode='23514';end if;
 if exists(select 1 from jsonb_each(k) where value='null'::jsonb) then raise exception 'CENTRAL_INTEGRITY_ERROR' using errcode='23514';end if;return k;
end $$;
create function private.central_image(t text,k jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;predicate text;
begin
 perform private.central_key(t,k);
 select string_agg(format('row_data.%I=row_source.%I',key,key),' and ') into predicate from jsonb_object_keys(k) key;
 execute format('select to_jsonb(row_data) from public.%I row_data cross join jsonb_populate_record(null::public.%I,$1) row_source where %s',t,t,predicate) into result using k;
 return result;
end $$;
create function private.central_row_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare m private.central_operation_manifests;b jsonb:=case when TG_OP='INSERT' then null else to_jsonb(old) end;
 a jsonb:=case when TG_OP='DELETE' then null else to_jsonb(new) end;k jsonb;item jsonb;
begin
 if TG_OP='DELETE' or (TG_OP='UPDATE' and TG_TABLE_NAME not in('payable_obligations','central_reminder_preferences','central_reminder_states')) then raise exception 'CENTRAL_HISTORY_IMMUTABLE' using errcode='23514';end if;
 k:=private.central_key(TG_TABLE_NAME,coalesce(a,b));
 select * into m from private.central_operation_manifests where transaction_id=pg_current_xact_id() for update;
 if not found or m.space_id::text<>k->>'space_id' or m.actor_id is distinct from auth.uid()
  or not exists(select 1 from public.financial_spaces where id=m.space_id and owner_user_id=m.actor_id) then raise exception 'CENTRAL_MANIFEST_REQUIRED' using errcode='23514';end if;
 select value into item from jsonb_array_elements(m.plan) where value->>'table'=TG_TABLE_NAME and value->'key'=k;
 if item is null or item->'before' is distinct from coalesce(b,'null'::jsonb) or item->'after' is distinct from coalesce(a,'null'::jsonb)
  or exists(select 1 from jsonb_array_elements(m.observed) x where x->>'table'=TG_TABLE_NAME and x->'key'=k) then raise exception 'CENTRAL_WRITE_PLAN_MISMATCH' using errcode='23514';end if;
 update private.central_operation_manifests set observed=observed||jsonb_build_array(item) where space_id=m.space_id and request_id=m.request_id;
 return new;
end $$;
create function private.central_commit_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare m private.central_operation_manifests;item jsonb;e public.central_events;r public.central_operation_receipts;primary_item jsonb;
begin
 select * into strict m from private.central_operation_manifests where space_id=new.space_id and request_id=new.request_id;
 if m.transaction_id<>pg_current_xact_id() or m.actor_id is distinct from auth.uid()
  or jsonb_array_length(m.plan)<>jsonb_array_length(m.observed)
  or exists((select value from jsonb_array_elements(m.plan) except select value from jsonb_array_elements(m.observed))
    union all(select value from jsonb_array_elements(m.observed) except select value from jsonb_array_elements(m.plan)))
  or (select count(distinct jsonb_build_array(value->'table',value->'key')) from jsonb_array_elements(m.plan))<>jsonb_array_length(m.plan)
 then raise exception 'CENTRAL_COMMIT_INCOMPLETE' using errcode='23514';end if;
 for item in select value from jsonb_array_elements(m.plan) loop
  if private.central_image(item->>'table',item->'key') is distinct from item->'after' then raise exception 'CENTRAL_FINAL_IMAGE_MISMATCH' using errcode='23514';end if;
 end loop;
 select * into strict e from public.central_events where space_id=m.space_id and id=m.event_id;
 select * into strict r from public.central_operation_receipts where space_id=m.space_id and request_id=m.request_id;
 select value into primary_item from jsonb_array_elements(m.plan) where value->>'table'=m.target_table and value->'key'=m.target_key;
 if primary_item is null or e.operation_id<>m.request_id or e.command<>m.command or e.target_table<>m.target_table or e.target_key<>m.target_key
  or e.before_image is distinct from nullif(primary_item->'before','null'::jsonb) or e.after_image is distinct from primary_item->'after'
  or e.created_by<>m.actor_id or r.created_by<>m.actor_id or r.command<>m.command or r.result is distinct from m.receipt
  or r.result->>'event_id' is distinct from m.event_id::text or r.result->>'request_id' is distinct from m.request_id::text
  or r.result->>'space_id' is distinct from m.space_id::text
 then raise exception 'CENTRAL_RECEIPT_EVENT_MISMATCH' using errcode='23514';end if;
 return null;
end $$;
create constraint trigger central_operation_complete after insert on private.central_operation_manifests deferrable initially deferred for each row execute function private.central_commit_guard();

-- Parent manifests guard writes; this derived private index enforces global N->1.
insert into private.central_origin_claims
 select space_id,kind,coalesce(bank_line_id,card_transaction_id),'recurrence',current_allocation_id from public.recurrence_origins where current_allocation_id is not null;
create function private.central_sync_claim() returns trigger language plpgsql security definer set search_path='' as $$
declare a public.payable_allocations;kind_value text;canonical uuid;old_allocation uuid;new_allocation uuid;source text;
begin
 if TG_TABLE_NAME='recurrence_origins' then
  source:='recurrence';kind_value:=new.kind;canonical:=coalesce(new.bank_line_id,new.card_transaction_id);
  old_allocation:=case when TG_OP='UPDATE' then old.current_allocation_id end;new_allocation:=new.current_allocation_id;
 elsif TG_TABLE_NAME='payable_allocations' then
  source:='payable';kind_value:=new.kind;canonical:=new.canonical_id;new_allocation:=new.id;
 else
  select * into strict a from public.payable_allocations where space_id=new.space_id and id=new.allocation_id;
  source:='payable';kind_value:=a.kind;canonical:=a.canonical_id;old_allocation:=a.id;
 end if;
 if old_allocation is not distinct from new_allocation then return new;end if;
 if old_allocation is not null then delete from private.central_origin_claims where space_id=new.space_id and kind=kind_value and canonical_id=canonical and source_kind=source and allocation_id=old_allocation;end if;
 if new_allocation is not null then
  begin insert into private.central_origin_claims values(new.space_id,kind_value,canonical,source,new_allocation);
  exception when unique_violation then raise exception 'CENTRAL_ORIGIN_OCCUPIED' using errcode='55000';end;
 end if;return new;
end $$;
create trigger central_sync_recurrence_claim after insert or update on public.recurrence_origins for each row execute function private.central_sync_claim();
create trigger central_sync_payable_claim after insert on public.payable_allocations for each row execute function private.central_sync_claim();
create trigger central_release_payable_claim after insert on public.payable_allocation_releases for each row execute function private.central_sync_claim();
create function private.central_claim_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare sid uuid:=coalesce(new.space_id,old.space_id);k text:=coalesce(new.kind,old.kind);canonical uuid:=coalesce(new.canonical_id,old.canonical_id);
 actual jsonb;expected jsonb;
begin
 select coalesce(jsonb_agg(jsonb_build_array(source_kind,allocation_id) order by source_kind,allocation_id),'[]') into expected from (
  select 'recurrence'::text source_kind,current_allocation_id allocation_id from public.recurrence_origins where space_id=sid and kind=k and coalesce(bank_line_id,card_transaction_id)=canonical and current_allocation_id is not null
  union all select 'payable',a.id from public.payable_allocations a where a.space_id=sid and a.kind=k and a.canonical_id=canonical
   and not exists(select 1 from public.payable_allocation_releases r where r.space_id=sid and r.allocation_id=a.id)
 ) q;
 select coalesce(jsonb_agg(jsonb_build_array(source_kind,allocation_id) order by source_kind,allocation_id),'[]') into actual from private.central_origin_claims where space_id=sid and kind=k and canonical_id=canonical;
 if actual is distinct from expected or jsonb_array_length(expected)>1 then raise exception 'CENTRAL_CLAIM_INTEGRITY' using errcode='23514';end if;return null;
end $$;
create constraint trigger central_claim_complete after insert or update or delete on private.central_origin_claims deferrable initially deferred for each row execute function private.central_claim_guard();

do $$ declare t text;r record;begin
 foreach t in array array['payable_obligations','payable_allocations','payable_allocation_releases','payable_refund_proofs','central_events','central_operation_receipts','central_reminder_preferences','central_reminder_states'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy owner_read on public.%I for select to authenticated using (exists(select 1 from public.financial_spaces s where s.id=%I.space_id and s.owner_user_id=(select auth.uid())))',t,t);
  execute format('create trigger central_write_plan before insert or update or delete on public.%I for each row execute function private.central_row_guard()',t);
 end loop;
 alter table private.central_operation_manifests enable row level security;
 alter table private.central_origin_claims enable row level security;
 create policy client_deny on private.central_operation_manifests for all using(false) with check(false);
 create policy client_deny on private.central_origin_claims for all using(false) with check(false);
 revoke all on private.central_operation_manifests,private.central_origin_claims from public,anon,authenticated,service_role;
 for r in select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) args from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and left(p.proname,8)='central_' loop
  execute format('revoke all on function %I.%I(%s) from public,anon,authenticated,service_role',r.nspname,r.proname,r.args);
 end loop;
end $$;
