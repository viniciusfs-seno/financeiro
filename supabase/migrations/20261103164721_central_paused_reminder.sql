-- A paused free M1 slot is not a collectible obligation. Preserve the slot,
-- its identity/history and review alerts; protected active slots remain active.
create or replace function private.central_reminder_view(sid uuid,target jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare source jsonb:=private.central_reminder_source(sid,target);v_target jsonb:=source->'target';ctx jsonb:=private.s4a_context(sid);day date:=(ctx->>'financial_day')::date;
 p jsonb;s jsonb;reason text;matching boolean;seen boolean;snoozed boolean;eligible boolean;
begin
 select private.s4a_wire(to_jsonb(t)) into p from public.central_reminder_preferences t where space_id=sid and source_kind=v_target->>'kind';
 p:=coalesce(p,jsonb_build_object('source_kind',v_target->'kind','enabled',true,'lead_days',3,'overdue',true,'revision','0'));
 select private.s4a_wire(to_jsonb(t)) into s from public.central_reminder_states t where space_id=sid and source_kind=v_target->>'kind' and target_key=v_target::text;
 reason:=case when (source->>'needs_review')::boolean then 'review'
  when (source->>'terminal')::boolean or source->'material'->>'intent'='paused' then null
  when (source->>'due_on')::date<day then case when (p->>'overdue')::boolean then 'overdue' end
  when (source->>'due_on')::date-day<=(p->>'lead_days')::integer then 'upcoming' end;
 matching:=coalesce(s->>'situation_token'=source->>'situation_token',false);seen:=matching and (s->>'seen')::boolean;
 snoozed:=coalesce(matching and (s->>'snoozed_until')::date>day,false);eligible:=(p->>'enabled')::boolean and reason is not null;
 return jsonb_build_object('version','1','space_id',sid,'context',ctx,'source',source,'preference',p,'decision',s,
  'evaluation',jsonb_build_object('eligible',eligible,'visible',eligible and not coalesce(seen,false) and not snoozed,'reason',reason,'seen',coalesce(seen,false),'snoozed',snoozed,'stale_decision',s is not null and not matching));
end $$;
