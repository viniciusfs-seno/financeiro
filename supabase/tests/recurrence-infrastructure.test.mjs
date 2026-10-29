import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { connect } from '../../scripts/local-db.mjs';
import { recurrenceNominalOn } from '../../packages/domain/src/recurrences.ts';

// Privileged fixtures only. No test dispatcher is installed or exposed to API.
const tables = ['recurrence_space_heads', 'recurrence_series', 'recurrence_versions',
  'recurrence_segments', 'recurrence_version_ranges', 'recurrence_occurrences',
  'recurrence_events', 'recurrence_origins', 'recurrence_allocations',
  'recurrence_allocation_releases', 'recurrence_refund_proofs', 'recurrence_operation_receipts'];
async function actor(db, user, role = 'authenticated') {
  await db.query(`set local role ${role}`);
  await db.query("select set_config('request.jwt.claim.sub',$1,true)", [user ?? '']);
}
async function fixture(db) {
  const user = randomUUID();
  await db.query('begin');
  await db.query('insert into auth.users(id) values($1)', [user]);
  await actor(db, user);
  const { rows: [{ result }] } = await db.query(`select public.complete_personal_onboarding(
    $1,'S4 T2 fictício','America/Fortaleza','Conta fictícia','0','2026-01-01') result`, [randomUUID()]);
  await db.query('commit');
  return { user, space: result.space_id, account: result.first_asset_account_id };
}
async function image(db, table, row) {
  assert.ok(tables.includes(table));
  return (await db.query(`select to_jsonb(jsonb_populate_record(null::public.${table},$1)) row`, [row])).rows[0].row;
}
async function planRow(db, table, row, before = null) {
  const after = await image(db, table, row);
  const { rows: [key] } = await db.query('select private.recurrence_key($1,$2) k, private.recurrence_key($1,$2)::text token', [table, after]);
  return { table, key: key.k, before, after, token: `${table}:${key.token}` };
}
async function operation(db, f) {
  const request = randomUUID(), series = randomUUID(), version = randomUUID(), segment = randomUUID(), event = randomUUID();
  const at = (await db.query('select statement_timestamp()::text at')).rows[0].at;
  const common = { space_id: f.space, last_operation_id: request };
  const rows = [];
  rows.push(await planRow(db, 'recurrence_space_heads', { ...common, revision: 1 }));
  rows.push(await planRow(db, 'recurrence_series', { ...common, id: series, revision: 1, lifecycle: 'active',
    created_by: f.user, created_at: at, last_event_id: event }));
  rows.push(await planRow(db, 'recurrence_versions', { space_id: f.space, id: version, series_id: series, series_revision: 1,
    name: 'Aluguel fictício', direction: 'expense', nature: 'recurring_bill', medium: 'bank', expected_account_id: f.account,
    expected_card_id: null, category_id: null, value_mode: 'fixed', forecast_minor: 10000,
    operation_id: request, created_by: f.user, created_at: at }));
  rows.push(await planRow(db, 'recurrence_segments', { ...common, id: segment, series_id: series, frequency: 'monthly',
    anchor_on: '2026-01-31', preferred_day: 31, preferred_month: null, nominal_start: '2026-02-10', initial_ends_before: null,
    nominal_end: null, end_ordinal: null, paused_ordinals: '{}', revision: 1, created_operation_id: request }));
  rows.push(await planRow(db, 'recurrence_version_ranges', { ...common, series_id: series, segment_id: segment,
    version_id: version, from_ordinal: 0, until_ordinal: null }));
  const beforeData = Object.fromEntries(rows.map(r => [r.token, r.before]));
  const afterData = Object.fromEntries(rows.map(r => [r.token, r.after]));
  rows.push(await planRow(db, 'recurrence_events', { space_id: f.space, id: event, series_id: series, occurrence_id: null,
    scope: 'series', series_revision: 1, entity_revision: 1, event_type: 'series_created', operation_id: request,
    before_data: beforeData, after_data: afterData, reason: 'Fixture fictícia local', created_by: f.user, created_at: at }));
  const payload = { version: 1, name: 'Aluguel fictício' }, result = { series_id: series, revision: '1' };
  rows.push(await planRow(db, 'recurrence_operation_receipts', { space_id: f.space, request_id: request, command: 'C01',
    contract_version: 1, request_payload: payload, result, created_by: f.user, created_at: at }));
  return { request, series, rows, manifest: { space_id: f.space, request_id: request, command: 'C01', actor_id: f.user,
    created_at: at, canonical_request: payload, write_plan: rows.map(row => ({ table: row.table, key: row.key, before: row.before, after: row.after })),
    financial_dependencies: {}, expected_receipt: result } };
}
async function manifest(db, op, changes = {}) {
  await db.query(`insert into private.recurrence_operation_manifests
    select * from jsonb_populate_record(null::private.recurrence_operation_manifests,
    $1::jsonb||jsonb_build_object('transaction_id',pg_current_xact_id()::text))`, [{ ...op.manifest, ...changes }]);
}
async function write(db, row) {
  assert.ok(tables.includes(row.table));
  await db.query(`insert into public.${row.table} select * from jsonb_populate_record(null::public.${row.table},$1)`, [row.after]);
}
async function attempt(db, fn, expected) {
  await db.query('savepoint rejection');
  try { await assert.rejects(fn(), expected); }
  finally { await db.query('rollback to savepoint rejection'); }
}
async function run(fn) {
  const db = await connect();
  try { await db.query("set statement_timeout = '8s'"); await fn(db); }
  finally { await db.query('rollback'); await db.end(); }
}

