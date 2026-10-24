import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { connect } from '../../scripts/local-db.mjs';

const lf = text => text.replaceAll('\r\n', '\n');
const original = lf(readFileSync(new URL('../migrations/20261016012000_s2_card_integrity.sql', import.meta.url), 'utf8'))
  .split('do $$ declare')[0].replace('create function', 'create or replace function');
const migration = lf(readFileSync(new URL('../migrations/20261016016000_s2_validation_cache.sql', import.meta.url), 'utf8'));
const before = ' select * into strict c from public.credit_cards where id=card;';
const after = ' return null;\nend';
const bodyOf = sql => sql.split('as $$')[1].split('$$;')[0];
const definition = `select pg_get_functiondef('private.require_card_integrity()'::regprocedure) as definition`;
const attributes = `select proowner, proacl, prosecdef, proconfig, prorettype, proargtypes::text, prolang
 from pg_catalog.pg_proc where oid='private.require_card_integrity()'::regprocedure`;

// Rehearse the real migrations in a transaction on the guarded disposable target.
// ROLLBACK restores the installed cache, policies, triggers, body and privileges.
async function rehearse(source, fn) {
  const db = await connect();
  try {
    await db.query('begin');
    const triggers = await db.query(`select c.relname from pg_catalog.pg_trigger t
      join pg_catalog.pg_class c on c.oid=t.tgrelid
      join pg_catalog.pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and t.tgname='card_integrity_dirty'`);
    for (const { relname } of triggers.rows) {
      await db.query(`drop trigger card_integrity_dirty on public."${relname.replaceAll('"', '""')}"`);
    }
    await db.query(`drop function private.dirty_card_integrity();
      drop function private.ensure_card_validation_cache();
      drop table private.card_validation_cache`);
    await db.query(source);
    await fn(db);
  } finally {
    await db.query('rollback');
    await db.end();
  }
}

for (const sourceEol of ['LF', 'CRLF']) {
  for (const migrationEol of ['LF', 'CRLF']) {
    test(`migration 160: body ${sourceEol}, migration ${migrationEol}, preserves full guard`, async () => {
      const source = sourceEol === 'CRLF' ? original.replaceAll('\n', '\r\n') : original;
      await rehearse(source, async db => {
        const initial = (await db.query(definition)).rows[0].definition;
        assert.ok(initial.includes(before));
        // Demonstrates precisely why the old LF-only marker failed on Windows.
        assert.equal(initial.includes(after), sourceEol === 'LF');
        if (sourceEol === 'CRLF') assert.ok(initial.includes(after.replaceAll('\n', '\r\n')));
        const metadata = (await db.query(attributes)).rows;
        await db.query(migrationEol === 'CRLF' ? migration.replaceAll('\n', '\r\n') : migration);
        assert.deepEqual((await db.query(attributes)).rows, metadata);
        const result = lf((await db.query(`select prosrc from pg_catalog.pg_proc
          where oid='private.require_card_integrity()'::regprocedure`)).rows[0].prosrc);
        const patches = [...migration.matchAll(/\$patch\$([\s\S]*?)\$patch\$/g)].map(match => match[1]);
        assert.equal(patches.length, 2);
        let restored = result;
        for (const patch of patches) {
          assert.equal(restored.split(patch).length - 1, 1);
          restored = restored.replace(patch, '');
        }
        assert.equal(restored, bodyOf(original));
        assert.equal((await db.query(`select count(*)::integer as count from pg_catalog.pg_trigger
          where tgname='card_integrity_dirty'`)).rows[0].count, 11);
      });
    });
  }
}

for (const [name, source] of [
  ['changed body with both markers intact', original.replace('expected_count integer', 'expected_count bigint')],
  ['missing marker', original.replace(before, before.replace('strict c', 'strict  c'))],
  ['duplicate marker', original.replace(before, `${before}\n --${before}`)],
]) {
  test(`migration 160 rejects ${name}`, async () => {
    await rehearse(source, async db => {
      await assert.rejects(db.query(migration), {
        code: 'P0001', message: 'Contrato da guarda S2 mudou; revisar otimização antes de aplicar',
      });
    });
  });
}
