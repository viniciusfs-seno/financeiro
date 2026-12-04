-- Two places in the first hosted pilot. The same lock serializes issuance,
-- reservation replacement and acceptance through the existing HTTP gate.
create or replace function private.m5_issue_hosted_invitation(p_user uuid, p_token_hash text) returns uuid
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
  if exists(select 1 from private.m5_participants where user_id=p_user) then
    raise exception 'HOSTED_PARTICIPANT_NOT_ELIGIBLE' using errcode='42501';
  end if;
  update private.m5_invitations set state='revoked'
    where intended_user_id=p_user and state='pending';
  if (select count(*) from private.m5_participants where state='active') +
     (select count(*) from private.m5_invitations where intended_user_id is not null
       and state='pending' and expires_at>statement_timestamp()) >= 2 then
    raise exception 'HOSTED_PARTICIPANT_LIMIT' using errcode='54000';
  end if;
  insert into private.m5_invitations(email,token_hash,intended_user_id)
    values(recipient,p_token_hash,p_user) returning id into invitation;
  return invitation;
end $$;

create or replace function private.m5_check_invitation_identity() returns trigger
language plpgsql set search_path='' as $$
declare hosted_mode boolean; target_user uuid;
begin
  select hosted into hosted_mode from private.m5_pilot_control where singleton for share;
  select intended_user_id into target_user from private.m5_invitations where id=new.invitation_id;
  if (hosted_mode and target_user is distinct from new.user_id)
     or (target_user is not null and (hosted_mode is distinct from true or target_user<>new.user_id)) then
    raise exception 'INVITATION_UNAVAILABLE' using errcode='42501';
  end if;
  if hosted_mode and (select count(*) from private.m5_participants where state='active') >= 2 then
    raise exception 'HOSTED_PARTICIPANT_LIMIT' using errcode='54000';
  end if;
  return new;
end $$;

revoke all on function private.m5_issue_hosted_invitation(uuid,text), private.m5_check_invitation_identity()
  from public,anon,authenticated,service_role;
