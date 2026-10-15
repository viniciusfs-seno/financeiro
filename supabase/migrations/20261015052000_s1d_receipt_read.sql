create function public.get_personal_correction_receipt(p_request_id uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare ctx jsonb; c public.personal_corrections;
begin
  ctx:=public.get_personal_onboarding_context();
  if ctx->>'state' is distinct from 'ready' then raise exception 'Contexto indisponível' using errcode='55000',detail='CONTEXT_NOT_READY'; end if;
  if p_request_id is null then raise exception 'Pedido inválido' using errcode='22023',detail='INVALID_INPUT'; end if;
  select * into c from public.personal_corrections where space_id=(ctx->>'space_id')::uuid and request_id=p_request_id;
  if not found then return jsonb_build_object('version',1,'state','not_found'); end if;
  return jsonb_build_object('version',1,'state','found','result',jsonb_build_object('version',1,'operation','movement_correct',
    'space_id',c.space_id,'request_id',c.request_id,'original_entry_id',c.original_entry_id,
    'reversal_entry_id',c.reversal_entry_id,'replacement_entry_id',c.replacement_entry_id,'replayed',true));
end;
$$;
revoke all on function public.get_personal_correction_receipt(uuid) from public,anon,authenticated;
grant execute on function public.get_personal_correction_receipt(uuid) to authenticated;
