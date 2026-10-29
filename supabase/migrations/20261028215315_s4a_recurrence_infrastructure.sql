-- S4A-T2: planning metadata only. No financial writer or public command.
create table private.recurrence_operation_manifests (
 space_id uuid not null, request_id uuid not null, transaction_id xid8 not null default pg_current_xact_id(),
 command text not null check(command ~ '^C(0[1-9]|1[0-4])$'), actor_id uuid not null,
 created_at timestamptz not null default statement_timestamp(),
 canonical_request jsonb not null check(jsonb_typeof(canonical_request)='object'),
 write_plan jsonb not null check(jsonb_typeof(write_plan)='array' and jsonb_array_length(write_plan)>0),
 financial_dependencies jsonb not null check(jsonb_typeof(financial_dependencies)='object'),
 expected_receipt jsonb not null check(jsonb_typeof(expected_receipt)='object'),
 primary key(space_id,request_id), unique(transaction_id),
 foreign key(space_id,actor_id) references public.financial_spaces(id,owner_user_id)
);
create table public.recurrence_space_heads (
 space_id uuid primary key references public.personal_space_bootstraps(space_id),
 revision bigint not null check(revision>0), last_operation_id uuid not null,
 foreign key(space_id,last_operation_id) references private.recurrence_operation_manifests(space_id,request_id)
);
create table public.recurrence_series (
 space_id uuid not null references public.personal_space_bootstraps(space_id), id uuid not null,
 revision bigint not null check(revision>0), lifecycle text not null check(lifecycle in('active','cancelled')),
 created_by uuid not null, created_at timestamptz not null default statement_timestamp(),
 last_operation_id uuid not null, last_event_id uuid not null,
 primary key(space_id,id), foreign key(space_id,created_by) references public.financial_spaces(id,owner_user_id),
 foreign key(space_id,last_operation_id) references private.recurrence_operation_manifests(space_id,request_id)
);
create table public.recurrence_versions (
 space_id uuid not null, id uuid not null, series_id uuid not null, series_revision bigint not null check(series_revision>0),
 name text not null check(name=btrim(name) and char_length(name) between 1 and 100),
 direction text not null check(direction in('income','expense')), nature text not null check(nature in('recurring_bill','subscription')),
 medium text not null check(medium in('bank','card')), expected_account_id uuid, expected_card_id uuid, category_id uuid,
 value_mode text not null check(value_mode in('fixed','estimated','unknown')), forecast_minor bigint,
 operation_id uuid not null, created_by uuid not null, created_at timestamptz not null default statement_timestamp(),
 primary key(space_id,id), unique(space_id,series_id,id), unique(space_id,series_id,series_revision),
 foreign key(space_id,series_id) references public.recurrence_series(space_id,id),
 foreign key(space_id,expected_account_id) references public.accounts(space_id,id),
 foreign key(space_id,expected_card_id) references public.credit_cards(space_id,id),
 foreign key(space_id,category_id) references public.categories(space_id,id),
 foreign key(space_id,created_by) references public.financial_spaces(id,owner_user_id),
 foreign key(space_id,operation_id) references private.recurrence_operation_manifests(space_id,request_id),
 check((value_mode='unknown' and forecast_minor is null) or
       (value_mode in('fixed','estimated') and forecast_minor is not null and forecast_minor between 0 and 900000000000000)),
 check((medium='bank' and expected_card_id is null) or (medium='card' and expected_account_id is null and direction='expense'))
);
create table public.recurrence_segments (
 space_id uuid not null, id uuid not null, series_id uuid not null,
 frequency text not null check(frequency in('weekly','monthly','yearly')), anchor_on date not null,
 preferred_day smallint, preferred_month smallint, nominal_start date not null, initial_ends_before date,
 nominal_end date, end_ordinal bigint check(end_ordinal>=0), paused_ordinals int8multirange not null default '{}',
 revision bigint not null check(revision>0), created_operation_id uuid not null, last_operation_id uuid not null,
 primary key(space_id,id), unique(space_id,series_id,id),
 foreign key(space_id,series_id) references public.recurrence_series(space_id,id),
 foreign key(space_id,created_operation_id) references private.recurrence_operation_manifests(space_id,request_id),
 foreign key(space_id,last_operation_id) references private.recurrence_operation_manifests(space_id,request_id),
 check(anchor_on between date '1900-01-01' and date '9999-12-31'),
 check(nominal_start between date '1900-01-01' and date '9999-12-31'),
 check(initial_ends_before is null or (initial_ends_before>nominal_start and initial_ends_before<=date '9999-12-31')),
 check(nominal_end is null or (nominal_end>=nominal_start and nominal_end<=date '9999-12-31')),
 check(initial_ends_before is null or (nominal_end is not null and nominal_end<=initial_ends_before)),
 check((frequency='weekly' and preferred_day is null and preferred_month is null) or
       (frequency='monthly' and preferred_day is not null and preferred_day=extract(day from anchor_on) and preferred_month is null) or
       (frequency='yearly' and preferred_day is not null and preferred_month is not null
        and preferred_day=extract(day from anchor_on) and preferred_month=extract(month from anchor_on)))
);
create table public.recurrence_version_ranges (
 space_id uuid not null, series_id uuid not null, segment_id uuid not null, version_id uuid not null,
 from_ordinal bigint not null check(from_ordinal>=0), until_ordinal bigint check(until_ordinal>from_ordinal), last_operation_id uuid not null,
 primary key(space_id,segment_id,from_ordinal),
 foreign key(space_id,series_id,segment_id) references public.recurrence_segments(space_id,series_id,id),
 foreign key(space_id,series_id,version_id) references public.recurrence_versions(space_id,series_id,id),
 foreign key(space_id,last_operation_id) references private.recurrence_operation_manifests(space_id,request_id)
);
create table public.recurrence_occurrences (
 space_id uuid not null, id uuid not null, series_id uuid not null, segment_id uuid not null,
 ordinal bigint not null check(ordinal>=0), nominal_on date not null, applied_version_id uuid not null, adjusted_on date not null,
 revision bigint not null check(revision>0), intent text not null check(intent in('active','paused','cancelled','waived')),
 due_mode text not null check(due_mode in('unknown','confirmed')), due_minor bigint,
 overrides jsonb not null default '{}' check(jsonb_typeof(overrides)='object' and
  (overrides - array['name','medium','expected_account_id','expected_card_id','category_id','value_mode','forecast_minor'])='{}'::jsonb),
 closure_event_id uuid, last_event_id uuid not null, last_operation_id uuid not null,
 primary key(space_id,id), unique(space_id,series_id,id), unique(space_id,series_id,segment_id,ordinal),
 foreign key(space_id,series_id,segment_id) references public.recurrence_segments(space_id,series_id,id),
 foreign key(space_id,series_id,applied_version_id) references public.recurrence_versions(space_id,series_id,id),
 foreign key(space_id,last_operation_id) references private.recurrence_operation_manifests(space_id,request_id),
 check(nominal_on between date '1900-01-01' and date '9999-12-31'),
 check(adjusted_on between date '1900-01-01' and date '9999-12-31'),
 check((due_mode='unknown' and due_minor is null) or
       (due_mode='confirmed' and due_minor is not null and due_minor between 1 and 900000000000000)),
 check(intent<>'waived' or (due_mode='unknown' and closure_event_id is null))
);
create table public.recurrence_events (
 space_id uuid not null, id uuid not null, series_id uuid not null, occurrence_id uuid,
 scope text not null check(scope in('series','occurrence')), series_revision bigint not null check(series_revision>0),
 entity_revision bigint not null check(entity_revision>0), event_type text not null check(event_type in(
 'series_created','terms_revised','schedule_replaced','lifecycle_paused','lifecycle_resumed','lifecycle_cancelled',
 'occurrence_rescheduled','due_confirmed','due_revised','waived','rebated','reopened_unknown','reopened_confirmed',
 'evidence_allocated','evidence_released','evidence_rebound','refund_closed','occurrence_terms_revised')),
 operation_id uuid not null, before_data jsonb not null check(jsonb_typeof(before_data)='object'),
 after_data jsonb not null check(jsonb_typeof(after_data)='object'), reason text not null check(reason=btrim(reason) and char_length(reason) between 1 and 300),
 created_by uuid not null, created_at timestamptz not null default statement_timestamp(),
 primary key(space_id,id), unique(space_id,series_id,id), unique(space_id,occurrence_id,id), unique(space_id,series_id,series_revision),
 foreign key(space_id,series_id) references public.recurrence_series(space_id,id),
 foreign key(space_id,series_id,occurrence_id) references public.recurrence_occurrences(space_id,series_id,id),
 foreign key(space_id,operation_id) references private.recurrence_operation_manifests(space_id,request_id),
 foreign key(space_id,created_by) references public.financial_spaces(id,owner_user_id),
 check((scope='occurrence')=(occurrence_id is not null)), check(scope<>'series' or entity_revision=series_revision)
);
alter table public.recurrence_series add foreign key(space_id,id,last_event_id)
 references public.recurrence_events(space_id,series_id,id) deferrable initially deferred;