// Local privileged physical fixtures, not implementations of C01-C14. They
// exercise exact row sets/COMMIT while the product write surface stays closed.
function syncPlan(op) {
  const event = op.rows.find(r => r.table === 'recurrence_events');
  const business = op.rows.filter(r => !['recurrence_events', 'recurrence_operation_receipts'].includes(r.table));
  event.after.before_data = Object.fromEntries(business.map(r => [r.token, r.before]));
  event.after.after_data = Object.fromEntries(business.map(r => [r.token, r.after]));
  op.manifest.write_plan = op.rows.map(({ table, key, before, after }) => ({ table, key, before, after }));
}
async function extraRow(db, op, table, fields) {
  const row = await planRow(db, table, fields);
  op.rows.splice(op.rows.length - 2, 0, row); syncPlan(op); return row;
}
async function slot(db, op, f, ordinal = 0, nominal = '2026-02-28') {
  const segment = op.rows.find(r => r.table === 'recurrence_segments').after;
  const version = op.rows.find(r => r.table === 'recurrence_versions').after;
  const event = op.rows.find(r => r.table === 'recurrence_events').after;
  const row = await extraRow(db, op, 'recurrence_occurrences', { space_id: f.space, id: randomUUID(),
    series_id: op.series, segment_id: segment.id, ordinal, nominal_on: nominal, applied_version_id: version.id,
    adjusted_on: nominal, revision: 1, intent: 'active', due_mode: 'unknown', due_minor: null, overrides: {},
    closure_event_id: null, last_event_id: event.id, last_operation_id: op.request });
  event.scope = 'occurrence'; event.occurrence_id = row.after.id;
  event.event_type = 'occurrence_rescheduled'; op.manifest.command = 'C05';
  op.rows.find(r => r.table === 'recurrence_operation_receipts').after.command = 'C05';
  syncPlan(op); return row;
}
async function writeAll(db, op) {
  // Immediate event FKs precede allocations; cyclic projection pointers remain
  // deferred. This is fixture ordering, not a public command dispatcher.
  const rank = table => ['recurrence_space_heads','recurrence_series','recurrence_versions','recurrence_segments',
    'recurrence_version_ranges','recurrence_occurrences','recurrence_origins','recurrence_events','recurrence_allocations',
    'recurrence_allocation_releases','recurrence_refund_proofs','recurrence_operation_receipts'].indexOf(table);
  const ordered = [...op.rows].sort((a,b)=>rank(a.table)-rank(b.table));
  for (const row of ordered) {
    if (row.before === null) await write(db, row);
    else {
      const columns = Object.keys(row.after).map(c => `"${c}"`).join(',');
      await db.query(`update public.${row.table} t set (${columns})=(select ${columns}
        from jsonb_populate_record(null::public.${row.table},$1)) where to_jsonb(t) @> $2::jsonb`, [row.after, row.key]);
    }
  }
}
async function nextOperation(db, f, previous) {
  const op = await operation(db, f); op.series = previous.series;
  op.rows = op.rows.filter(r => ['recurrence_events', 'recurrence_operation_receipts'].includes(r.table));
  const event = op.rows[0].after; event.series_id = op.series;
  const series = (await db.query('select to_jsonb(s) row from public.recurrence_series s where space_id=$1 and id=$2', [f.space, op.series])).rows[0].row;
  const head = (await db.query('select to_jsonb(h) row from public.recurrence_space_heads h where space_id=$1', [f.space])).rows[0].row;
  event.series_revision = series.revision + 1; event.entity_revision = event.series_revision;
  op.rows.unshift(await planRow(db, 'recurrence_series', { ...series, revision: series.revision + 1, last_event_id: event.id, last_operation_id: op.request }, series));
  op.rows.unshift(await planRow(db, 'recurrence_space_heads', { ...head, revision: head.revision + 1, last_operation_id: op.request }, head));
  op.manifest.command = 'C02'; event.event_type = 'terms_revised';
  const receipt = op.rows.find(r => r.table === 'recurrence_operation_receipts').after;
  receipt.command = 'C02'; receipt.result = { series_id: op.series, revision: String(event.series_revision) };
  op.manifest.expected_receipt = receipt.result; syncPlan(op); return op;
}
async function bankFact(db, f) {
  await db.query('begin'); await actor(db, f.user);
  const { rows: [{ r }] } = await db.query(`select public.post_personal_movement($1,'expense',$2,null,'10000','2026-01-02','Fato fictício',null) r`, [randomUUID(), f.account]);
  await db.query('commit');
  return (await db.query(`select l.id, a.kind from public.journal_lines l join public.accounts a on a.space_id=l.space_id and a.id=l.account_id where l.entry_id=$1`, [r.entry_id])).rows;
}
async function allocatedOperation(db, f, facts, amounts = [4000]) {
  const op=await operation(db,f), occurrence=await slot(db,op,f);
  op.manifest.command='C10';
  const event=op.rows.find(r=>r.table==='recurrence_events').after;event.event_type='evidence_allocated';
  op.rows.find(r=>r.table==='recurrence_operation_receipts').after.command='C10';
  for(let i=0;i<amounts.length;i++) {
    const origin=randomUUID(), allocation=randomUUID();
    await extraRow(db,op,'recurrence_origins',{space_id:f.space,id:origin,kind:'bank',bank_line_id:facts[i].find(l=>l.kind==='asset').id,
      card_transaction_id:null,current_allocation_id:allocation,revision:1,created_operation_id:op.request,last_operation_id:op.request});
    await extraRow(db,op,'recurrence_allocations',{space_id:f.space,id:allocation,occurrence_id:occurrence.after.id,origin_id:origin,
      event_id:event.id,operation_id:op.request,amount_minor:amounts[i],created_by:f.user,created_at:event.created_at});
  }
  syncPlan(op);return op;
}
async function readIsolation(db, f) {
  const ownCounts={};
  for(const table of tables)ownCounts[table]=(await db.query(`select count(*)::int n from public.${table} where space_id=$1`,[f.space])).rows[0].n;
  const b=await fixture(db);await db.query('begin');await actor(db,b.user);await db.query('reset role');
  const op=await operation(db,b);await manifest(db,op);await writeAll(db,op);await db.query('commit');
  await db.query('begin');await actor(db,b.user);
  for(const table of tables)assert.equal((await db.query(`select count(*)::int n from public.${table} where space_id=$1`,[f.space])).rows[0].n,0,table);
  assert.equal((await db.query('select count(*)::int n from public.recurrence_series where space_id=$1',[b.space])).rows[0].n,1);
  await db.query('rollback');await db.query('begin');await actor(db,f.user);
  for(const table of tables){
    assert.equal((await db.query(`select count(*)::int n from public.${table} where space_id=$1`,[f.space])).rows[0].n,ownCounts[table],table);
    assert.equal((await db.query(`select count(*)::int n from public.${table} where space_id=$1`,[b.space])).rows[0].n,0,table);
  }
  await db.query('rollback');
}
async function reviseOccurrence(db,f,base,occurrence,command,eventType,changes){
  const op=await nextOperation(db,f,base),event=op.rows.find(r=>r.table==='recurrence_events').after;
  event.scope='occurrence';event.occurrence_id=occurrence.id;event.entity_revision=occurrence.revision+1;event.event_type=eventType;
  op.manifest.command=command;op.rows.find(r=>r.table==='recurrence_operation_receipts').after.command=command;
  op.rows.splice(2,0,await planRow(db,'recurrence_occurrences',{...occurrence,...changes,revision:occurrence.revision+1,
    last_event_id:event.id,last_operation_id:op.request},occurrence));syncPlan(op);return op;
}

test('T2 PG06/13: catálogo, ownership, RLS e privilégios mínimos reais', () => run(async db => {
  const { rows } = await db.query(`select n.nspname,c.relname,c.relrowsecurity,c.relforcerowsecurity,
    pg_get_userbyid(c.relowner) owner,r.rolsuper,r.rolbypassrls
    from pg_class c join pg_namespace n on n.oid=c.relnamespace join pg_roles r on r.oid=c.relowner
    where c.relkind='r' and c.relname=any($1) order by c.relname`, [[...tables, 'recurrence_operation_manifests']]);
  assert.equal(rows.length, 13);
  for (const row of rows) {
    assert.equal(row.relrowsecurity, true, row.relname);
    assert.equal(row.relforcerowsecurity, false, row.relname);
    assert.equal(row.owner, 'postgres');
    assert.ok(row.rolsuper || row.rolbypassrls || !row.relforcerowsecurity);
    for (const role of ['anon', 'authenticated', 'service_role']) {
      const name = `${row.nspname}.${row.relname}`;
      for (const privilege of ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) {
        assert.equal((await db.query('select has_table_privilege($1,$2,$3) ok', [role, name, privilege])).rows[0].ok, false, `${role} ${name} ${privilege}`);
      }
      assert.equal((await db.query("select has_table_privilege($1,$2,'SELECT') ok", [role, name])).rows[0].ok,
        role === 'authenticated' && row.nspname === 'public');
    }
  }
  const funcs = await db.query(`select p.oid::regprocedure::text signature,p.proconfig,pg_get_userbyid(p.proowner) owner
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private'
    and (p.proname like '%recurrence%')`);
  assert.ok(funcs.rowCount >= 5);
  for (const fn of funcs.rows) {
    assert.equal(fn.owner, 'postgres'); assert.ok(fn.proconfig.includes('search_path=""'));
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await db.query("select has_function_privilege($1,$2,'EXECUTE') ok", [role, fn.signature])).rows[0].ok, false);
    }
  }
}));

