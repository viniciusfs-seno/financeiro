import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { connect } from '../../scripts/local-db.mjs';

const kinds = ['asset', 'asset', 'liability', 'expense', 'income', 'equity'];
async function identity(db, user, role = 'authenticated') {
  await db.query(`set local role ${role}`);
  await db.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? '']);
}
async function fixture(db) {
  const users = [randomUUID(), randomUUID()];
  const spaces = [randomUUID(), randomUUID()];
  const accounts = [kinds.map(() => randomUUID()), kinds.map(() => randomUUID())];
  for (let i = 0; i < 2; i++) {
    await db.query('insert into auth.users(id) values($1)', [users[i]]);
    await identity(db, users[i]);
    await db.query('insert into public.financial_spaces(id,owner_user_id,name) values($1,$2,$3)',
      [spaces[i], users[i], `S0 fictício ${i}`]);
    for (let j = 0; j < kinds.length; j++) {
      await db.query('insert into public.accounts(id,space_id,kind,name) values($1,$2,$3,$4)',
        [accounts[i][j], spaces[i], kinds[j], `Conta fictícia ${j}`]);
    }
    await db.query('reset role');
  }
  await identity(db, users[0]);
  return { users, spaces, accounts };
}
function args(f, changes = {}, owner = 0) {
  return Object.values({ space: f.spaces[owner], kind: 'expense', debit: f.accounts[owner][3],
    credit: f.accounts[owner][0], amount: '3500', date: '2026-10-14', description: 'Teste fictício',
    key: 'expense', ...changes });
}
async function post(db, f, changes = {}, owner = 0) {
  const { rows } = await db.query('select public.post_financial_event($1,$2,$3,$4,$5,$6,$7,$8) as id',
    args(f, changes, owner));
  return rows[0].id;
}
async function rejects(db, sql, params, code) {
  await db.query('savepoint expected_failure');
  try { await assert.rejects(db.query(sql, params), { code }); }
  finally { await db.query('rollback to savepoint expected_failure'); }
}
function scenario(name, fn) {
  test(name, async () => {
    const db = await connect();
    try {
      await db.query('begin');
      const f = await fixture(db);
      await fn(db, f);
      await db.query('set constraints all immediate');
    } finally { await db.query('rollback'); await db.end(); }
  });
}
const rpc = 'select public.post_financial_event($1,$2,$3,$4,$5,$6,$7,$8)';

scenario('RLS: A/B acessam somente seu espaço, todas as tabelas e saldos', async (db, f) => {
  for (let i = 0; i < 2; i++) {
    await identity(db, f.users[i]);
    await post(db, f, {}, i);
  }
  for (let i = 0; i < 2; i++) {
    await identity(db, f.users[i]);
    for (const [table, field, count] of [
      ['financial_spaces', 'id', 1], ['memberships', 'space_id', 1], ['accounts', 'space_id', 6],
      ['journal_entries', 'space_id', 1], ['journal_lines', 'space_id', 2], ['account_balances', 'space_id', 6],
    ]) {
      const result = await db.query(`select ${field} as space from public.${table}`);
      assert.equal(result.rowCount, count, table);
      assert.ok(result.rows.every(r => r.space === f.spaces[i]), table);
    }
    assert.equal((await db.query('select * from public.account_balances_as_of($1,$2)',
      [f.spaces[1 - i], '2026-10-14'])).rowCount, 0);
    await rejects(db, rpc, args(f, {}, 1 - i), '42501');
    await rejects(db, 'insert into public.accounts(space_id,kind,name) values($1,$2,$3)',
      [f.spaces[1 - i], 'asset', 'Forjada'], '42501');
    await rejects(db, 'insert into public.financial_spaces(owner_user_id,name) values($1,$2)',
      [f.users[1 - i], 'Forjado'], '42501');
    assert.equal((await db.query('update public.accounts set name=$1 where space_id=$2',
      ['Ataque', f.spaces[1 - i]])).rowCount, 0);
  }
});

