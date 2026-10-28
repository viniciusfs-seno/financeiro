import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  RecurrenceError, cancelRecurrenceSeries, expandRecurrenceCalendar, occurrenceIdentity, overrideOccurrenceTerms,
  recurrenceConfigurationPending, recurrenceNominalOn, recurrenceQueryRange, replaceRecurrenceSchedule,
  rescheduleRecurrenceOccurrence, reviseRecurrenceTerms, setRecurrencePause, validateRecurrenceSeries,
  validateRecurrenceTerms, type CalendarOccurrence, type RecurrenceSeries, type RecurrenceTerms, type Schedule,
} from '../src/recurrences.ts';
import { type ISODate } from '../src/index.ts';

function recurrenceError(code: string): (error: unknown) => boolean {
  return error => {
    assert.ok(error instanceof RecurrenceError);
    assert.equal(error.code, code);
    return true;
  };
}

const terms: RecurrenceTerms = { name: 'Aluguel fictício', direction: 'expense', nature: 'recurring_bill',
  medium: 'bank', resourceId: 'conta-a', categoryId: null, forecast: { mode: 'fixed', amountMinor: 10000n } };
function monthly(anchorOn: ISODate = '2027-01-31', startsOn: ISODate = anchorOn): Schedule {
  return { frequency: 'monthly', anchorOn, startsOn, endsBefore: null };
}
function series(schedule = monthly()): RecurrenceSeries {
  return { spaceId: 'espaco', id: 'serie', direction: 'expense', lifecycle: 'active', segments: [{ id: 'segmento', schedule, freeEndsBefore: null, pauses: [] }],
    versions: [{ id: 'v1', terms }], ranges: [{ segmentId: 'segmento', from: 0n, until: null, versionId: 'v1' }], protected: [] };
}
function expand(s: RecurrenceSeries, from: ISODate = '2027-01-01', to: ISODate = '2028-01-01') {
  return expandRecurrenceCalendar(s, { from, to });
}
function protect(s: RecurrenceSeries, index: number): RecurrenceSeries {
  const item = expand(s)[index];
  return { ...s, protected: [...s.protected, item] };
}