test('T2 PG12: plano exato + evento + recibo executam COMMIT real, sem lançamento', () => run(async db => {
  const f = await fixture(db);
  const counts = (await db.query('select count(*)::text n from public.journal_entries where space_id=$1', [f.space])).rows[0].n;
  await db.query('begin'); await actor(db, f.user); await db.query('reset role');
  const op = await operation(db, f); await manifest(db, op);
  for (const row of op.rows) await write(db, row);
  await db.query('commit');
  assert.equal((await db.query('select count(*)::text n from public.journal_entries where space_id=$1', [f.space])).rows[0].n, counts);
  assert.deepEqual((await db.query('select result from public.recurrence_operation_receipts where space_id=$1 and request_id=$2', [f.space, op.request])).rows[0].result, op.manifest.expected_receipt);
  for (const role of ['authenticated', 'anon']) {
    await db.query('begin'); await actor(db, f.user, role);
    for (const table of tables) {
      await attempt(db, () => db.query(`insert into public.${table} default values`), { code: '42501' });
      await attempt(db, () => db.query(`update public.${table} set space_id=space_id`), { code: '42501' });
      await attempt(db, () => db.query(`delete from public.${table}`), { code: '42501' });
      if (role === 'anon') await attempt(db, () => db.query(`select * from public.${table}`), { code: '42501' });
    }
    await attempt(db, () => db.query('select * from private.recurrence_operation_manifests'), { code: '42501' });
    await db.query('rollback');
  }
  const b = await fixture(db);
  await db.query('begin'); await actor(db, b.user);
  for (const table of tables) assert.equal((await db.query(`select * from public.${table} where space_id=$1`, [f.space])).rowCount, 0);
  await db.query('rollback');
  await db.query('begin'); await actor(db, f.user);
  assert.equal((await db.query('select * from public.recurrence_series where space_id=$1', [f.space])).rowCount, 1);
  await db.query('rollback');
  // A previous transaction's manifest never authorizes a new write.
  await db.query('begin');
  await attempt(db, () => db.query('update public.recurrence_series set revision=revision+1 where space_id=$1', [f.space]),
    { code: '23514', message: 'RECURRENCE_PLAN_REQUIRED' });
  await attempt(db, () => db.query('update private.recurrence_operation_manifests set actor_id=actor_id where space_id=$1', [f.space]),
    { code: '23514', message: 'RECURRENCE_IMMUTABLE' });
}));

for (const failure of ['omitted receipt', 'omitted write', 'wrong receipt', 'wrong event images']) {
  test(`T2 PG12: ${failure} falha no COMMIT e rollback não deixa resíduos`, () => run(async db => {
    const f = await fixture(db);
    await db.query('begin'); await actor(db, f.user); await db.query('reset role');
    const op = await operation(db, f);
    if (failure === 'wrong receipt') {
      op.manifest.expected_receipt = { wrong: true };
    }
    if (failure === 'wrong event images') {
      const event = op.rows.find(r => r.table === 'recurrence_events'); event.after.after_data = {};
    }
    await manifest(db, op);
    for (const row of op.rows) {
      if (failure === 'omitted receipt' && row.table === 'recurrence_operation_receipts') continue;
      if (failure === 'omitted write' && row.table === 'recurrence_space_heads') continue;
      await write(db, row);
    }
    await assert.rejects(db.query('commit'), { code: '23514' });
    await db.query('rollback');
    for (const table of [...tables, 'private.recurrence_operation_manifests']) {
      const path = table.includes('.') ? table : `public.${table}`;
      assert.equal((await db.query(`select * from ${path} where space_id=$1`, [f.space])).rowCount, 0, table);
    }
  }));
}

test('T2 PG12/13: sem plano, escrita extra, imagem alterada e imutabilidade recusados', () => run(async db => {
  const f = await fixture(db);
  await db.query('begin'); await actor(db, f.user); await db.query('reset role');
  const op = await operation(db, f);
  await attempt(db, () => write(db, op.rows[0]), { code: '23514', message: 'RECURRENCE_PLAN_REQUIRED' });
  await manifest(db, op);
  await attempt(db, () => write(db, { ...op.rows[1], after: { ...op.rows[1].after, id: randomUUID() } }),
    { code: '23514', message: 'RECURRENCE_WRITE_NOT_PLANNED' });
  await attempt(db, () => write(db, { ...op.rows[1], after: { ...op.rows[1].after, lifecycle: 'cancelled' } }),
    { code: '23514', message: 'RECURRENCE_WRITE_NOT_PLANNED' });
  for (const row of op.rows) await write(db, row);
  for (const table of ['recurrence_versions', 'recurrence_events', 'recurrence_operation_receipts']) {
    await attempt(db, () => db.query(`update public.${table} set space_id=space_id where space_id=$1`, [f.space]),
      { code: '23514', message: 'RECURRENCE_IMMUTABLE' });
    await attempt(db, () => db.query(`delete from public.${table} where space_id=$1`, [f.space]),
      { code: '23514', message: 'RECURRENCE_IMMUTABLE' });
  }
  await db.query('commit');
  // No pending FK trigger may mask the actual historical TRUNCATE guard.
  await db.query('begin');
  for (const table of tables) await attempt(db, () => db.query(`truncate public.${table} cascade`), { code: '23514' });
}));

test('T2 PG13: troca do JWT no COMMIT não esconde recibo nem projeções', () => run(async db => {
  const f = await fixture(db), b = await fixture(db);
  await db.query('begin'); await actor(db, f.user); await db.query('reset role');
  const op = await operation(db, f); await manifest(db, op);
  for (const row of op.rows) await write(db, row);
  await actor(db, b.user);
  assert.equal((await db.query('select * from public.recurrence_series where space_id=$1', [f.space])).rowCount, 0);
  await db.query('commit');
  assert.equal((await db.query('select * from public.recurrence_series where space_id=$1', [f.space])).rowCount, 1);
}));

test('T2 PG12: manifesto rejeita autor forjado, plano duplicado/aberto e before inexistente', () => run(async db => {
  const f = await fixture(db);
  await db.query('begin'); await actor(db, f.user); await db.query('reset role');
  const op = await operation(db, f);
  await attempt(db, () => manifest(db, op, { actor_id: randomUUID() }), { code: '23514' });
  await attempt(db, () => manifest(db, op, { write_plan: [...op.manifest.write_plan, op.manifest.write_plan[0]] }), { code: '23514' });
  await attempt(db, () => manifest(db, op, { write_plan: [{ ...op.manifest.write_plan[0], extra: true }] }), { code: '23514' });
  const before = JSON.parse(JSON.stringify(op.manifest.write_plan));
  before[0].before = before[0].after; before[0].after = { ...before[0].after, revision: 2 };
  await attempt(db, () => manifest(db, op, { write_plan: before }), { code: '40001' });
}));

test('T2 PG06: FK composta recusa conta de outro espaço mesmo com fixture privilegiada', () => run(async db => {
  const a = await fixture(db), b = await fixture(db);
  await db.query('begin'); await actor(db, a.user); await db.query('reset role');
  const op = await operation(db, a);
  const version = op.rows.find(row => row.table === 'recurrence_versions');
  version.after.expected_account_id = b.account;
  await manifest(db, op);
  await write(db, op.rows[0]); await write(db, op.rows[1]);
  await attempt(db, () => write(db, version), { code: '23503' });
}));

