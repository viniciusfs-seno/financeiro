-- Hosted pilot is opt-in by a database operator. Host suspension must use
-- the existing suspension control, never the local harness compatibility mode.
alter table private.m5_pilot_control
  add column hosted boolean not null default false,
  add constraint m5_hosted_requires_admission check (not hosted or enabled);

alter table private.m5_invitations
  add column intended_user_id uuid references auth.users(id),
  drop constraint m5_invitations_email_check,
  add constraint m5_invitation_identity_kind check (
    (intended_user_id is null and email ~ '^[a-zA-Z0-9.+_-]+@example[.]invalid$') or
    (intended_user_id is not null and email = lower(email) and length(email) <= 254
      and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
      and email !~ '@example[.]invalid$')
  );

create function private.m5_issue_hosted_invitation(p_user uuid, p_token_hash text) returns uuid
language plpgsql set search_path='' set statement_timeout='8s' as $$
declare recipient text; invitation uuid;
begin
  if p_user is null or p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'INVALID_HOSTED_INVITATION' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('m5:pilot:capacity',0));
  if not exists(select 1 from private.m5_pilot_control where singleton and hosted and enabled and not suspended for share) then
    raise exception 'HOSTED_PILOT_UNAVAILABLE' using errcode='42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('m5:access:'||p_user::text,0));
  select lower(email) into recipient from auth.users
    where id=p_user and email_confirmed_at is not null and not is_anonymous;
  if recipient is null or recipient ~ '@example[.]invalid$' then
    raise exception 'VERIFIED_HOSTED_IDENTITY_REQUIRED' using errcode='42501';
  end if;
  if exists(select 1 from private.m5_participants where state='active' or user_id=p_user) then
    raise exception 'HOSTED_PARTICIPANT_NOT_ELIGIBLE' using errcode='42501';
  end if;
  update private.m5_invitations set state='revoked'
    where intended_user_id=p_user and state='pending';
  if exists(select 1 from private.m5_invitations where state='pending' and expires_at>statement_timestamp()) then
    raise exception 'HOSTED_INVITATION_ALREADY_PENDING' using errcode='54000';
  end if;
  insert into private.m5_invitations(email,token_hash,intended_user_id)
    values(recipient,p_token_hash,p_user) returning id into invitation;
  return invitation;
end $$;
revoke all on function private.m5_issue_hosted_invitation(uuid,text) from public,anon,authenticated,service_role;

create function private.m5_revoke_hosted_invitation(p_invitation uuid) returns boolean
language plpgsql set search_path='' set statement_timeout='8s' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('m5:pilot:capacity',0));
  update private.m5_invitations set state='revoked'
    where id=p_invitation and intended_user_id is not null and state='pending';
  return found;
end $$;
revoke all on function private.m5_revoke_hosted_invitation(uuid) from public,anon,authenticated,service_role;

-- Enforce UUID binding at the shared admission boundary without copying the
-- existing session validation, idempotency and concurrency checks.
create function private.m5_check_invitation_identity() returns trigger
language plpgsql set search_path='' as $$
declare hosted_mode boolean; target_user uuid;
begin
  select hosted into hosted_mode from private.m5_pilot_control where singleton for share;
  select intended_user_id into target_user from private.m5_invitations where id=new.invitation_id;
  if (hosted_mode and target_user is distinct from new.user_id)
     or (target_user is not null and (hosted_mode is distinct from true or target_user<>new.user_id)) then
    raise exception 'INVITATION_UNAVAILABLE' using errcode='42501';
  end if;
  if hosted_mode and exists(select 1 from private.m5_participants where state='active') then
    raise exception 'HOSTED_PARTICIPANT_LIMIT' using errcode='54000';
  end if;
  return new;
end $$;
revoke all on function private.m5_check_invitation_identity() from public,anon,authenticated,service_role;
create trigger m5_check_invitation_identity before insert on private.m5_participants
  for each row execute function private.m5_check_invitation_identity();

-- The catalog still excludes the raw control and invitation rows from export.
update private.m5_export_catalog e set shape_hash=(
  select md5(string_agg(a.attname||':'||format_type(a.atttypid,a.atttypmod),',' order by a.attnum))
  from pg_attribute a
  where a.attrelid=format('%I.%I',e.schema_name,e.table_name)::regclass and a.attnum>0 and not a.attisdropped
) where e.schema_name='private' and e.table_name in ('m5_pilot_control','m5_invitations');
