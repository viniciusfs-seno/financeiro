-- Direct admission reserves the existing identities without creating credentials.
alter table private.m5_participants alter column invitation_id drop not null;

create or replace function private.m5_check_invitation_identity() returns trigger
language plpgsql set search_path='' as $$
declare control private.m5_pilot_control; target_user uuid;
begin
  select * into control from private.m5_pilot_control where singleton for share;
  if new.invitation_id is null then
    if not (control.hosted and control.enabled and control.suspended and new.state='active')
       or not exists(select 1 from private.m5_initial_passwords where user_id=new.user_id and link_required
          and (rotated_at is not null or expires_at>statement_timestamp())) then
      raise exception 'DIRECT_ADMISSION_UNAVAILABLE' using errcode='42501';
    end if;
  else
    select intended_user_id into target_user from private.m5_invitations where id=new.invitation_id;
    if (control.hosted and target_user is distinct from new.user_id)
       or (target_user is not null and (control.hosted is distinct from true or target_user<>new.user_id)) then
      raise exception 'INVITATION_UNAVAILABLE' using errcode='42501';
    end if;
  end if;
  if control.hosted and (select count(*) from private.m5_participants where state='active')>=2 then
    raise exception 'HOSTED_PARTICIPANT_LIMIT' using errcode='54000';
  end if;
  return new;
end $$;

create function private.m5_open_direct_pilot(
  p_request uuid, p_expected bigint, p_users uuid[]
) returns jsonb language plpgsql set search_path='' set statement_timeout='8s' as $$
declare targets uuid[]; actor uuid; control private.m5_pilot_control;
  prior private.m5_control_receipts; payload jsonb; receipt jsonb;
begin
  select array_agg(distinct value order by value) into targets from unnest(p_users) as u(value) where value is not null;
  if p_request is null or p_expected is null or cardinality(p_users) is distinct from 2
     or cardinality(targets) is distinct from 2 then
    raise exception 'INVALID_DIRECT_PILOT_REQUEST' using errcode='22023';
  end if;
  payload:=jsonb_build_object('expected',p_expected,'users',targets);
  perform pg_advisory_xact_lock(hashtextextended('m5:pilot:capacity',0));
  foreach actor in array targets loop
    perform pg_advisory_xact_lock(hashtextextended('m5:access:'||actor::text,0));
  end loop;
  perform pg_advisory_xact_lock(hashtextextended('m5:control',0));
  select * into prior from private.m5_control_receipts where request_id=p_request;
  if found then
    if prior.operation<>'direct_pilot_open' or prior.payload<>payload then
      raise exception 'CONTROL_REQUEST_CONFLICT' using errcode='PT409';
    end if;
    return prior.receipt||jsonb_build_object('replayed',true);
  end if;
  select * into control from private.m5_pilot_control where singleton for update;
  if control.revision is distinct from p_expected then
    raise exception 'CONTROL_REVISION_CONFLICT' using errcode='PT409';
  end if;
  if not (control.hosted and control.enabled and control.suspended)
     or exists(select 1 from private.m5_participants where state='active' or user_id=any(targets))
     or exists(select 1 from private.m5_invitations where state='pending') then
    raise exception 'DIRECT_ADMISSION_UNAVAILABLE' using errcode='42501';
  end if;
  if (select count(*) from auth.users u join private.m5_initial_passwords s on s.user_id=u.id
       where u.id=any(targets) and not u.is_anonymous and u.email is not null
         and s.link_required and ((s.rotated_at is not null and u.email_confirmed_at is not null)
           or (s.rotated_at is null and s.expires_at>statement_timestamp())))<>2 then
    raise exception 'DIRECT_ADMISSION_IDENTITY_NOT_READY' using errcode='42501';
  end if;
  insert into private.m5_participants(user_id,state) select unnest(targets),'active';
  update private.m5_pilot_control set suspended=false,revision=revision+1 where singleton;
  receipt:=jsonb_build_object('version',1,'request_id',p_request,'revision',(control.revision+1)::text,
    'admitted',2,'suspended',false,'replayed',false);
  insert into private.m5_control_receipts(request_id,operation,payload,receipt)
    values(p_request,'direct_pilot_open',payload,receipt);
  return receipt;
end $$;

revoke all on function private.m5_open_direct_pilot(uuid,bigint,uuid[]) from public,anon,authenticated,service_role;