for (const [table, field, value] of [
  ['recurrence_versions', 'forecast_minor', -1],
  ['recurrence_versions', 'forecast_minor', 900000000000001],
  ['recurrence_versions', 'forecast_minor', null],
  ['recurrence_segments', 'anchor_on', 'infinity'],
  ['recurrence_segments', 'nominal_start', '1899-12-31'],
  ['recurrence_segments', 'preferred_day', null],
]) {
  test(`T2 PG12: constraint ${table}.${field} recusa ${value}`, () => run(async db => {
    const f = await fixture(db);
    await db.query('begin'); await actor(db, f.user); await db.query('reset role');
    const op = await operation(db, f), row = op.rows.find(r => r.table === table);
    row.after[field] = value;
    await manifest(db, op);
    for (const preceding of op.rows.slice(0, op.rows.indexOf(row))) await write(db, preceding);
    await attempt(db, () => write(db, row), { code: '23514' });
  }));
}

test('T2 PG12: xid anterior não pode ser reutilizado em manifesto novo', () => run(async db => {
  const f = await fixture(db);
  await db.query('begin');
  const xid = (await db.query('select pg_current_xact_id()::text xid')).rows[0].xid;
  await db.query('commit');
  await db.query('begin'); await actor(db, f.user); await db.query('reset role');
  const op = await operation(db, f);
  await attempt(db, () => db.query(`insert into private.recurrence_operation_manifests
    select * from jsonb_populate_record(null::private.recurrence_operation_manifests,$1)`,
  [{ ...op.manifest, transaction_id: xid }]), { code: '23514', message: 'RECURRENCE_PLAN_INVALID' });
}));

for (const [label, ordinal, nominal] of [
  ['nominal drift', 0, '2026-02-27'], ['wrong ordinal', 1, '2026-02-28'],
  ['outside civil domain', '9000000000000000', '9999-12-31'],
]) test(`T2 PG12: slot ${label} é recusado no COMMIT`, () => run(async db => {
  const f = await fixture(db); await db.query('begin'); await actor(db, f.user); await db.query('reset role');
  const op = await operation(db, f); await slot(db, op, f, ordinal, nominal);
  await manifest(db, op); await writeAll(db, op);
  await assert.rejects(db.query('commit'), { code: '23514', message: 'RECURRENCE_CALENDAR_INVALID' });
}));

for (const [field, value] of [['paused_ordinals', '{[0,1000000)}'], ['end_ordinal', 3]]) {
  test(`T2 PG12: domínio original recusa ${field} incompatível`, () => run(async db => {
    const f = await fixture(db); await db.query('begin'); await actor(db, f.user); await db.query('reset role');
    const op = await operation(db, f); const segment = op.rows.find(r => r.table === 'recurrence_segments');
    segment.after[field] = value; syncPlan(op); await manifest(db, op); await writeAll(db, op);
    await assert.rejects(db.query('commit'), { code: '23514' });
  }));
}

test('T2 PG12: segmento com cauda livre vazia mantém histórico e não exige faixa fantasma', () => run(async db => {
  const f = await fixture(db); await db.query('begin'); await actor(db, f.user); await db.query('reset role');
  const op = await operation(db, f), segment = op.rows.find(r => r.table === 'recurrence_segments').after;
  segment.nominal_end = segment.nominal_start; segment.end_ordinal = 0;
  op.rows = op.rows.filter(r => r.table !== 'recurrence_version_ranges'); syncPlan(op);
  await manifest(db, op); await writeAll(db, op); await db.query('commit');
}));

for (const overrides of [{ forecast_minor: -1 }, { name: 42 }, { medium: 'card', expected_account_id: null, expected_card_id: 'other' }]) {
  test(`T2 PG12: override tipado inválido ${JSON.stringify(overrides)} é recusado`, () => run(async db => {
    const f = await fixture(db); await db.query('begin'); await actor(db, f.user); await db.query('reset role');
    const op = await operation(db, f), occurrence = await slot(db, op, f);
    occurrence.after.overrides = overrides; syncPlan(op); await manifest(db, op); await writeAll(db, op);
    await assert.rejects(db.query('commit'), { code: '23514', message: 'RECURRENCE_TERMS_INVALID' });
  }));
}

test('T2 PG06/12: referência de override a conta de B não atravessa o espaço', () => run(async db => {
  const f = await fixture(db), b = await fixture(db); await db.query('begin'); await actor(db, f.user); await db.query('reset role');
  const op = await operation(db, f), occurrence = await slot(db, op, f);
  occurrence.after.overrides = { expected_account_id: b.account }; syncPlan(op); await manifest(db, op); await writeAll(db, op);
  await assert.rejects(db.query('commit'), { code: '23514', message: 'RECURRENCE_TERMS_INVALID' });
}));

test('T2 PG12: todas origens novas são validadas, inclusive a primeira sem alocação', () => run(async db => {
  const f = await fixture(db), facts = await bankFact(db, f); await db.query('begin'); await actor(db, f.user); await db.query('reset role');
  const op = await operation(db, f);
  for (const [id, kind] of [['10000000-0000-4000-8000-000000000001','expense'],['f0000000-0000-4000-8000-000000000001','asset']]) {
    await extraRow(db, op, 'recurrence_origins', { space_id:f.space, id, kind:'bank', bank_line_id:facts.find(l=>l.kind===kind).id,
      card_transaction_id:null, current_allocation_id:null, revision:1, created_operation_id:op.request, last_operation_id:op.request });
  }
  await manifest(db, op); await writeAll(db, op);
  await assert.rejects(db.query('commit'), { code:'23514', message:'RECURRENCE_ORIGIN_INVALID' });
}));

test('T2 PG12: alterar projeção de outra série exige seu próprio evento, não manifesto genérico', () => run(async db => {
  const f = await fixture(db); await db.query('begin'); await actor(db, f.user); await db.query('reset role');
  const first = await operation(db, f); await manifest(db, first); await writeAll(db, first); await db.query('commit');
  await db.query('begin'); await actor(db, f.user); await db.query('reset role');
  const second = await operation(db, f), head = second.rows[0];
  head.before = first.rows[0].after; head.after.revision = 2; syncPlan(second);
  await manifest(db, second); await writeAll(db, second); await db.query('commit');
  await db.query('begin'); await actor(db, f.user); await db.query('reset role');
  const op = await nextOperation(db, f, first), other = second.rows.find(r=>r.table==='recurrence_series').after;
  op.rows.splice(2,0,await planRow(db,'recurrence_series',{...other,revision:2,last_operation_id:op.request},other));syncPlan(op);
  await manifest(db, op); await writeAll(db, op);
  await assert.rejects(db.query('commit'), {code:'23514',message:'RECURRENCE_EVENT_MISMATCH'});
}));

test('T2 PG12: guarda antecipada não autoriza escrita extra nem ocultação por RLS', () => run(async db => {
  const f = await fixture(db), b = await fixture(db); await db.query('begin'); await actor(db, f.user); await db.query('reset role');
  const op = await operation(db,f);await manifest(db,op);await writeAll(db,op);
  await db.query('set constraints all immediate');
  await attempt(db,()=>write(db,{...op.rows[1],after:{...op.rows[1].after,id:randomUUID()}}),{code:'23514',message:'RECURRENCE_WRITE_NOT_PLANNED'});
  await db.query('savepoint altered_grant');
  await db.query('grant insert on public.recurrence_series to authenticated');await actor(db,b.user);
  await attempt(db,()=>db.query('insert into public.recurrence_series default values'),{code:'23514',message:'RECURRENCE_PLAN_REQUIRED'});
  await db.query('rollback to savepoint altered_grant');await db.query('commit');
}));