alter table public.recurrence_occurrences add foreign key(space_id,id,last_event_id)
 references public.recurrence_events(space_id,occurrence_id,id) deferrable initially deferred;
alter table public.recurrence_occurrences add foreign key(space_id,id,closure_event_id)
 references public.recurrence_events(space_id,occurrence_id,id) deferrable initially deferred;
create table public.recurrence_origins (
 space_id uuid not null references public.personal_space_bootstraps(space_id), id uuid not null,
 kind text not null check(kind in('bank','card_purchase')), bank_line_id uuid, card_transaction_id uuid,
 current_allocation_id uuid, revision bigint not null check(revision>0), created_operation_id uuid not null, last_operation_id uuid not null,
 primary key(space_id,id),
 foreign key(space_id,bank_line_id) references public.journal_lines(space_id,id),
 foreign key(space_id,card_transaction_id) references public.card_transactions(space_id,id),
 foreign key(space_id,created_operation_id) references private.recurrence_operation_manifests(space_id,request_id),
 foreign key(space_id,last_operation_id) references private.recurrence_operation_manifests(space_id,request_id),
 check((kind='bank' and bank_line_id is not null and card_transaction_id is null) or
       (kind='card_purchase' and bank_line_id is null and card_transaction_id is not null))
);
create table public.recurrence_allocations (
 space_id uuid not null, id uuid not null, occurrence_id uuid not null, origin_id uuid not null,
 event_id uuid not null, operation_id uuid not null, amount_minor bigint not null check(amount_minor between 1 and 900000000000000),
 created_by uuid not null, created_at timestamptz not null default statement_timestamp(),
 primary key(space_id,id), unique(space_id,origin_id,id), unique(space_id,occurrence_id,id), unique(space_id,event_id,origin_id),
 foreign key(space_id,origin_id) references public.recurrence_origins(space_id,id),
 foreign key(space_id,occurrence_id) references public.recurrence_occurrences(space_id,id),
 foreign key(space_id,occurrence_id,event_id) references public.recurrence_events(space_id,occurrence_id,id),
 foreign key(space_id,operation_id) references private.recurrence_operation_manifests(space_id,request_id),
 foreign key(space_id,created_by) references public.financial_spaces(id,owner_user_id)
);
alter table public.recurrence_origins add foreign key(space_id,id,current_allocation_id)
 references public.recurrence_allocations(space_id,origin_id,id) deferrable initially deferred;