scenario('Grants: anon e authenticated sem identidade não acessam finanças', async (db, f) => {
  await post(db, f);
  await identity(db, null, 'anon');
  for (const table of ['financial_spaces','memberships','accounts','journal_entries','journal_lines','account_balances']) {
    await rejects(db, `select * from public.${table}`, [], '42501');
  }
  for (const table of ['financial_spaces','memberships','accounts','journal_entries','journal_lines']) {
    await rejects(db, `insert into public.${table} default values`, [], '42501');
    await rejects(db, `update public.${table} set ${table === 'financial_spaces' ? 'name=name' :
      table === 'memberships' ? 'role=role' : table === 'accounts' ? 'name=name' : 'space_id=space_id'}`, [], '42501');
  }
  await rejects(db, rpc, args(f), '42501');
  await rejects(db, 'select * from public.account_balances_as_of($1,$2)', [f.spaces[0], '2026-10-14'], '42501');
  await identity(db, null);
  for (const table of ['financial_spaces','memberships','accounts','journal_entries','journal_lines','account_balances']) {
    assert.equal((await db.query(`select * from public.${table}`)).rowCount, 0, table);
  }
  await rejects(db, rpc, args(f), '28000');
  await rejects(db, 'select * from public.account_balances_as_of($1,$2)', [f.spaces[0], '2026-10-14'], '28000');
});

scenario('Grants: escrita direta, exclusão e mudança de identidades são bloqueadas', async (db, f) => {
  const id = await post(db, f);
  for (const role of ['authenticated','anon']) {
    await identity(db, f.users[0], role);
    for (const table of ['memberships','journal_entries','journal_lines']) {
      await rejects(db, `insert into public.${table} default values`, [], '42501');
      await rejects(db, `update public.${table} set ${table === 'memberships' ? "role='owner'" : 'space_id=space_id'}`, [], '42501');
    }
    for (const table of ['financial_spaces','memberships','accounts','journal_entries','journal_lines']) {
      await rejects(db, `delete from public.${table}`, [], '42501');
    }
  }
  await identity(db, f.users[0]);
  await rejects(db, 'update public.financial_spaces set owner_user_id=$1 where id=$2', [f.users[1], f.spaces[0]], '23514');
  await rejects(db, "update public.accounts set kind='income' where id=$1", [f.accounts[0][0]], '23514');
  await rejects(db, 'update public.accounts set space_id=$1 where id=$2', [f.spaces[1], f.accounts[0][0]], '23514');
  await db.query('reset role');
  await rejects(db, 'update public.journal_entries set description=$1 where id=$2', ['Alterado', id], '23514');
  await rejects(db, 'delete from public.journal_lines where entry_id=$1', [id], '23514');
  await rejects(db, 'delete from public.journal_entries where id=$1', [id], '23514');
});

scenario('RPC: valida parâmetros e não deixa operações parciais', async (db, f) => {
  for (const changes of [
    { amount: '0' }, { amount: '-1' }, { amount: '900000000000001' }, { amount: null },
    { kind: null }, { kind: 'unknown' }, { date: null }, { date: '1899-12-31' },
    { date: '10000-01-01' }, { date: 'infinity' }, { key: ' ' }, { key: null },
    { key: 'x'.repeat(121) }, { description: 'x'.repeat(301) },
    { debit: null }, { credit: f.accounts[0][3] }, { debit: randomUUID() },
    { debit: f.accounts[1][3] }, { debit: f.accounts[0][0] },
  ]) await rejects(db, rpc, args(f, changes), '22023');
  assert.equal((await db.query('select * from public.journal_entries')).rowCount, 0);
  assert.equal((await db.query('select * from public.journal_lines')).rowCount, 0);
  // A failure during line insertion must roll back the header too.
  await db.query('reset role');
  await db.query(`create function private.s0_fail_credit() returns trigger language plpgsql as $$
    begin if new.amount_minor < 0 then raise exception 'Injected S0 failure' using errcode='23514'; end if;
    return new; end $$`);
  await db.query(`create trigger s0_fail_credit before insert on public.journal_lines
    for each row execute function private.s0_fail_credit()`);
  await identity(db, f.users[0]);
  await rejects(db, rpc, args(f), '23514');
  assert.equal((await db.query('select * from public.journal_entries')).rowCount, 0);
  assert.equal((await db.query('select * from public.journal_lines')).rowCount, 0);
});