test('T2 PG12: duas conexões com imagem obsoleta renovam a leitura depois do mutex', () => run(async db => {
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const base=await operation(db,f);await manifest(db,base);await writeAll(db,base);await db.query('commit');
  const other=await connect();
  try {
    await other.query("set statement_timeout = '8s'");
    const pid=(await other.query('select pg_backend_pid() pid')).rows[0].pid;
    await db.query('begin');await actor(db,f.user);await db.query('reset role');
    await other.query('begin');await actor(other,f.user);await other.query('reset role');
    const a=await nextOperation(db,f,base), b=await nextOperation(other,f,base);
    await manifest(db,a);
    const waiting=manifest(other,b);waiting.catch(()=>{});
    let observedWait=false;
    for(let i=0;i<20&&!observedWait;i++)observedWait=(await db.query("select exists(select 1 from pg_stat_activity where pid=$1 and wait_event_type='Lock' and wait_event='advisory') waiting",[pid])).rows[0].waiting;
    assert.equal(observedWait,true,'Second connection must actually wait on the held S4 mutex');
    await writeAll(db,a);await db.query('commit');
    await assert.rejects(waiting,{code:'40001',message:'RECURRENCE_REVISION_CONFLICT'});
    await other.query('rollback');
    assert.equal((await db.query('select count(*)::int n from public.recurrence_operation_receipts where space_id=$1',[f.space])).rows[0].n,2);
  } finally {await db.query('rollback');await other.query('rollback');await other.end();}
}));

test('T2 PG12: SQL nominal usa oráculos civis explícitos e concorda com T1 sem expansão histórica', () => run(async db => {
  for(const [frequency,anchor,start,until,n,expected] of [
    ['monthly','2026-01-31','2026-02-10',null,0,'2026-02-28'],
    ['monthly','2026-01-31','2026-02-10',null,1,'2026-03-31'],
    ['yearly','2024-02-29','2025-01-01',null,3,'2028-02-29'],
    ['weekly','2026-01-05','2025-12-20',null,0,'2025-12-22'],
    ['monthly','2026-01-31','2026-02-10','2026-03-15',1,null],
    ['monthly','9999-12-31','9999-12-31',null,1,null],
    ['weekly','1900-01-01','1900-01-01',null,0,'1900-01-01'],
    ['monthly','1900-01-01','1900-01-01',null,'9223372036854775807',null],
  ]) {
    const result=(await db.query('select private.recurrence_slot_date($1,$2,$3,$4,$5)::text d',[frequency,anchor,start,until,n])).rows[0].d;
    assert.equal(result,expected);
    assert.equal(recurrenceNominalOn({frequency,anchorOn:anchor,startsOn:start,endsBefore:until},BigInt(n)),expected);
  }
}));

test('T2 PG06/12: duas origens parciais atendem um slot sem alterar diário ou saldos', () => run(async db => {
  const f=await fixture(db), facts=[await bankFact(db,f),await bankFact(db,f)];
  const before=(await db.query('select count(*)::text n,sum(amount_minor)::text amount from public.journal_lines where space_id=$1',[f.space])).rows[0];
  await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await allocatedOperation(db,f,facts,[4000,6000]);await manifest(db,op);await writeAll(db,op);await db.query('commit');
  const after=(await db.query('select count(*)::text n,sum(amount_minor)::text amount from public.journal_lines where space_id=$1',[f.space])).rows[0];
  assert.deepEqual(after,before);
  assert.equal((await db.query('select sum(amount_minor)::text total from public.recurrence_allocations where space_id=$1',[f.space])).rows[0].total,'10000');
  assert.equal((await db.query('select count(distinct occurrence_id)::int n from public.recurrence_allocations where space_id=$1',[f.space])).rows[0].n,1);
  await readIsolation(db,f);
}));

for(const attack of ['alias','orphan','over-capacity'])test(`T2 PG12: alocação ${attack} é recusada atomicamente`,()=>run(async db=>{
  const f=await fixture(db), facts=[await bankFact(db,f)];await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await allocatedOperation(db,f,attack==='alias'?[facts[0],facts[0]]:facts,attack==='alias'?[4000,6000]:[attack==='over-capacity'?10001:4000]);
  if(attack==='orphan'){op.rows.find(r=>r.table==='recurrence_origins').after.current_allocation_id=null;syncPlan(op);}
  await manifest(db,op);
  if(attack==='alias')await assert.rejects(writeAll(db,op),{code:'23505'});
  else {await writeAll(db,op);await assert.rejects(db.query('commit'),{code:'23514',message:attack==='orphan'?'RECURRENCE_OCCUPANCY_INVALID':'RECURRENCE_CAPACITY_INVALID'});}
  await db.query('rollback');
  assert.equal((await db.query('select count(*)::int n from public.recurrence_allocations where space_id=$1',[f.space])).rows[0].n,0);
}));

test('T2 PG06/12: liberação explícita limpa ponteiro sem apagar atribuição nem fato',()=>run(async db=>{
  const f=await fixture(db),facts=[await bankFact(db,f)];await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const base=await allocatedOperation(db,f,facts);await manifest(db,base);await writeAll(db,base);await db.query('commit');
  const allocation=base.rows.find(r=>r.table==='recurrence_allocations').after;
  const oldOrigin=base.rows.find(r=>r.table==='recurrence_origins').after;
  const oldOccurrence=base.rows.find(r=>r.table==='recurrence_occurrences').after;
  await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await nextOperation(db,f,base),event=op.rows.find(r=>r.table==='recurrence_events').after;
  event.scope='occurrence';event.occurrence_id=oldOccurrence.id;event.entity_revision=2;event.event_type='evidence_released';
  op.manifest.command='C11';op.rows.find(r=>r.table==='recurrence_operation_receipts').after.command='C11';
  op.rows.splice(2,0,await planRow(db,'recurrence_occurrences',{...oldOccurrence,revision:2,last_event_id:event.id,last_operation_id:op.request},oldOccurrence));
  op.rows.splice(3,0,await planRow(db,'recurrence_origins',{...oldOrigin,revision:2,current_allocation_id:null,last_operation_id:op.request},oldOrigin));
  await extraRow(db,op,'recurrence_allocation_releases',{space_id:f.space,allocation_id:allocation.id,occurrence_id:oldOccurrence.id,
    event_id:event.id,operation_id:op.request,reason:'Liberação fictícia',created_by:f.user,created_at:event.created_at});
  syncPlan(op);await manifest(db,op);await writeAll(db,op);await db.query('commit');
  assert.equal((await db.query('select current_allocation_id from public.recurrence_origins where space_id=$1 and id=$2',[f.space,oldOrigin.id])).rows[0].current_allocation_id,null);
  assert.equal((await db.query('select count(*)::int n from public.recurrence_allocations where space_id=$1',[f.space])).rows[0].n,1);
  assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n,1);
  await readIsolation(db,f);
}));

