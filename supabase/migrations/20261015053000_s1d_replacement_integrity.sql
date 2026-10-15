-- PR #9 review: prove every replacement line, independently of S0 balance/receipts.
-- Additive hardening: preserve historical migrations, RPC contracts and triggers.
create or replace function private.require_correction_integrity() returns trigger
language plpgsql security definer set search_path='' as $$
declare c public.personal_corrections; original public.journal_entries; reversed public.journal_entries; sub public.journal_entries; eid uuid; p jsonb; a uuid; amount numeric;
  expected_debit uuid; expected_credit uuid; replacement_count bigint; replacement_sum numeric;
begin
  if tg_table_name='personal_corrections' then eid:=new.reversal_entry_id;
  elsif tg_table_name='journal_entries' then eid:=new.id; else eid:=new.entry_id; end if;
  for c in select * from public.personal_corrections where space_id=new.space_id and eid in(original_entry_id,reversal_entry_id,replacement_entry_id) loop
    select * into original from public.journal_entries where space_id=c.space_id and id=c.original_entry_id;
    select * into reversed from public.journal_entries where space_id=c.space_id and id=c.reversal_entry_id;
    if original.kind not in('opening','income','expense','transfer') or reversed.kind<>'reversal' or reversed.origin<>'system'
      or reversed.effective_on<>original.effective_on or reversed.created_by<>c.created_by or reversed.description<>c.reason
      or not exists(select 1 from public.financial_spaces where id=c.space_id and owner_user_id=c.created_by)
      or c.request_payload->>'entry_id' is distinct from original.id::text or c.request_payload->>'reason' is distinct from c.reason
      or (select count(*) from public.journal_lines where space_id=c.space_id and entry_id=original.id)<>2
      or exists(select 1 from
        (select account_id,amount_minor from public.journal_lines where space_id=c.space_id and entry_id=original.id) o
        full join (select account_id,amount_minor from public.journal_lines where space_id=c.space_id and entry_id=reversed.id) r using(account_id)
        where o.amount_minor is null or r.amount_minor is null or o.amount_minor::numeric<>-r.amount_minor::numeric) then
      raise exception 'Compensação inconsistente' using errcode='23514',detail='CORRECTION_INTEGRITY_ERROR'; end if;
    p:=c.request_payload->'replacement';
    if p is not null and p<>'null'::jsonb and ((original.kind='opening' and (p->>'kind'<>'opening' or not exists(
      select 1 from public.journal_lines l join public.accounts ac on ac.space_id=l.space_id and ac.id=l.account_id
      where l.space_id=c.space_id and l.entry_id=original.id and ac.kind='asset' and l.account_id::text=p->>'account_id')))
      or (original.kind<>'opening' and p->>'kind'='opening')) then
      raise exception 'Natureza do substituto inconsistente' using errcode='23514',detail='CORRECTION_INTEGRITY_ERROR'; end if;
    if c.replacement_entry_id is null then
      if p is not null and p<>'null'::jsonb and (p->>'kind'<>'opening' or p->>'amount_minor'<>'0') then
        raise exception 'Substituto ausente' using errcode='23514',detail='CORRECTION_INTEGRITY_ERROR'; end if;
    else
      select * into sub from public.journal_entries where space_id=c.space_id and id=c.replacement_entry_id;
      -- Validate the entire posting, even after the initial receipt was checked.
      if p is null or jsonb_typeof(p) is distinct from 'object' or p->>'version' is distinct from '1'
        or p->>'kind' is null or p->>'kind' not in('opening','income','expense','transfer')
        or p->>'amount_minor' is null or p->>'amount_minor' !~ '^[1-9][0-9]{0,14}$' then
        raise exception 'Payload do substituto inconsistente' using errcode='23514',detail='CORRECTION_INTEGRITY_ERROR'; end if;
      expected_debit:=null; expected_credit:=null;
      if p->>'kind'='transfer' then
        select ac.id into expected_debit from public.accounts ac where ac.space_id=c.space_id
          and ac.id=(p->>'destination_account_id')::uuid and ac.kind='asset';
        expected_credit:=(p->>'account_id')::uuid;
      elsif p->>'kind'='expense' then
        select t.account_id into expected_debit from public.technical_accounts t
          join public.accounts ac on ac.space_id=t.space_id and ac.id=t.account_id and ac.kind='expense'
          where t.space_id=c.space_id and t.purpose='general_expense';
        expected_credit:=(p->>'account_id')::uuid;
      else
        expected_debit:=(p->>'account_id')::uuid;
        select t.account_id into expected_credit from public.technical_accounts t
          join public.accounts ac on ac.space_id=t.space_id and ac.id=t.account_id
            and ac.kind=case when p->>'kind'='opening' then 'equity' else 'income' end
          where t.space_id=c.space_id
            and t.purpose=case when p->>'kind'='opening' then 'opening_equity' else 'general_income' end;
      end if;
      select l.account_id into a from public.journal_lines l join public.accounts ac on ac.space_id=l.space_id and ac.id=l.account_id
        where l.space_id=c.space_id and l.entry_id=sub.id and ac.kind='asset' and (sub.kind<>'transfer' or l.amount_minor<0);
      select count(*),coalesce(sum(amount_minor::numeric),0),sum(amount_minor::numeric) filter(where amount_minor>0)
        into replacement_count,replacement_sum,amount from public.journal_lines where space_id=c.space_id and entry_id=sub.id;
      if p is null or p='null'::jsonb or sub.kind is distinct from p->>'kind' or sub.effective_on::text is distinct from p->>'effective_on'
        or sub.description is distinct from p->>'description' or sub.created_by<>c.created_by or a::text is distinct from p->>'account_id'
        or amount::text is distinct from p->>'amount_minor' or c.replacement_request_id is null
        or (p->>'amount_minor')::numeric>900000000000000
        or replacement_count<>2 or replacement_sum<>0
        or expected_debit is null or expected_credit is null or expected_debit=expected_credit
        or not exists(select 1 from public.journal_lines l where l.space_id=c.space_id and l.entry_id=sub.id
          and l.account_id=expected_debit and l.amount_minor::numeric=(p->>'amount_minor')::numeric)
        or not exists(select 1 from public.journal_lines l where l.space_id=c.space_id and l.entry_id=sub.id
          and l.account_id=expected_credit and l.amount_minor::numeric=-(p->>'amount_minor')::numeric)
        or (sub.kind<>'opening' and not exists(select 1 from public.personal_operation_receipts r where r.space_id=c.space_id
          and r.operation='movement_post' and r.request_id=c.replacement_request_id and r.entry_id=sub.id
          and r.request_payload->'category_id' is not distinct from p->'category_id'
          and r.request_payload->'destination_account_id' is not distinct from p->'destination_account_id')) then
        raise exception 'Substituto inconsistente' using errcode='23514',detail='CORRECTION_INTEGRITY_ERROR'; end if;
    end if;
  end loop;
  if exists(select 1 from public.journal_entries e where e.space_id=new.space_id and e.id=eid and e.kind='reversal'
    and not exists(select 1 from public.personal_corrections linked where linked.space_id=e.space_id and linked.reversal_entry_id=e.id)) then
    raise exception 'Compensação sem vínculo' using errcode='23514',detail='CORRECTION_INTEGRITY_ERROR'; end if;
  return null;
end;
$$;
revoke all on function private.require_correction_integrity() from public,anon,authenticated;
