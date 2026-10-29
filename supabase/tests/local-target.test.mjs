import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLocalContainer } from '../../scripts/local-db.mjs';

// Metadata unit tests complement the real protected connection in SQL/API tests.
// These fixtures never connect to a fake/remote database.
function target(host = '127.0.0.1', port = '15422') {
  return { Name: '/supabase_db_financeiro-s0-test',
    Config: { Labels: { 'com.supabase.cli.project': 'financeiro-s0-test' } },
    NetworkSettings: { Ports: { '5432/tcp': [{ HostIp: host, HostPort: port }] } } };
}
test('Local target: exact project/container and new port accept supported local bindings', () => {
  assert.doesNotThrow(() => validateLocalContainer(target()));
  assert.doesNotThrow(() => validateLocalContainer(target('0.0.0.0')));
});
test('Local target: missing/foreign identity fails closed', () => {
  for (const value of [null, {}, { ...target(), Name: '/other-project' },
    { ...target(), Config: { Labels: { 'com.supabase.cli.project': 'other-project' } } }]) {
    assert.throws(() => validateLocalContainer(value), /Not the disposable Financeiro S0 container/);
  }
});
test('Local target: old/arbitrary port, remote interface and missing binding rejected', () => {
  for (const value of [target('127.0.0.1', '55422'), target('127.0.0.1', '5432'),
    target('192.0.2.1'), { ...target(), NetworkSettings: { Ports: {} } }]) {
    assert.throws(() => validateLocalContainer(value), /Unexpected local database port/);
  }
});