test('T2 PG13: grant acidental de negócio não permite escrever sem manifesto privado',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await operation(db,f);await db.query('grant insert on public.recurrence_space_heads to authenticated');
  await actor(db,f.user);
  await attempt(db,()=>write(db,op.rows[0]),{code:'23514',message:'RECURRENCE_PLAN_REQUIRED'});
  await attempt(db,()=>db.query('select private.recurrence_image($1,$2)',[op.rows[0].table,op.rows[0].key]),{code:'42501'});
  await attempt(db,()=>manifest(db,op),{code:'42501'});
}));

test('T2 PG12: sobreposição de segmentos e corte com protegida em outra cauda recusam',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await operation(db,f),segment=op.rows.find(r=>r.table==='recurrence_segments').after,version=op.rows.find(r=>r.table==='recurrence_versions').after;
  await extraRow(db,op,'recurrence_segments',{...segment,id:randomUUID(),anchor_on:'2026-03-05',preferred_day:5,nominal_start:'2026-03-01'});
  const second=op.rows.filter(r=>r.table==='recurrence_segments')[1].after;
  await extraRow(db,op,'recurrence_version_ranges',{space_id:f.space,series_id:op.series,segment_id:second.id,version_id:version.id,from_ordinal:0,until_ordinal:null,last_operation_id:op.request});
  await manifest(db,op);await writeAll(db,op);
  await assert.rejects(db.query('commit'),{code:'23514',message:'RECURRENCE_CALENDAR_INVALID'});
}));

test('T2 PG12: versão protegida não muda quando faixas livres são revisadas',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const base=await operation(db,f);const protectedRow=await slot(db,base,f);await manifest(db,base);await writeAll(db,base);await db.query('commit');
  await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await nextOperation(db,f,base),old=base.rows.find(r=>r.table==='recurrence_versions').after;
  await extraRow(db,op,'recurrence_versions',{...old,id:randomUUID(),series_revision:2,nature:'subscription',operation_id:op.request,created_at:op.manifest.created_at});
  const version=op.rows.find(r=>r.table==='recurrence_versions').after;
  const range=base.rows.find(r=>r.table==='recurrence_version_ranges').after;
  op.rows.splice(2,0,await planRow(db,'recurrence_version_ranges',{...range,version_id:version.id,last_operation_id:op.request},range));
  syncPlan(op);await manifest(db,op);await writeAll(db,op);await db.query('commit');
  const materialized=(await db.query('select applied_version_id from public.recurrence_occurrences where space_id=$1 and id=$2',[f.space,protectedRow.after.id])).rows[0];
  assert.equal(materialized.applied_version_id,old.id);
  assert.equal((await db.query('select nature from public.recurrence_versions where space_id=$1 and id=$2',[f.space,old.id])).rows[0].nature,'recurring_bill');
}));

test('T2 PG12: direction divergente de versão inicial é recusada no COMMIT',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await operation(db,f),v=op.rows.find(r=>r.table==='recurrence_versions').after;
  await extraRow(db,op,'recurrence_versions',{...v,id:randomUUID(),series_revision:2,direction:'income'});
  await manifest(db,op);await writeAll(db,op);await assert.rejects(db.query('commit'),{code:'23514',message:'RECURRENCE_DIRECTION_IMMUTABLE'});
}));

test('T2 PG12: ocorrência dispensada exige evento próprio, não reagendamento genérico',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await operation(db,f),o=await slot(db,op,f);o.after.intent='waived';syncPlan(op);
  await manifest(db,op);await writeAll(db,op);
  await assert.rejects(db.query('commit'),{code:'23514',message:'RECURRENCE_EVENT_MISMATCH'});
}));

test('T2 PG12: instante histórico forjado não substitui instante capturado do manifesto',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await operation(db,f);op.rows.find(r=>r.table==='recurrence_versions').after.created_at='2000-01-01T00:00:00+00:00';syncPlan(op);
  await manifest(db,op);
  await assert.rejects(writeAll(db,op),{code:'23514',message:'RECURRENCE_PLAN_INVALID'});
}));

for(const mode of ['valid','different-root','missing-proof','released-proof'])test(`T2 PG12: prova S2 ${mode} confere compra, refund e ocorrência`,()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);
  const call=async(card,revision,action,data)=>(await db.query('select public.mutate_personal_card($1,$2,$3,$4,$5) r',[randomUUID(),card,String(revision),action,data])).rows[0].r;
  const card=await call(null,0,'create',{name:'Cartão fictício T2',closing_day:10,due_day:17});
  const purchase=await call(card.card_id,1,'purchase',{amount_minor:'10000',effective_on:'2026-01-02',description:'Compra fictícia'});
  const other=await call(card.card_id,2,'purchase',{amount_minor:'10000',effective_on:'2026-01-02',description:'Outra compra fictícia'});
  const refund=await call(card.card_id,3,'refund',{amount_minor:'10000',effective_on:'2026-01-02',description:'Estorno fictício',purchase_root_id:mode==='different-root'?other.transaction_id:purchase.transaction_id});
  await db.query('commit');await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await operation(db,f),occurrence=await slot(db,op,f),event=op.rows.find(r=>r.table==='recurrence_events').after;
  const terms=op.rows.find(r=>r.table==='recurrence_versions').after;
  terms.medium='card';terms.expected_account_id=null;terms.expected_card_id=card.card_id;
  op.manifest.command='C13';event.event_type='refund_closed';occurrence.after.closure_event_id=event.id;
  op.rows.find(r=>r.table==='recurrence_operation_receipts').after.command='C13';
  const origin=randomUUID(),allocation=randomUUID();
  await extraRow(db,op,'recurrence_origins',{space_id:f.space,id:origin,kind:'card_purchase',bank_line_id:null,card_transaction_id:purchase.transaction_id,
    current_allocation_id:allocation,revision:1,created_operation_id:op.request,last_operation_id:op.request});
  await extraRow(db,op,'recurrence_allocations',{space_id:f.space,id:allocation,occurrence_id:occurrence.after.id,origin_id:origin,event_id:event.id,
    operation_id:op.request,amount_minor:10000,created_by:f.user,created_at:event.created_at});
  if(mode!=='missing-proof')await extraRow(db,op,'recurrence_refund_proofs',{space_id:f.space,occurrence_id:occurrence.after.id,closure_event_id:event.id,
    allocation_id:allocation,refund_transaction_id:refund.transaction_id,operation_id:op.request});
  if(mode==='released-proof'){
    op.rows.find(r=>r.table==='recurrence_origins').after.current_allocation_id=null;
    await extraRow(db,op,'recurrence_allocation_releases',{space_id:f.space,allocation_id:allocation,occurrence_id:occurrence.after.id,
      event_id:event.id,operation_id:op.request,reason:'Liberação fictícia',created_by:f.user,created_at:event.created_at});
  }
  syncPlan(op);await manifest(db,op);await writeAll(db,op);
  if(mode==='valid'){await db.query('commit');await readIsolation(db,f);}
  else await assert.rejects(db.query('commit'),{code:'23514',message:'RECURRENCE_REFUND_INVALID'});
}));

