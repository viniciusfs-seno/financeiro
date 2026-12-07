-- Possible duplicates, as decided by the owner on 06/12/2026: same type, same amount, same account
-- and a date at most one day apart, ignoring movements that were already corrected.
-- Read only: the app and the Muse bridge ask the person to confirm before posting.

create function public.find_similar_personal_movements(p_kind text, p_account_id uuid, p_amount_minor text, p_effective_on date)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare ctx jsonb; sid uuid;
begin
  ctx := public.get_personal_onboarding_context();
  if ctx->>'state' is distinct from 'ready' then
    raise exception 'Contexto indisponível' using errcode = '55000', detail = 'CONTEXT_NOT_READY'; end if;
  sid := (ctx->>'space_id')::uuid;
  if p_kind is null or p_kind not in ('income', 'expense', 'transfer') or p_account_id is null or p_effective_on is null
    or p_amount_minor is null or p_amount_minor !~ '^[1-9][0-9]{0,14}$' then
    raise exception 'Parâmetros inválidos' using errcode = '22023', detail = 'INVALID_INPUT'; end if;
  return jsonb_build_object('version', 1, 'items', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', f.id, 'kind', f.kind, 'effective_on', f.effective_on, 'description', f.description,
      'amount_minor', f.amount_minor, 'category_name', f.category_name, 'created_at', f.created_at)
      order by abs(f.effective_on - p_effective_on), f.created_at desc), '[]')
    from (select * from public.personal_movement_facts f
      where f.space_id = sid and f.kind = p_kind and f.amount_minor = p_amount_minor
        and f.effective_on between p_effective_on - 1 and p_effective_on + 1
        and exists (select 1 from public.journal_lines l where l.space_id = sid and l.entry_id = f.id and l.account_id = p_account_id)
        and not exists (select 1 from public.personal_corrections pc where pc.space_id = sid and pc.original_entry_id = f.id)
      order by abs(f.effective_on - p_effective_on), f.created_at desc limit 3) f));
end $$;

revoke all on function public.find_similar_personal_movements(text, uuid, text, date) from public, anon, authenticated, service_role;
grant execute on function public.find_similar_personal_movements(text, uuid, text, date) to authenticated;
