-- RUN ONLY AGAINST AN ISOLATED DEVELOPMENT DATABASE AFTER THE S0 MIGRATION.
-- Execute with psql -v ON_ERROR_STOP=1 -f supabase/tests/01_s0_integration.sql
-- This deliberately creates disposable auth users inside ROLLBACK.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated','authenticated','s0-a@financeiro.local','', now(),now(),now()),
('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated','authenticated','s0-b@financeiro.local','', now(),now(),now());

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);

insert into public.financial_spaces(id, owner_user_id, name)
values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','Meu espaço');

insert into public.accounts(id,space_id,kind,name) values
('10000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','asset','Banco'),
('10000000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','asset','Reserva'),
('10000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','liability','Cartão'),
('10000000-0000-4000-8000-000000000004','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','expense','Alimentação'),
('10000000-0000-4000-8000-000000000005','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','income','Salário'),
('10000000-0000-4000-8000-000000000006','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','equity','Abertura');

select public.post_financial_event('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','opening',
 '10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006',100000,'2026-10-14','Abertura','s0-open');
select public.post_financial_event('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','transfer',
 '10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',10000,'2026-10-14','Para reserva','s0-transfer');
select public.post_financial_event('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','expense',
 '10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001',3500,'2026-10-14','Almoço','s0-expense');
select public.post_financial_event('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','income',
 '10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000005',200000,'2026-10-14','Salário','s0-income');
select public.post_financial_event('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','card_purchase',
 '10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000003',60000,'2026-10-14','Compra parcelada','s0-card-purchase');
select public.post_financial_event('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','card_payment',
 '10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001',15000,'2026-10-14','Pagamento parcial','s0-card-payment');

-- Force deferred balance validations before rolling back the test transaction.
set constraints journal_entry_balance immediate;

-- T01, T03, T04: asset, liability, income and consumption report without double counting.
do $$
declare
 v_bank numeric; v_reserve numeric; v_card numeric; v_food numeric; v_salary numeric; v_equity numeric;
begin
 select balance_minor into v_bank from public.account_balances where id='10000000-0000-4000-8000-000000000001';
 select balance_minor into v_reserve from public.account_balances where id='10000000-0000-4000-8000-000000000002';
 select balance_minor into v_card from public.account_balances where id='10000000-0000-4000-8000-000000000003';
 select balance_minor into v_food from public.account_balances where id='10000000-0000-4000-8000-000000000004';
 select balance_minor into v_salary from public.account_balances where id='10000000-0000-4000-8000-000000000005';
 select balance_minor into v_equity from public.account_balances where id='10000000-0000-4000-8000-000000000006';
 if v_bank is distinct from 271500 or v_reserve is distinct from 10000 or v_card is distinct from 45000 or
    v_food is distinct from 63500 or v_salary is distinct from 200000 or v_equity is distinct from 100000 then
   raise exception 'S0 accounting mismatch: bank %, reserve %, card %, food %, salary %, equity %',
      v_bank,v_reserve,v_card,v_food,v_salary,v_equity;
 end if;
 if exists (select 1 from public.journal_entries e left join public.journal_lines l on l.entry_id=e.id
    group by e.id having count(l.id) <> 2 or sum(l.amount_minor::numeric) <> 0) then
   raise exception 'Unbalanced journal found';
 end if;
end $$;

-- T11: repeated operation key returns existing id, not a second journal entry.
select public.post_financial_event('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','expense',
 '10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001',3500,'2026-10-14','Almoço','s0-expense');
do $$ begin
 if (select count(*) from public.journal_entries where idempotency_key='s0-expense') <> 1 then
   raise exception 'Idempotency failed';
 end if;
 begin
   perform public.post_financial_event('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','expense',
     '10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001',3600,'2026-10-14','Almoço','s0-expense');
   raise exception 'Idempotency key collision was allowed';
 exception when unique_violation then null; end;
end $$;

-- Switch identity to B. A's space/accounts/entries must be invisible and RPC denied.
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
 if (select count(*) from public.financial_spaces where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 0
    or (select count(*) from public.accounts where space_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 0
    or (select count(*) from public.journal_entries where space_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 0
    or (select count(*) from public.account_balances where space_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 0 then
   raise exception 'T10: RLS leaks foreign data';
 end if;
 begin
   perform public.post_financial_event('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','transfer',
      '10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',100,'2026-10-14','Invasão','attack');
   raise exception 'T10: unauthorized operation succeeded';
 exception when insufficient_privilege then null; end;
 begin
   insert into public.accounts(space_id,kind,name)
   values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','asset','Conta forjada');
   raise exception 'T10: unauthorized account insert succeeded';
 exception when insufficient_privilege then null; end;
end $$;

reset role;
set local role anon;
do $$ begin
 begin
   perform public.post_financial_event('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','transfer',
     '10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',100,'2026-10-14','Anon','anon');
   raise exception 'Anon could post a financial event';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
\echo 'S0 SQL integration tests completed (transaction rolled back).'
