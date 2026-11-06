-- M4: presentation preferences only. No financial writer, ledger, or financial projection.
create function private.m4_default_preferences() returns jsonb
language sql immutable set search_path='' as $$
 select '{"theme":"system","discreet":false,"motion":"system","density":"comfortable","motivation":false,"shortcuts":["central","movement","panorama","planning","calendar","recurrence","payable"]}'::jsonb;
$$;

create function private.m4_preferences(p jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
begin
 if jsonb_typeof(p) is distinct from 'object' then
  raise exception 'Preferências inválidas' using errcode='22023',detail='PREFERENCES_INVALID_INPUT';
 end if;
 if (select count(*) from jsonb_object_keys(p))<>6
  or not p ?& array['theme','discreet','motion','density','motivation','shortcuts']
  or jsonb_typeof(p->'theme') is distinct from 'string' or p->>'theme' not in ('system','light','dark')
  or jsonb_typeof(p->'discreet') is distinct from 'boolean'
  or jsonb_typeof(p->'motion') is distinct from 'string' or p->>'motion' not in ('system','reduced')
  or jsonb_typeof(p->'density') is distinct from 'string' or p->>'density' not in ('comfortable','compact')
  or jsonb_typeof(p->'motivation') is distinct from 'boolean'
  or jsonb_typeof(p->'shortcuts') is distinct from 'array' then
  raise exception 'Preferências inválidas' using errcode='22023',detail='PREFERENCES_INVALID_INPUT';
 end if;
 if jsonb_array_length(p->'shortcuts')<>7
  or exists(select 1 from jsonb_array_elements(p->'shortcuts') x where jsonb_typeof(x) is distinct from 'string')
  or (select count(distinct x) from jsonb_array_elements_text(p->'shortcuts') x)<>7
  or exists(select 1 from jsonb_array_elements_text(p->'shortcuts') x where x not in ('central','movement','panorama','planning','calendar','recurrence','payable')) then
  raise exception 'Atalhos inválidos' using errcode='22023',detail='PREFERENCES_INVALID_INPUT';
 end if;
 return p;
end $$;

create table private.user_experience_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null check(revision>0),
 preferences jsonb not null check(preferences=private.m4_preferences(preferences)),
 updated_at timestamptz not null default clock_timestamp()
);
create table private.user_experience_preference_receipts (
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 payload jsonb not null,
 receipt jsonb not null,
 created_at timestamptz not null default clock_timestamp(),
 primary key(user_id,request_id)
);
alter table private.user_experience_preferences enable row level security;
alter table private.user_experience_preference_receipts enable row level security;
create policy m4_clients_denied on private.user_experience_preferences as restrictive for all to anon,authenticated using(false) with check(false);
create policy m4_clients_denied on private.user_experience_preference_receipts as restrictive for all to anon,authenticated using(false) with check(false);
revoke all on private.user_experience_preferences,private.user_experience_preference_receipts from public,anon,authenticated,service_role;

create function public.get_personal_experience_preferences() returns jsonb
language plpgsql stable security definer set search_path='' set statement_timeout='8s' as $$
declare actor uuid:=auth.uid();r private.user_experience_preferences;
begin
 if actor is null then raise exception 'Autenticação necessária' using errcode='42501';end if;
 perform private.personal_operation_space();
 select * into r from private.user_experience_preferences where user_id=actor;
 return jsonb_build_object('version',1,'user_id',actor,'revision',coalesce(r.revision,0)::text,
  'preferences',coalesce(r.preferences,private.m4_default_preferences()));
end $$;

create function public.set_personal_experience_preferences(p_input jsonb) returns jsonb
language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare actor uuid:=auth.uid();request uuid;expected bigint;prefs jsonb;previous private.user_experience_preference_receipts;
 current_revision bigint;result jsonb;
begin
 if actor is null then raise exception 'Autenticação necessária' using errcode='42501';end if;
 perform private.personal_operation_space();
 if jsonb_typeof(p_input) is distinct from 'object' then
  raise exception 'Pedido inválido' using errcode='22023',detail='PREFERENCES_INVALID_INPUT';
 end if;
 if (select count(*) from jsonb_object_keys(p_input))<>3
  or not p_input ?& array['request_id','expected_revision','preferences']
  or jsonb_typeof(p_input->'request_id') is distinct from 'string'
  or p_input->>'request_id' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  or jsonb_typeof(p_input->'expected_revision') is distinct from 'string'
  or p_input->>'expected_revision' !~ '^(0|[1-9][0-9]{0,18})$' then
  raise exception 'Pedido inválido' using errcode='22023',detail='PREFERENCES_INVALID_INPUT';
 end if;
 if (p_input->>'expected_revision')::numeric>9223372036854775806 then
  raise exception 'Revisão inválida' using errcode='22023',detail='PREFERENCES_INVALID_INPUT';
 end if;
 request:=(p_input->>'request_id')::uuid;expected:=(p_input->>'expected_revision')::bigint;
 prefs:=private.m4_preferences(p_input->'preferences');
 -- A separate namespace: no financial/context locks or S0-S3 writer calls.
 perform pg_advisory_xact_lock(hashtextextended('m4:preferences:'||actor::text,0));
 select * into previous from private.user_experience_preference_receipts where user_id=actor and request_id=request;
 if found then
  if previous.payload<>p_input then
   raise exception 'Pedido já usado com outro conteúdo' using errcode='PT409',detail='PREFERENCES_REQUEST_CONFLICT';
  end if;
  return previous.receipt||jsonb_build_object('replayed',true);
 end if;
 select revision into current_revision from private.user_experience_preferences where user_id=actor;
 current_revision:=coalesce(current_revision,0);
 if expected<>current_revision then
  raise exception 'Preferências alteradas em outra sessão' using errcode='PT409',detail='PREFERENCES_REVISION_CONFLICT';
 end if;
 insert into private.user_experience_preferences(user_id,revision,preferences)
 values(actor,current_revision+1,prefs)
 on conflict(user_id) do update set revision=excluded.revision,preferences=excluded.preferences,updated_at=clock_timestamp();
 result:=jsonb_build_object('version',1,'user_id',actor,'request_id',request,'revision',(current_revision+1)::text,'preferences',prefs,'replayed',false);
 insert into private.user_experience_preference_receipts(user_id,request_id,payload,receipt) values(actor,request,p_input,result);
 return result;
end $$;
revoke all on function private.m4_default_preferences(),private.m4_preferences(jsonb) from public,anon,authenticated,service_role;
revoke all on function public.get_personal_experience_preferences(),public.set_personal_experience_preferences(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.get_personal_experience_preferences(),public.set_personal_experience_preferences(jsonb) to authenticated;
