import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cardCycleForDate, planCardInstallments, dateInMonth,
  type CardCycleRules, type ISODate,
} from '../src/index.ts';

const rules: CardCycleRules = { closingDay: 10, dueDay: 17 };

test('S2: closing day belongs to the next cycle; due date is strictly after closing', () => {
  assert.deepEqual(cardCycleForDate('2026-10-09', rules), {
    startsOn: '2026-09-10', closesOn: '2026-10-10', dueOn: '2026-10-17',
  });
  const next = { startsOn: '2026-10-10', closesOn: '2026-11-10', dueOn: '2026-11-17' };
  assert.deepEqual(cardCycleForDate('2026-10-10', rules), next);
  assert.deepEqual(cardCycleForDate('2026-10-11', rules), next);
  assert.deepEqual(cardCycleForDate('2026-12-31', { closingDay: 10, dueDay: 5 }), {
    startsOn: '2026-12-10', closesOn: '2027-01-10', dueOn: '2027-02-05',
  });
});

test('S2 T02: 600/3 and 100/3 retain exact cents in consecutive cycles', () => {
  const installments = planCardInstallments({ occurredOn: '2026-10-09', totalMinor: 60000n, count: 3, rules });
  assert.deepEqual(installments.map(p => p.amountMinor), [20000n, 20000n, 20000n]);
  assert.deepEqual(installments.map(p => p.dueOn), ['2026-10-17', '2026-11-17', '2026-12-17']);
  assert.deepEqual(installments.map(p => [p.index, p.count]), [[1, 3], [2, 3], [3, 3]]);
  assert.deepEqual(planCardInstallments({ occurredOn: '2026-10-10', totalMinor: 10000n, count: 3, rules })
    .map(p => [p.amountMinor, p.dueOn]), [[3334n, '2026-11-17'], [3333n, '2026-12-17'], [3333n, '2027-01-17']]);
});

test('S2 T14: short months use preferred days without drifting after February', () => {
  for (const [year, february] of [[2027, '2027-02-28'], [2028, '2028-02-29']] as const) {
    const parts = planCardInstallments({ occurredOn: `${year}-01-30`, totalMinor: 300n, count: 3,
      rules: { closingDay: 31, dueDay: 31 } });
    assert.deepEqual(parts.map(p => p.closesOn), [`${year}-01-31`, february, `${year}-03-31`]);
    assert.deepEqual(parts.map(p => p.dueOn), [february, `${year}-03-31`, `${year}-04-30`]);
    assert.deepEqual(cardCycleForDate(february, { closingDay: 31, dueDay: 31 }), {
      startsOn: february, closesOn: `${year}-03-31`, dueOn: `${year}-04-30`,
    });
  }
});

test('S2: calendar does not postpone weekends or holidays implicitly', () => {
  assert.equal(cardCycleForDate('2026-10-01', { closingDay: 10, dueDay: 12 }).dueOn, '2026-10-12');
  assert.equal(cardCycleForDate('2026-10-01', { closingDay: 10, dueDay: 11 }).dueOn, '2026-10-11');
});

test('S2: invalid rules, dates and incomplete calendars fail instead of truncating', () => {
  for (const day of [0, 32, 1.5, NaN, Infinity]) {
    assert.throws(() => cardCycleForDate('2026-10-01', { closingDay: day, dueDay: 17 }));
    assert.throws(() => cardCycleForDate('2026-10-01', { closingDay: 10, dueDay: day }));
  }
  assert.throws(() => cardCycleForDate('2027-02-29', rules));
  // Every window boundary and due date must fit the existing civil-date contract.
  assert.throws(() => cardCycleForDate('1900-01-01', rules));
  assert.throws(() => cardCycleForDate('9999-12-10', rules));
  assert.throws(() => cardCycleForDate('9999-12-09', { closingDay: 10, dueDay: 5 }));
  assert.equal(cardCycleForDate('1900-01-10', rules).startsOn, '1900-01-10');
  assert.equal(cardCycleForDate('9999-12-09', rules).dueOn, '9999-12-17');
  assert.throws(() => planCardInstallments({ occurredOn: '9999-11-01', totalMinor: 300n, count: 3, rules }));
  for (const count of [0, 121, 1.5, NaN]) {
    assert.throws(() => planCardInstallments({ occurredOn: '2026-10-01', totalMinor: 10000n, count, rules }));
  }
  assert.throws(() => planCardInstallments({ occurredOn: '2026-10-01', totalMinor: 1n, count: 2, rules }));
  assert.throws(() => planCardInstallments({ occurredOn: '2026-10-01', totalMinor: 900000000000001n, count: 1, rules }));
});

test('S2: all preferred days produce contiguous windows and exact positive installments', () => {
  // Exhaustive preferred days across common/leap February, with varied due days.
  for (const year of [2027, 2028]) {
    for (let closingDay = 1; closingDay <= 31; closingDay++) {
      for (let dueDay = 1; dueDay <= 31; dueDay++) {
        for (const month of [1, 2, 3, 12]) {
          const occurredOn = dateInMonth(year, month, closingDay);
          const parts = planCardInstallments({ occurredOn, totalMinor: 10001n, count: 3,
            rules: { closingDay, dueDay } });
          assert.equal(parts.reduce((sum, p) => sum + p.amountMinor, 0n), 10001n);
          assert.ok(parts.every(p => p.amountMinor > 0n && p.startsOn < p.closesOn && p.dueOn > p.closesOn));
          assert.ok(parts[0].startsOn <= occurredOn && occurredOn < parts[0].closesOn);
          assert.equal(parts[0].closesOn, parts[1].startsOn);
          assert.equal(parts[1].closesOn, parts[2].startsOn);
        }
      }
    }
  }
});

test('S2: deterministic varied totals and maximum installment count preserve money', () => {
  let seed = 17n;
  for (let i = 0; i < 100; i++) {
    seed = (seed * 48271n) % 2147483647n;
    const totalMinor = seed * seed % (900000000000000n - 119n) + 120n;
    const count = i === 0 ? 120 : Number(seed % 120n) + 1;
    const parts = planCardInstallments({ occurredOn: '2026-12-31', totalMinor, count, rules });
    assert.equal(parts.reduce((sum, p) => sum + p.amountMinor, 0n), totalMinor);
    assert.ok(parts.every(p => p.amountMinor > 0n));
    assert.ok(parts[0].amountMinor - parts.at(-1)!.amountMinor <= 1n);
  }
  const maximum = planCardInstallments({ occurredOn: '2026-10-01', totalMinor: 900000000000000n, count: 120, rules });
  assert.equal(maximum.reduce((sum, p) => sum + p.amountMinor, 0n), 900000000000000n);
});

test('S2: civil calendar is independent of the process timezone', () => {
  const moduleUrl = new URL('../src/index.ts', import.meta.url).href;
  const script = `import { cardCycleForDate } from ${JSON.stringify(moduleUrl)};
    console.log(JSON.stringify(cardCycleForDate('2028-02-29', { closingDay:31, dueDay:5 })));`;
  for (const TZ of ['America/Sao_Paulo', 'Pacific/Kiritimati', 'America/Los_Angeles']) {
    const result = spawnSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', script], {
      env: { ...process.env, TZ }, encoding: 'utf8', timeout: 10000,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      startsOn: '2028-02-29' as ISODate, closesOn: '2028-03-31', dueOn: '2028-04-05',
    });
  }
});