test('T2 PG12: D positivo, dispensa e reabertura unknown preservam K e trilha',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  let op=await operation(db,f);const initial=await slot(db,op,f);await manifest(db,op);await writeAll(db,op);await db.query('commit');
  let occurrence=initial.after;
  for(const [command,eventType,changes] of [
    ['C06','due_confirmed',{due_mode:'confirmed',due_minor:10000}],
    ['C07','waived',{intent:'waived',due_mode:'unknown',due_minor:null}],
    ['C09','reopened_unknown',{intent:'active',due_mode:'unknown',due_minor:null}],
  ]){
    await db.query('begin');await actor(db,f.user);await db.query('reset role');
    op=await reviseOccurrence(db,f,op,occurrence,command,eventType,changes);
    await manifest(db,op);await writeAll(db,op);await db.query('commit');
    occurrence=op.rows.find(r=>r.table==='recurrence_occurrences').after;
  }
  assert.equal(occurrence.id,initial.after.id);assert.equal(occurrence.ordinal,0);
  assert.equal(occurrence.due_minor,null);assert.equal(occurrence.intent,'active');
  assert.equal((await db.query('select count(*)::int n from public.recurrence_events where space_id=$1',[f.space])).rows[0].n,4);
  assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n,0);
}));

for(const [mode,amount] of [['unknown',null],['estimated',0]])test(`T2 PG12: V ${mode}/${amount} e referência arquivada não criam fato ou quitação`,()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  await db.query('update public.accounts set archived_at=statement_timestamp() where space_id=$1 and id=$2',[f.space,f.account]);
  const op=await operation(db,f),v=op.rows.find(r=>r.table==='recurrence_versions').after;
  v.value_mode=mode;v.forecast_minor=amount;syncPlan(op);await manifest(db,op);await writeAll(db,op);await db.query('commit');
  assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n,0);
  assert.equal((await db.query('select count(*)::int n from public.recurrence_allocations where space_id=$1',[f.space])).rows[0].n,0);
}));

test('T2 PG06: origem financeira de B não é referenciável em A por fixture privilegiada',()=>run(async db=>{
  const a=await fixture(db),b=await fixture(db),facts=await bankFact(db,b);
  await db.query('begin');await actor(db,a.user);await db.query('reset role');
  const op=await operation(db,a);
  await extraRow(db,op,'recurrence_origins',{space_id:a.space,id:randomUUID(),kind:'bank',bank_line_id:facts.find(r=>r.kind==='asset').id,
    card_transaction_id:null,current_allocation_id:null,revision:1,created_operation_id:op.request,last_operation_id:op.request});
  await manifest(db,op);await assert.rejects(writeAll(db,op),{code:'23503'});
}));

test('T2 PG12: revisão de versão pertence ao evento que a criou, sem revisão futura forjada',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const base=await operation(db,f);await manifest(db,base);await writeAll(db,base);await db.query('commit');
  await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await nextOperation(db,f,base),old=base.rows.find(r=>r.table==='recurrence_versions').after;
  await extraRow(db,op,'recurrence_versions',{...old,id:randomUUID(),series_revision:200,
    operation_id:op.request,created_at:op.manifest.created_at});
  await manifest(db,op);await writeAll(db,op);
  await assert.rejects(db.query('commit'),{code:'23514',message:'RECURRENCE_EVENT_MISMATCH'});
}));

test('T2 PG13: política privada false preserva sigilo mesmo após grant experimental de SELECT',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await operation(db,f);await manifest(db,op);await writeAll(db,op);await db.query('commit');
  await db.query('begin');await db.query('grant usage on schema private to authenticated');
  await db.query('grant select on private.recurrence_operation_manifests to authenticated');
  await actor(db,f.user);
  assert.equal((await db.query('select * from private.recurrence_operation_manifests where space_id=$1',[f.space])).rowCount,0);
  await db.query('rollback');
  assert.equal((await db.query("select has_table_privilege('authenticated','private.recurrence_operation_manifests','SELECT') ok")).rows[0].ok,false);
}));

test('T2 PG12: previsão monetária canônica textual em override preserva centavos',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await operation(db,f),o=await slot(db,op,f);
  o.after.overrides={value_mode:'estimated',forecast_minor:'12345'};syncPlan(op);await manifest(db,op);await writeAll(db,op);
  await db.query('commit');
  assert.deepEqual((await db.query('select overrides from public.recurrence_occurrences where space_id=$1',[f.space])).rows[0].overrides,o.after.overrides);
}));

test('T2 PG12: JSON monetário de override não aceita Number como substituto do texto canônico',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await operation(db,f),o=await slot(db,op,f);
  o.after.overrides={value_mode:'estimated',forecast_minor:12345};syncPlan(op);await manifest(db,op);await writeAll(db,op);
  await assert.rejects(db.query('commit'),{code:'23514',message:'RECURRENCE_TERMS_INVALID'});
}));

// Final adversarial audit: fixtures deliberately bypass future command builders.
async function versionRevision(db,f,base,split) {
  const op=await nextOperation(db,f,base),old=base.rows.find(r=>r.table==='recurrence_versions').after;
  const version=await extraRow(db,op,'recurrence_versions',{...old,id:randomUUID(),series_revision:2,nature:'subscription',
    operation_id:op.request,created_at:op.manifest.created_at});
  const range=base.rows.find(r=>r.table==='recurrence_version_ranges').after;
  op.rows.splice(2,0,await planRow(db,'recurrence_version_ranges',{...range,version_id:split?old.id:version.after.id,
    until_ordinal:split?1:null,last_operation_id:op.request},range));
  if(split)await extraRow(db,op,'recurrence_version_ranges',{...range,from_ordinal:1,version_id:version.after.id,last_operation_id:op.request});
  syncPlan(op);return op;
}

test('T2 PG12: F05 divide faixa por UPDATE da mesma PK sem reescrever slot protegido',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const base=await operation(db,f),o=await slot(db,base,f);await manifest(db,base);await writeAll(db,base);await db.query('commit');
  await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await versionRevision(db,f,base,true);await manifest(db,op);await writeAll(db,op);
  const reader=await connect();
  try {
    assert.equal((await reader.query('select count(*)::int n from public.recurrence_version_ranges where space_id=$1',[f.space])).rows[0].n,1);
    await db.query('commit');
    assert.deepEqual((await reader.query('select from_ordinal::text lo,until_ordinal::text hi from public.recurrence_version_ranges where space_id=$1 order by from_ordinal',[f.space])).rows,[{lo:'0',hi:'1'},{lo:'1',hi:null}]);
    assert.deepEqual((await reader.query('select to_jsonb(o) row from public.recurrence_occurrences o where space_id=$1',[f.space])).rows[0].row,o.after);
    const saved=(await reader.query('select before_data,after_data from public.recurrence_events where space_id=$1 and operation_id=$2',[f.space,op.request])).rows[0];
    const range=op.rows.find(r=>r.table==='recurrence_version_ranges'&&r.before);
    assert.deepEqual(saved.before_data[range.token],range.before);assert.deepEqual(saved.after_data[range.token],range.after);
  } finally {await reader.end();}
}));

test('T2 PG12: primeira materialização não pode escolher versão antiga fora da faixa vigente',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const base=await operation(db,f),o=await slot(db,base,f);await manifest(db,base);await writeAll(db,base);await db.query('commit');
  await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const revision=await versionRevision(db,f,base,true);await manifest(db,revision);await writeAll(db,revision);await db.query('commit');
  await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await nextOperation(db,f,base),event=op.rows.find(r=>r.table==='recurrence_events').after;
  const row=await extraRow(db,op,'recurrence_occurrences',{...o.after,id:randomUUID(),ordinal:1,nominal_on:'2026-03-31',adjusted_on:'2026-03-31',last_event_id:event.id,last_operation_id:op.request});
  event.scope='occurrence';event.occurrence_id=row.after.id;event.entity_revision=1;event.event_type='occurrence_rescheduled';
  op.manifest.command='C05';op.rows.find(r=>r.table==='recurrence_operation_receipts').after.command='C05';syncPlan(op);
  await manifest(db,op);await writeAll(db,op);
  await assert.rejects(db.query('commit'),{code:'23514',message:'RECURRENCE_APPLIED_VERSION_INVALID'});
  assert.equal((await db.query('select count(*)::int n from public.recurrence_occurrences where space_id=$1',[f.space])).rows[0].n,1);
  assert.equal((await db.query('select count(*)::int n from private.recurrence_operation_manifests where space_id=$1 and request_id=$2',[f.space,op.request])).rows[0].n,0);
}));