scenario('Integridade: cabeçalho incompleto e adição posterior desbalanceada falham', async (db, f) => {
  const id = await post(db, f);
  await db.query('set constraints all immediate');
  await db.query('set constraints all deferred');
  await db.query('reset role');
  await db.query('savepoint bad_header');
  await db.query(`insert into public.journal_entries(space_id,kind,effective_on,idempotency_key,
    request_fingerprint,created_by) values($1,'expense','2026-10-14','bad','bad',$2)`, [f.spaces[0],f.users[0]]);
  await assert.rejects(db.query('set constraints all immediate'), { code: '23514' });
  await db.query('rollback to savepoint bad_header');
  await db.query('savepoint bad_line');
  await db.query('insert into public.journal_lines(space_id,entry_id,account_id,amount_minor) values($1,$2,$3,1)',
    [f.spaces[0], id, f.accounts[0][1]]);
  await assert.rejects(db.query('set constraints all immediate'), { code: '23514' });
  await db.query('rollback to savepoint bad_line');
  await rejects(db, 'insert into public.journal_lines(space_id,entry_id,account_id,amount_minor) values($1,$2,$3,1)',
    [f.spaces[0], id, f.accounts[1][1]], '23503');
  await rejects(db, 'insert into public.journal_lines(space_id,entry_id,account_id,amount_minor) values($1,$2,$3,0)',
    [f.spaces[0], id, f.accounts[0][1]], '23514');
});

scenario('Idempotência: mesmo UUID, conflito e retry após arquivamento', async (db, f) => {
  const id = await post(db, f, { key: ' repeated ' });
  assert.equal(await post(db, f, { key: 'repeated' }), id);
  await db.query('update public.accounts set archived_at=now() where id=$1', [f.accounts[0][0]]);
  assert.equal(await post(db, f, { key: 'repeated' }), id);
  await rejects(db, rpc, args(f, { key: 'repeated', amount: '3501' }), '23505');
  await rejects(db, rpc, args(f, { key: 'new' }), '22023');
  assert.equal((await db.query('select * from public.journal_entries')).rowCount, 1);
  assert.equal((await db.query('select * from public.journal_lines')).rowCount, 2);
});

scenario('Saldo por data: corte inclusivo, sinais, contas vazias e acumulado integral', async (db, f) => {
  await post(db, f, { kind:'opening', debit:f.accounts[0][0], credit:f.accounts[0][5],
    amount:'100000', date:'2026-10-01', key:'opening' });
  await post(db, f, { date:'2026-10-15' });
  await post(db, f, { kind:'card_purchase', credit:f.accounts[0][2], amount:'30000', key:'card' });
  await post(db, f, { kind:'card_payment', debit:f.accounts[0][2], amount:'15000', key:'payment' });
  const balance = async date => new Map((await db.query(
    'select * from public.account_balances_as_of($1,$2)', [f.spaces[0],date])).rows.map(r => [r.id,r.balance_minor]));
  const before = await balance('2026-09-30');
  assert.equal(before.size, 6);
  assert.ok([...before.values()].every(v => v === '0'));
  const today = await balance('2026-10-14');
  for (const [index, value] of [[0,'85000'],[1,'0'],[2,'15000'],[3,'30000'],[4,'0'],[5,'100000']]) {
    assert.equal(today.get(f.accounts[0][index]), value);
  }
  assert.equal((await balance('2026-10-15')).get(f.accounts[0][0]), '81500');
  const full = await db.query('select balance_minor from public.account_balances where id=$1', [f.accounts[0][0]]);
  assert.equal(full.rows[0].balance_minor, '81500');
  await rejects(db, 'select * from public.account_balances_as_of($1,$2)', [f.spaces[0],null], '22023');
  await rejects(db, 'select * from public.account_balances_as_of($1,$2)', [f.spaces[0],'infinity'], '22023');
});