create table public.recurrence_allocation_releases (
 space_id uuid not null, allocation_id uuid not null, occurrence_id uuid not null, event_id uuid not null, operation_id uuid not null,
 reason text not null check(reason=btrim(reason) and char_length(reason) between 1 and 300),
 created_by uuid not null, created_at timestamptz not null default statement_timestamp(), primary key(space_id,allocation_id),
 foreign key(space_id,occurrence_id,allocation_id) references public.recurrence_allocations(space_id,occurrence_id,id),
 foreign key(space_id,occurrence_id,event_id) references public.recurrence_events(space_id,occurrence_id,id),
 foreign key(space_id,operation_id) references private.recurrence_operation_manifests(space_id,request_id),
 foreign key(space_id,created_by) references public.financial_spaces(id,owner_user_id)
);
create table public.recurrence_refund_proofs (
 space_id uuid not null, occurrence_id uuid not null, closure_event_id uuid not null, allocation_id uuid not null,
 refund_transaction_id uuid not null, operation_id uuid not null,
 primary key(space_id,closure_event_id,allocation_id,refund_transaction_id),
 foreign key(space_id,occurrence_id,closure_event_id) references public.recurrence_events(space_id,occurrence_id,id),
 foreign key(space_id,occurrence_id,allocation_id) references public.recurrence_allocations(space_id,occurrence_id,id),
 foreign key(space_id,refund_transaction_id) references public.card_transactions(space_id,id),
 foreign key(space_id,operation_id) references private.recurrence_operation_manifests(space_id,request_id)
);
create table public.recurrence_operation_receipts (
 space_id uuid not null, request_id uuid not null, command text not null check(command ~ '^C(0[1-9]|1[0-4])$'),
 contract_version smallint not null check(contract_version=1),
 request_payload jsonb not null check(jsonb_typeof(request_payload)='object'), result jsonb not null check(jsonb_typeof(result)='object'),
 created_by uuid not null, created_at timestamptz not null default statement_timestamp(), primary key(space_id,request_id),
 foreign key(space_id,request_id) references private.recurrence_operation_manifests(space_id,request_id),
 foreign key(space_id,created_by) references public.financial_spaces(id,owner_user_id)
);
create unique index recurrence_origin_bank_key on public.recurrence_origins(space_id,bank_line_id) where kind='bank';
create unique index recurrence_origin_card_key on public.recurrence_origins(space_id,card_transaction_id) where kind='card_purchase';
create unique index recurrence_occurrence_revision_key on public.recurrence_events(space_id,occurrence_id,entity_revision) where scope='occurrence';
create index recurrence_segments_start_idx on public.recurrence_segments(space_id,series_id,nominal_start,id);
create index recurrence_segments_end_idx on public.recurrence_segments(space_id,series_id,nominal_end);
create index recurrence_ranges_version_idx on public.recurrence_version_ranges(space_id,version_id);
create index recurrence_calendar_idx on public.recurrence_occurrences(space_id,adjusted_on,series_id,segment_id,ordinal);
create index recurrence_pending_idx on public.recurrence_occurrences(space_id,intent,adjusted_on,id);
create index recurrence_events_time_idx on public.recurrence_events(space_id,series_id,created_at,id);
create index recurrence_events_occurrence_idx on public.recurrence_events(space_id,occurrence_id,entity_revision);
create index recurrence_origins_pointer_idx on public.recurrence_origins(space_id,current_allocation_id);
create index recurrence_releases_event_idx on public.recurrence_allocation_releases(space_id,event_id);
create index recurrence_refunds_allocation_idx on public.recurrence_refund_proofs(space_id,allocation_id,closure_event_id);
create index recurrence_refunds_transaction_idx on public.recurrence_refund_proofs(space_id,refund_transaction_id);

-- Explicit ACL, including Supabase default service_role grants. Owner is checked
-- by tests; do not FORCE RLS on definer guard tables without redesigning guards.
do $$ declare t text; begin
 foreach t in array array['recurrence_space_heads','recurrence_series','recurrence_versions','recurrence_segments',
 'recurrence_version_ranges','recurrence_occurrences','recurrence_events','recurrence_origins','recurrence_allocations',
 'recurrence_allocation_releases','recurrence_refund_proofs','recurrence_operation_receipts'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy owner_read on public.%I for select to authenticated using
   (exists(select 1 from public.financial_spaces s where s.id=space_id and s.owner_user_id=(select auth.uid())))',t);
 end loop;
end $$;
alter table private.recurrence_operation_manifests enable row level security;
revoke all on private.recurrence_operation_manifests from public,anon,authenticated,service_role;
-- Explicit deny documents the private boundary without suppressing advisors.
-- Grants remain revoked; the verified technical owner retains integral vision.
create policy deny_client_access on private.recurrence_operation_manifests
 for all to anon,authenticated,service_role using(false) with check(false);