for(const mode of ['new-allocation','override-existing'])test(`T2 PG12: meio card não aceita evidência bancária ${mode}`,()=>run(async db=>{
  const f=await fixture(db),facts=[await bankFact(db,f)];await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const base=await allocatedOperation(db,f,facts);
  let op=base;
  if(mode==='new-allocation'){
    const terms=base.rows.find(r=>r.table==='recurrence_versions').after;terms.medium='card';terms.expected_account_id=null;syncPlan(base);
  }else{
    await manifest(db,base);await writeAll(db,base);await db.query('commit');
    await db.query('begin');await actor(db,f.user);await db.query('reset role');
    op=await reviseOccurrence(db,f,base,base.rows.find(r=>r.table==='recurrence_occurrences').after,'C14','occurrence_terms_revised',
      {overrides:{medium:'card',expected_account_id:null}});
  }
  await manifest(db,op);await writeAll(db,op);
  await assert.rejects(db.query('commit'),{code:'23514',message:'RECURRENCE_MEDIUM_INVALID'});
  assert.equal((await db.query('select count(*)::int n from public.recurrence_operation_receipts where space_id=$1 and request_id=$2',[f.space,op.request])).rows[0].n,0);
}));

test('T2 PG12: F05 recusa buraco por DELETE e não substitui UPDATE por DELETE/INSERT',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const base=await operation(db,f);await manifest(db,base);await writeAll(db,base);await db.query('commit');
  await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const update=await versionRevision(db,f,base,true);await manifest(db,update);
  const range=update.rows.find(r=>r.table==='recurrence_version_ranges'&&r.before);
  await attempt(db,()=>db.query('delete from public.recurrence_version_ranges where space_id=$1 and segment_id=$2 and from_ordinal=0',[f.space,range.after.segment_id]),
    {code:'23514',message:'RECURRENCE_WRITE_NOT_PLANNED'});
  await db.query('rollback');
  await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await nextOperation(db,f,base),original=base.rows.find(r=>r.table==='recurrence_version_ranges');
  op.rows.splice(2,0,{...original,before:original.after,after:null});syncPlan(op);await manifest(db,op);
  await db.query('delete from public.recurrence_version_ranges where space_id=$1 and segment_id=$2',[f.space,original.after.segment_id]);
  await writeAll(db,{...op,rows:op.rows.filter(r=>r.after!==null)});
  await assert.rejects(db.query('commit'),{code:'23514',message:'RECURRENCE_RANGES_INVALID'});
  assert.deepEqual((await db.query('select to_jsonb(r) row from public.recurrence_version_ranges r where space_id=$1',[f.space])).rows[0].row,original.after);
  assert.equal((await db.query('select count(*)::int n from public.recurrence_operation_receipts where space_id=$1',[f.space])).rows[0].n,1);
}));

test('T2 PG12: duas conexões disputando a mesma origem não duplicam ocupação',()=>run(async db=>{
  const f=await fixture(db),facts=[await bankFact(db,f)],other=await connect();
  try {
    await other.query("set statement_timeout='8s'");
    const pid=(await other.query('select pg_backend_pid() pid')).rows[0].pid;
    await db.query('begin');await actor(db,f.user);await db.query('reset role');
    await other.query('begin');await actor(other,f.user);await other.query('reset role');
    const a=await allocatedOperation(db,f,facts),b=await allocatedOperation(other,f,facts);
    await manifest(db,a);const waiting=manifest(other,b);waiting.catch(()=>{});
    let observed=false;
    for(let i=0;i<20&&!observed;i++)observed=(await db.query("select exists(select 1 from pg_stat_activity where pid=$1 and wait_event_type='Lock' and wait_event='advisory') waiting",[pid])).rows[0].waiting;
    assert.equal(observed,true);await writeAll(db,a);await db.query('commit');
    await assert.rejects(waiting,{code:'40001',message:'RECURRENCE_REVISION_CONFLICT'});await other.query('rollback');
    assert.equal((await db.query('select count(*)::int n from public.recurrence_origins where space_id=$1',[f.space])).rows[0].n,1);
    assert.equal((await db.query('select count(*)::int n from public.recurrence_allocations where space_id=$1',[f.space])).rows[0].n,1);
  } finally {await db.query('rollback');await other.query('rollback');await other.end();}
}));

test('T2 PG06/13: BYPASSRLS técnico não concede ACL e manifesto exige identidade presente',()=>run(async db=>{
  const f=await fixture(db);await db.query('begin');await actor(db,f.user);await db.query('reset role');
  const op=await operation(db,f);await manifest(db,op);await writeAll(db,op);await db.query('commit');
  const b=await fixture(db);await db.query('begin');await actor(db,b.user);await db.query('reset role');
  // Technical owner sees the complete set despite a different JWT; clients do not.
  assert.equal((await db.query('select count(*)::int n from private.recurrence_operation_manifests where space_id=$1',[f.space])).rows[0].n,1);
  const next=await nextOperation(db,f,op);
  await attempt(db,()=>manifest(db,next),{code:'23514',message:'RECURRENCE_PLAN_INVALID'});
  await actor(db,null);await db.query('reset role');
  await attempt(db,()=>manifest(db,next),{code:'23514',message:'RECURRENCE_PLAN_INVALID'});
  await actor(db,f.user,'service_role');
  await attempt(db,()=>db.query('select * from private.recurrence_operation_manifests'),{code:'42501'});
  await attempt(db,()=>db.query('select * from public.recurrence_series'),{code:'42501'});
  await db.query('rollback');
  assert.equal((await db.query(`select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace,
    lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    where n.nspname='private' and p.proname like '%recurrence%' and a.grantee=0 and a.privilege_type='EXECUTE'`)).rows[0].n,0);
}));

test('T2 PG12: validador monetário privado preserva teto textual e recusa formatos não canônicos',()=>run(async db=>{
  const f=await fixture(db);
  for(const value of ['01','1.0','1e2','-1','900000000000001','900000000000000']){
    await db.query('begin');await actor(db,f.user);await db.query('reset role');
    const op=await operation(db,f),o=await slot(db,op,f);
    o.after.overrides={value_mode:'estimated',forecast_minor:value};syncPlan(op);await manifest(db,op);await writeAll(db,op);
    if(value==='900000000000000'){
      await db.query('commit');
      assert.equal((await db.query("select overrides->>'forecast_minor' value from public.recurrence_occurrences where space_id=$1",[f.space])).rows[0].value,value);
    }else{
      await assert.rejects(db.query('commit'),{code:'23514',message:'RECURRENCE_TERMS_INVALID'});
      assert.equal((await db.query('select count(*)::int n from public.recurrence_occurrences where space_id=$1',[f.space])).rows[0].n,0);
    }
  }
}));