scenario('Saldos SQL preservam centavos mesmo quando a soma excede Number.MAX_SAFE_INTEGER', async (db, f) => {
  for (let i=0; i<11; i++) await post(db,f,{amount:'900000000000000',key:`large-${i}`});
  await post(db,f,{amount:'1',key:'centavo'});
  const {rows} = await db.query('select balance_minor from public.account_balances_as_of($1,$2) where id=$3',
    [f.spaces[0],'2026-10-14',f.accounts[0][3]]);
  assert.equal(rows[0].balance_minor,'9900000000000001');
});

scenario('Segurança de catálogo: RLS, search_path, funções e grants mínimos', async (db) => {
  await db.query('reset role');
  const tables = await db.query(`select relname,relrowsecurity from pg_class c
    join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and relkind='r'`);
  assert.deepEqual(tables.rows.map(r=>r.relname).sort(),[
    'accounts','card_classifications','card_credit_audits','card_cycle_versions','card_invoices','card_items','card_operations','card_settings','card_transactions',
    'categories','credit_cards','financial_spaces','journal_entries','journal_lines','line_category_events','memberships','personal_corrections',
    'personal_operation_receipts','personal_space_bootstraps','technical_accounts',
    'classification_rule_versions','import_batches','import_claims','import_claim_reconciliations','import_rows','import_undos',
    // Additive T2 objects remain in the exact closed catalog; all RLS and
    // private-function ACL assertions below continue to cover them as well.
    'recurrence_space_heads','recurrence_series','recurrence_versions','recurrence_segments',
    'recurrence_version_ranges','recurrence_occurrences','recurrence_events','recurrence_origins',
    'recurrence_allocations','recurrence_allocation_releases','recurrence_refund_proofs','recurrence_operation_receipts',
    // Central additive catalog. Keep exact enumeration and all RLS/private ACL
    // checks below; financial writers and their contracts remain unchanged.
    'payable_obligations','payable_allocations','payable_allocation_releases','payable_refund_proofs',
    'central_events','central_operation_receipts','central_reminder_preferences','central_reminder_states','central_space_heads',
    // M3 planning metadata. Exact catalog, no direct client writes or ledger changes.
    'planning_resources','planning_heads','planning_events','planning_receipts',
  ].sort());
  assert.ok(tables.rows.every(r => r.relrowsecurity));
  const funcs = await db.query(`select n.nspname,p.proname,p.prosecdef,p.proconfig,
    has_function_privilege('anon',p.oid,'EXECUTE') as anon,
    has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname in ('public','private')`);
  for (const fn of funcs.rows) {
    assert.ok(fn.proconfig?.includes('search_path=""'), fn.proname);
    assert.equal(fn.anon, false, fn.proname);
    if (fn.nspname === 'private') assert.equal(fn.authenticated,false,fn.proname);
    if (fn.proname === 'account_balances_as_of') assert.equal(fn.prosecdef,false);
    if (['list_personal_movements','get_personal_movement','list_personal_categories',
      'list_personal_classification_history','get_personal_period_summary','get_personal_correction_receipt'].includes(fn.proname)) {
      assert.equal(fn.prosecdef,false,fn.proname);
      assert.equal(fn.authenticated,true,fn.proname);
    }
  }
  const view = await db.query("select reloptions from pg_class where oid='public.account_balances'::regclass");
  assert.ok(view.rows[0].reloptions.includes('security_invoker=true'));
  const facts = await db.query("select reloptions from pg_class where oid='public.personal_movement_facts'::regclass");
  assert.ok(facts.rows[0].reloptions.includes('security_invoker=true'));
});