for (const [year, feb] of [[2027, 28], [2028, 29], [2100, 28], [2400, 29]] as const) {
  test(`S4 A04: monthly anchor31 and leap rules ${year}, without March drift`, () => {
    const schedule = monthly(`${year}-01-31`);
    assert.deepEqual([0n, 1n, 2n].map(n => recurrenceNominalOn(schedule, n)),
      [`${year}-01-31`, `${year}-02-${feb}`, `${year}-03-31`]);
  });
}
test('S4 A01/A21: stable identities, nominal bounds and no input mutation', () => {
  const s = series({ ...monthly('2026-11-05', '2026-11-01'), endsBefore: '2027-02-01' });
  const before = structuredClone(s);
  const result = expand(s, '2026-11-01', '2027-02-01');
  assert.deepEqual(result.map(r => [r.nominalOn, r.key.ordinal]), [['2026-11-05', 0n], ['2026-12-05', 1n], ['2027-01-05', 2n]]);
  assert.deepEqual(result, expand(s, '2026-11-01', '2027-02-01'));
  assert.deepEqual(s, before);
  assert.notEqual(occurrenceIdentity(result[0].key), occurrenceIdentity({ ...result[0].key, seriesId: 'outra' }));
});
for (const [frequency, anchorOn, startsOn, expected] of [
  ['weekly', '2027-01-06', '2027-01-07', '2027-01-13'],
  ['weekly', '2027-01-13', '2027-01-01', '2027-01-06'],
  ['monthly', '2027-01-31', '2027-02-01', '2027-02-28'],
  ['monthly', '2027-03-31', '2027-01-01', '2027-01-31'],
  ['monthly', '2027-01-05', '2027-01-06', '2027-02-05'],
  ['yearly', '2028-02-29', '2029-03-01', '2030-02-28'],
  ['yearly', '2028-02-29', '2027-01-01', '2027-02-28'],
] as const) {
  test(`S4 F04.1: ${frequency} start ${startsOn} independent of anchor ${anchorOn}`, () => {
    assert.equal(recurrenceNominalOn({ frequency, anchorOn, startsOn, endsBefore: null }, 0n), expected);
  });
}
test('S4 A04/A23: yearly leap preference returns in leap year, finite and empty domains', () => {
  const annual: Schedule = { frequency: 'yearly', anchorOn: '2028-02-29', startsOn: '2028-01-01', endsBefore: null };
  assert.deepEqual([0n, 1n, 2n, 3n, 4n].map(n => recurrenceNominalOn(annual, n)),
    ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
  assert.equal(recurrenceNominalOn(monthly('9999-12-31'), 0n), '9999-12-31');
  assert.equal(recurrenceNominalOn(monthly('9999-12-31'), 1n), null);
  assert.equal(recurrenceNominalOn({ ...monthly(), startsOn: '2027-01-01', endsBefore: '2027-01-02' }, 0n), null);
  assert.equal(recurrenceNominalOn(monthly(), 9_223_372_036_854_775_807n), null);
  assert.throws(() => recurrenceNominalOn(monthly(), 9_223_372_036_854_775_808n), recurrenceError('INVALID_ORDINAL'));
  assert.throws(() => recurrenceNominalOn(monthly(), -1n), recurrenceError('INVALID_ORDINAL'));
});
test('S4 A23: civil bounds, invalid frequencies, malformed amounts and Unicode text', () => {
  for (const date of ['1899-12-31', '10000-01-01', '2027-02-29', '2027-13-01', '2027-1-01']) {
    assert.throws(() => recurrenceNominalOn({ ...monthly(), anchorOn: date as ISODate }, 0n));
  }
  assert.throws(() => recurrenceNominalOn({ ...monthly(), frequency: 'daily' as 'weekly' }, 0n), recurrenceError('INVALID_FREQUENCY'));
  assert.throws(() => recurrenceNominalOn({ ...monthly(), endsBefore: '2027-01-30' }, 0n), recurrenceError('INVALID_SCHEDULE_RANGE'));
  for (const amount of [-1n, 900_000_000_000_001n, 1 as unknown as bigint]) {
    assert.throws(() => validateRecurrenceTerms({ ...terms, forecast: { mode: 'fixed', amountMinor: amount } }), recurrenceError('INVALID_AMOUNT'));
  }
  validateRecurrenceTerms({ ...terms, name: '😀'.repeat(100) });
  for (const name of ['😀'.repeat(101), '\uD800', 'a\0b', '   ']) assert.throws(() => validateRecurrenceTerms({ ...terms, name }), recurrenceError('INVALID_TEXT'));
});
test('S4 A05/A82–85: prospective terms revisions preserve protected versions and K', () => {
  const s = protect(series(), 2);
  const before = expand(s);
  const revised = reviseRecurrenceTerms(s, 'segmento', 1n, null,
    { id: 'v2', terms: { ...terms, nature: 'subscription', forecast: { mode: 'fixed', amountMinor: 11000n } } }, '2027-02-01');
  const result = expand(revised);
  assert.deepEqual(result.map(r => r.key), before.map(r => r.key));
  assert.equal(result[0].versionId, 'v1');
  assert.equal(result[1].terms.nature, 'subscription');
  assert.equal(result[1].terms.forecast.amountMinor, 11000n);
  assert.equal(result[2].versionId, 'v1');
  assert.equal(result[2].terms.forecast.amountMinor, 10000n);
  const reverse = reviseRecurrenceTerms(revised, 'segmento', 3n, null, { id: 'v3', terms }, '2027-04-01');
  assert.equal(expand(reverse)[3].terms.nature, 'recurring_bill');
  assert.deepEqual(reverse.protected, s.protected);
  assert.equal(s.versions.length, 1);
});
test('S4 A80/A81/A87: immutable direction; new series independent; C14 rejects both semantic fields', () => {
  const s = series();
  assert.throws(() => reviseRecurrenceTerms(s, 'segmento', 0n, null,
    { id: 'v2', terms: { ...terms, direction: 'income' } }, '2027-01-01'), recurrenceError('DIRECTION_IMMUTABLE'));
  const other = { ...series(), id: 'receitas', direction: 'income' as const,
    versions: [{ id: 'receita-v1', terms: { ...terms, direction: 'income' as const } }],
    ranges: [{ segmentId: 'segmento', from: 0n, until: null, versionId: 'receita-v1' }] };
  validateRecurrenceSeries(other);
  assert.notEqual(occurrenceIdentity(expand(s)[0].key), occurrenceIdentity(expand(other)[0].key));
  assert.equal(other.protected.length, 0);
  for (const override of [{ direction: 'income' }, { nature: 'subscription' }, { key: 'outro' }]) {
    assert.throws(() => overrideOccurrenceTerms(terms, override as never), recurrenceError('INVALID_OVERRIDE'));
  }
  assert.equal(overrideOccurrenceTerms(terms, { name: 'Novo nome' }).nature, terms.nature);
});
test('S4 A06/A31: structural segmentation refuses protected tail, preserves prefix without remapping', () => {
  const s = protect(series(), 1);
  const next = { id: 'novo', schedule: { ...monthly('2027-03-10', '2027-03-01'), frequency: 'weekly' as const },
    freeEndsBefore: null, pauses: [] };
  assert.throws(() => replaceRecurrenceSchedule(s, 'segmento', '2027-02-01', next, 'v1', '2027-01-01'), recurrenceError('PROTECTED_SEGMENT_TAIL'));
  const changed = replaceRecurrenceSchedule(s, 'segmento', '2027-03-01', next, 'v1', '2027-02-01');
  const result = expand(changed, '2027-01-01', '2027-04-01');
  assert.deepEqual(result.slice(0, 2).map(r => r.key), expand(s).slice(0, 2).map(r => r.key));
  assert.equal(result[2].key.segmentId, 'novo');
  assert.equal(result[2].nominalOn, '2027-03-03'); // weekly phase anchored March10, beginning March1
  assert.equal(new Set(result.map(r => occurrenceIdentity(r.key))).size, result.length);
  assert.throws(() => replaceRecurrenceSchedule(s, 'segmento', '2027-03-01', next, 'other', '2027-02-01'), recurrenceError('BASE_VERSION_CONFLICT'));
});
test('S4 A07/A08: pauses keep ordinals, resume never catches up; cancellation preserves overdue/protected', () => {
  const s = protect(series(), 3);
  const paused = setRecurrencePause(s, 'segmento', { from: 1n, until: 4n }, 'pause', '2027-02-01');
  assert.deepEqual(expand(paused).slice(0, 5).map(r => r.intent), ['active', 'paused', 'paused', 'active', 'active']);
  const resumed = setRecurrencePause(paused, 'segmento', { from: 3n, until: 4n }, 'resume', '2027-04-01');
  assert.equal(expand(resumed)[1].intent, 'paused');
  assert.throws(() => setRecurrencePause(paused, 'segmento', { from: 1n, until: 2n }, 'resume', '2027-04-01'), recurrenceError('NON_PROSPECTIVE_CHANGE'));
  const cancelled = cancelRecurrenceSeries(resumed, '2027-03-01', '2027-03-01');
  assert.deepEqual(expand(cancelled).map(r => r.nominalOn), ['2027-01-31', '2027-02-28', '2027-04-30']);
  assert.equal(expand(cancelled)[2].protected, true);
});
test('S4 A35/A54/A67/A78: adjusted date union, protected waiver persists and no extra March bill', () => {
  const s = protect(series(), 1);
  const p = { ...s.protected[0], intent: 'waived' as const };
  const moved = rescheduleRecurrenceOccurrence(p, '2027-03-02', '2027-02-01');
  const changed = { ...s, protected: [moved] };
  assert.equal(expand(changed, '2027-02-01', '2027-03-01').length, 0);
  const march = expand(changed, '2027-03-01', '2027-04-01');
  assert.deepEqual(march.map(r => r.nominalOn), ['2027-02-28', '2027-03-31']);
  assert.equal(march[0].intent, 'waived');
  assert.equal(occurrenceIdentity(march[0].key), occurrenceIdentity(p.key));
  assert.deepEqual(march, expand(changed, '2027-03-01', '2027-04-01'));
});
test('S4 A40: explicit 90-day default / civil 12-month maximum, no truncation', () => {
  assert.deepEqual(recurrenceQueryRange('2027-01-01'), { from: '2027-01-01', to: '2027-04-01' });
  assert.deepEqual(recurrenceQueryRange('2028-02-29', { from: '2028-02-29', to: '2029-02-28' }),
    { from: '2028-02-29', to: '2029-02-28' });
  assert.throws(() => recurrenceQueryRange('2028-02-29', { from: '2028-02-29', to: '2029-03-01' }), recurrenceError('INVALID_QUERY_RANGE'));
  assert.throws(() => recurrenceQueryRange('9999-12-01'));
  assert.throws(() => recurrenceQueryRange('2027-01-01', { from: '2027-01-02', to: '2027-01-01' }), recurrenceError('INVALID_QUERY_RANGE'));
});
test('S4 A48/A50–52: archived expectation is independent of forecast null/zero and historical terms', () => {
  for (const forecast of [{ mode: 'unknown', amountMinor: null }, { mode: 'estimated', amountMinor: 0n }] as const) {
    const t = { ...terms, forecast };
    assert.equal(recurrenceConfigurationPending(t, true), true);
    assert.equal(t.forecast.amountMinor, forecast.amountMinor);
    assert.equal(recurrenceConfigurationPending(t, false), false);
  }
});
test('S4 adversarial: reject duplicate K, wrong-space protected rows, missing terms and overlapping segments', () => {
  const s = protect(series(), 0);
  assert.throws(() => validateRecurrenceSeries({ ...s, protected: [s.protected[0], s.protected[0]] }), recurrenceError('DUPLICATE_SLOT'));
  assert.throws(() => validateRecurrenceSeries({ ...s, protected: [{ ...s.protected[0], key: { ...s.protected[0].key, spaceId: 'outro' } }] }), recurrenceError('INVALID_SLOT'));
  assert.throws(() => validateRecurrenceSeries({ ...s, ranges: [] }), recurrenceError('TERMS_COVERAGE'));
  assert.throws(() => validateRecurrenceSeries({ ...s, segments: [...s.segments, { ...s.segments[0], id: 'sobreposto' }] }), recurrenceError('OVERLAPPING_SEGMENTS'));
});
test('S4 metamorphic: partitioned intervals equal full interval; values/nature never change K or dates', () => {
  let s = series(monthly('1900-01-31'));
  const from: ISODate = '2028-01-01', middle: ISODate = '2028-07-01', to: ISODate = '2029-01-01';
  const initial = expand(s, from, to);
  assert.deepEqual([...expand(s, from, middle), ...expand(s, middle, to)], initial);
  s = reviseRecurrenceTerms(s, 'segmento', 1536n, null, { id: 'changed', terms: { ...terms, nature: 'subscription' } }, '2028-01-01');
  const project = (rows: readonly CalendarOccurrence[]) => rows.map(r => [r.key, r.nominalOn, r.adjustedOn]);
  assert.deepEqual(project(expand(s, from, to)), project(initial));
});

test('S4 adversarial: segment replacement cannot resurrect cancelled free tail or merely change price', () => {
  const s = cancelRecurrenceSeries(series(), '2027-04-01', '2027-03-01');
  const next = { id: 'novo', schedule: monthly('2027-06-10', '2027-06-01'), freeEndsBefore: null, pauses: [] };
  assert.throws(() => replaceRecurrenceSchedule(s, 'segmento', '2027-06-01', next, 'v1', '2027-03-01'), recurrenceError('SERIES_CANCELLED'));
  assert.throws(() => replaceRecurrenceSchedule(s, 'segmento', '2027-04-01',
    { ...next, schedule: monthly('2027-04-10', '2027-04-01') }, 'v1', '2027-03-01'), recurrenceError('SERIES_CANCELLED'));
  assert.throws(() => replaceRecurrenceSchedule(series(), 'segmento', '2027-03-01',
    { ...next, schedule: { ...monthly(), startsOn: '2027-03-01' } }, 'v1', '2027-03-01'), recurrenceError('INVALID_SEGMENT_CHANGE'));
  assert.throws(() => setRecurrencePause(series(monthly('9999-12-31')), 'segmento',
    { from: 0n, until: 2n }, 'pause', '9999-12-01'), recurrenceError('NON_PROSPECTIVE_CHANGE'));
});
test('S4 deterministic property matrix: all month days retain original preference over 5 years', () => {
  for (const year of [2027, 2028, 2099]) for (let day = 1; day <= 31; day++) {
    const schedule = monthly(`${year}-01-${String(day).padStart(2, '0')}` as ISODate);
    for (let n = 0; n < 60; n++) {
      const targetYear = year + Math.floor(n / 12), targetMonth = n % 12;
      const last = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
      assert.equal(recurrenceNominalOn(schedule, BigInt(n)),
        `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`);
    }
  }
});
test('S4 A04/A23: entire civil domain has exact ordinal bounds, no artificial slot quota', () => {
  const schedule: Schedule = { frequency: 'weekly', anchorOn: '1900-01-01', startsOn: '1900-01-01', endsBefore: null };
  const last = BigInt(Math.floor((Date.UTC(9999, 11, 31) - Date.UTC(1900, 0, 1)) / (7 * 86400000)));
  assert.ok(recurrenceNominalOn(schedule, last));
  assert.equal(recurrenceNominalOn(schedule, last + 1n), null);
  assert.equal(recurrenceNominalOn({ frequency: 'yearly', anchorOn: '1900-01-01', startsOn: '9999-12-31', endsBefore: null }, 0n), null);
});
test('S4 A04/A21: civil expansion identical in different computer timezones', () => {
  const moduleUrl = new URL('../src/recurrences.ts', import.meta.url).href;
  const code = `import {recurrenceNominalOn} from ${JSON.stringify(moduleUrl)};
    console.log(JSON.stringify([0n,1n,2n].map(n=>recurrenceNominalOn({frequency:'monthly',anchorOn:'2028-01-31',startsOn:'2028-01-01',endsBefore:null},n))));`;
  const values = ['UTC', 'Pacific/Honolulu', 'Asia/Tokyo', 'America/Fortaleza'].map(TZ => {
    const result = spawnSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', code],
      { env: { ...process.env, TZ }, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr); return result.stdout.trim();
  });
  assert.equal(new Set(values).size, 1);
  assert.deepEqual(JSON.parse(values[0]), ['2028-01-31', '2028-02-29', '2028-03-31']);
});

for (const endsBefore of ['2027-03-31', '2027-03-15'] as const) {
  test(`S4 A01/A04: finite monthly domain ends exclusively at ${endsBefore}`, () => {
    const schedule = { ...monthly('2027-01-31', '2027-01-01'), endsBefore };
    const s = series(schedule), before = structuredClone(s);
    assert.deepEqual([0n, 1n, 2n, 3n].map(n => recurrenceNominalOn(schedule, n)),
      ['2027-01-31', '2027-02-28', null, null]);
    const rows = expand(s, '2027-01-01', '2027-06-01');
    assert.deepEqual(rows.map(r => [r.key.ordinal, r.nominalOn, r.adjustedOn]),
      [[0n, '2027-01-31', '2027-01-31'], [1n, '2027-02-28', '2027-02-28']]);
    assert.equal(expand(s, endsBefore, '2027-06-01').length, 0);
    assert.equal(recurrenceNominalOn(monthly('2027-01-31', '2027-01-01'), 2n), '2027-03-31');
    assert.equal(s.segments[0].schedule.anchorOn, '2027-01-31');
    assert.deepEqual(s, before);
  });
}
test('S4 A01/A23: finite weekly domain excludes a nominal boundary without shifting ordinals', () => {
  const schedule: Schedule = { frequency: 'weekly', anchorOn: '2027-01-06', startsOn: '2027-01-01', endsBefore: '2027-01-20' };
  assert.deepEqual([0n, 1n, 2n].map(n => recurrenceNominalOn(schedule, n)), ['2027-01-06', '2027-01-13', null]);
  assert.deepEqual(expand(series(schedule), '2027-01-01', '2027-02-01').map(r => [r.key.ordinal, r.nominalOn]),
    [[0n, '2027-01-06'], [1n, '2027-01-13']]);
});
test('S4 A04: finite annual leap-day domain ends between nominal dates', () => {
  const schedule: Schedule = { frequency: 'yearly', anchorOn: '2028-02-29', startsOn: '2028-01-01', endsBefore: '2030-02-27' };
  assert.deepEqual([0n, 1n, 2n].map(n => recurrenceNominalOn(schedule, n)), ['2028-02-29', '2029-02-28', null]);
  const s = series(schedule);
  assert.deepEqual(expand(s, '2028-01-01', '2029-01-01').map(r => [r.key.ordinal, r.nominalOn]), [[0n, '2028-02-29']]);
  assert.deepEqual(expand(s, '2029-01-01', '2030-01-01').map(r => [r.key.ordinal, r.nominalOn]), [[1n, '2029-02-28']]);
  assert.deepEqual(expand(s, '2030-01-01', '2031-01-01'), []);
  assert.equal(s.segments[0].schedule.anchorOn, '2028-02-29');
});
test('S4 A05/A22: finite terms until is exclusive and restores surrounding scheduled conditions', () => {
  const s = series(), before = structuredClone(s);
  const revised = reviseRecurrenceTerms(s, 'segmento', 1n, 3n,
    { id: 'v2', terms: { ...terms, forecast: { mode: 'fixed', amountMinor: 12000n } } }, '2027-02-01');
  assert.deepEqual(expand(revised, '2027-01-01', '2027-06-01').map(r =>
    [r.key.ordinal, r.nominalOn, r.versionId, r.terms.forecast.amountMinor]), [
    [0n, '2027-01-31', 'v1', 10000n],
    [1n, '2027-02-28', 'v2', 12000n],
    [2n, '2027-03-31', 'v2', 12000n],
    [3n, '2027-04-30', 'v1', 10000n],
    [4n, '2027-05-31', 'v1', 10000n],
  ]);
  assert.deepEqual(revised.segments, s.segments);
  assert.deepEqual(s, before);
});
test('S4 A07/A21: middle resume leaves past paused slots and future pause tail, preserves protected occurrence', () => {
  const s = protect(series(), 4), before = structuredClone(s);
  const paused = setRecurrencePause(s, 'segmento', { from: 1n, until: 6n }, 'pause', '2027-02-01');
  const resumed = setRecurrencePause(paused, 'segmento', { from: 3n, until: 5n }, 'resume', '2027-04-01');
  assert.deepEqual(resumed.segments[0].pauses, [{ from: 1n, until: 3n }, { from: 5n, until: 6n }]);
  const rows = expand(resumed, '2027-01-01', '2027-08-01');
  assert.deepEqual(rows.map(r => [r.key.ordinal, r.nominalOn, r.intent, r.protected]), [
    [0n, '2027-01-31', 'active', false],
    [1n, '2027-02-28', 'paused', false],
    [2n, '2027-03-31', 'paused', false],
    [3n, '2027-04-30', 'active', false],
    [4n, '2027-05-31', 'active', true],
    [5n, '2027-06-30', 'paused', false],
    [6n, '2027-07-31', 'active', false],
  ]);
  assert.deepEqual(rows.map(r => r.key), expand(s, '2027-01-01', '2027-08-01').map(r => r.key));
  assert.equal(new Set(rows.map(r => occurrenceIdentity(r.key))).size, 7);
  assert.deepEqual(resumed.protected, s.protected);
  assert.deepEqual(resumed.segments[0].schedule, s.segments[0].schedule);
  assert.deepEqual(s, before);
});
test('S4 A07: partial resume has the same explicit calendar in four process timezones', () => {
  const moduleUrl = new URL('../src/recurrences.ts', import.meta.url).href;
  const code = `import {setRecurrencePause,expandRecurrenceCalendar} from ${JSON.stringify(moduleUrl)};
    const terms={name:'Teste ficticio',direction:'expense',nature:'recurring_bill',medium:'bank',resourceId:null,categoryId:null,forecast:{mode:'unknown',amountMinor:null}};
    const s={spaceId:'s',id:'r',direction:'expense',lifecycle:'active',segments:[{id:'g',schedule:{frequency:'monthly',anchorOn:'2027-01-31',startsOn:'2027-01-01',endsBefore:null},freeEndsBefore:null,pauses:[]}],versions:[{id:'v1',terms}],ranges:[{segmentId:'g',from:0n,until:null,versionId:'v1'}],protected:[]};
    const paused=setRecurrencePause(s,'g',{from:1n,until:6n},'pause','2027-02-01');
    const resumed=setRecurrencePause(paused,'g',{from:3n,until:5n},'resume','2027-04-01');
    console.log(JSON.stringify(expandRecurrenceCalendar(resumed,{from:'2027-01-01',to:'2027-08-01'}).map(r=>[r.key.ordinal.toString(),r.nominalOn,r.intent])));`;
  const expected = [
    ['0', '2027-01-31', 'active'], ['1', '2027-02-28', 'paused'], ['2', '2027-03-31', 'paused'],
    ['3', '2027-04-30', 'active'], ['4', '2027-05-31', 'active'], ['5', '2027-06-30', 'paused'], ['6', '2027-07-31', 'active'],
  ];
  for (const TZ of ['UTC', 'Pacific/Honolulu', 'Asia/Tokyo', 'America/Fortaleza']) {
    const result = spawnSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', code],
      { env: { ...process.env, TZ }, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), expected);
  }
});
