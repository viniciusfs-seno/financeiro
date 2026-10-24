-- Execute the exact write contract in a subtransaction which ALWAYS rolls back.
-- No preview receipt, ledger entry, allocation or draft can survive this function.
create or replace function public.preview_personal_card(p_request_id uuid,p_card_id uuid,p_expected_revision text,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare before_state jsonb; after_state jsonb; receipt jsonb; result jsonb; sid uuid;
begin
 sid:=private.personal_operation_space();
 before_state:=public.get_personal_cards(p_card_id=>p_card_id);
 begin
  receipt:=public.mutate_personal_card(p_request_id,p_card_id,p_expected_revision,p_action,p_data);
  -- Validate the entire graph before exposing the simulated effects. The setting
  -- and all tentative facts are rolled back with this subtransaction.
  set constraints all immediate;
  after_state:=public.get_personal_cards(p_card_id=>(receipt->>'card_id')::uuid);
  result:=jsonb_build_object('version',1,'space_id',sid,'request_id',p_request_id,'before',before_state,'after',after_state);
  raise exception 'Rollback obrigatório da prévia' using errcode='PZ001';
 exception when sqlstate 'PZ001' then null;
 end;
 return result;
end $$;
revoke all on function public.preview_personal_card(uuid,uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.preview_personal_card(uuid,uuid,text,text,jsonb) to authenticated;
