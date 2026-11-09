-- AM5-04: accepted invitation history belongs to the accepting identity,
-- not to whoever currently possesses a recycled email address.
create or replace function private.m5_security_metadata(actor uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('participant',(select jsonb_build_object('state',p.state,'revision',p.revision::text,
  'accepted_at',p.accepted_at,'revoked_at',p.revoked_at) from private.m5_participants p where p.user_id=actor),
 'invitations',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'state',i.state,'created_at',i.created_at,'expires_at',i.expires_at)
  order by i.created_at,i.id),'[]'::jsonb) from private.m5_invitations i
  where i.accepted_by=actor or (i.accepted_by is null and lower(i.email)=(select lower(u.email) from auth.users u where u.id=actor))));
$$;
revoke all on function private.m5_security_metadata(uuid) from public,anon,authenticated,service_role;