test('Concorrência: mesma chave, conflito e operações distintas em conexões reais', async () => {
  const setup = await connect();
  const clients = [];
  try {
    await setup.query('begin');
    const f = await fixture(setup);
    await setup.query('commit');
    // Open guarded connections before holding financial locks. Synchronous
    // Docker inspection on Windows must not starve COMMIT callbacks mid-race.
    // connect() includes synchronous Docker inspection. Await each connection
    // here so its 10s handshake cannot expire while seven inspections block JS.
    // Only setup is sequential: all eight financial workers below still race.
    for (let i=0;i<8;i++) clients.push(await connect());
    const worker = async (db,changes) => {
      try {
        await db.query('begin');
        await db.query("set local statement_timeout='15s'");
        await identity(db, f.users[0]);
        const id = await post(db, f, changes);
        await db.query('commit');
        return id;
      } catch (error) { await db.query('rollback'); throw error; }
    };
    const repeatedResults = await Promise.allSettled(clients.map(db=>worker(db,{key:'race'})));
    for(const result of repeatedResults) if(result.status==='rejected') throw result.reason;
    const repeated = repeatedResults.map(result=>result.value);
    assert.equal(new Set(repeated).size,1);
    const conflict = await Promise.allSettled([
      worker(clients[0],{key:'conflict',amount:'1'}), worker(clients[1],{key:'conflict',amount:'2'}),
    ]);
    assert.equal(conflict.filter(r => r.status==='fulfilled').length,1);
    assert.equal(conflict.find(r => r.status==='rejected').reason.code,'23505');
    const distinct = await Promise.allSettled(clients.map((db,i)=>worker(db,{key:`distinct-${i}`,amount:'1'})));
    for(const result of distinct) if(result.status==='rejected') throw result.reason;
    const {rows} = await setup.query(`select count(distinct e.id) as entries,count(l.id) as lines,
      sum(l.amount_minor) as total from public.journal_entries e
      join public.journal_lines l on l.entry_id=e.id where e.space_id=$1`,[f.spaces[0]]);
    assert.deepEqual(rows[0],{entries:'10',lines:'20',total:'0'});
  } finally {
    // Immutable posted history is intentionally retained as synthetic data in this
    // disposable local DB. A guarded local reset removes it before the next run.
    await setup.end();
    await Promise.all(clients.map(c => c.end()));
  }
});

test('Concorrência: retry aguarda a primeira transação antes de retornar o mesmo UUID', async () => {
  const setup = await connect(), first = await connect(), second = await connect();
  try {
    await setup.query('begin');
    const f = await fixture(setup);
    await setup.query('commit');
    for (const db of [first,second]) {
      await db.query('begin');
      await db.query("set local statement_timeout='15s'");
      await identity(db,f.users[0]);
    }
    const name = `financeiro-s0-${randomUUID()}`;
    await second.query("select set_config('application_name',$1,true)",[name]);
    const id = await post(first,f,{key:'blocked-retry'});
    // Attach rejection handler immediately so a timeout cannot become unhandled.
    const pending = post(second,f,{key:'blocked-retry'}).then(
      value => ({value}), error => ({error}));
    let waiting = false;
    const deadline = Date.now()+5000;
    while (Date.now()<deadline) {
      const result = await setup.query(`select 1 from pg_stat_activity
        where application_name=$1 and wait_event_type='Lock'`,[name]);
      if (result.rowCount) { waiting=true; break; }
      await new Promise(resolve => setTimeout(resolve,25));
    }
    assert.ok(waiting,'Second transaction must actually wait for the first');
    await first.query('commit');
    const result = await pending;
    if (result.error) throw result.error;
    assert.equal(result.value,id);
    await second.query('commit');
  } finally {
    await first.query('rollback'); await second.query('rollback');
    await Promise.all([setup.end(),first.end(),second.end()]);
  }
});
