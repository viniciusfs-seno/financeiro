import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateRecurrenceEvidence, evaluateRecurrenceAttendance, rebindRecurrenceEvidence,
  releaseRecurrenceEvidence, transitionRecurrenceAttendance, validateEvidenceBook,
  reviseRecurrenceAllocation,
  type AttendanceContext, type AttendanceState, type EvidenceAllocation, type FinancialOrigin, type FinancialRefund,
} from '../src/recurrence-attendance.ts';
import { RECURRENCE_MAX_MINOR, RecurrenceError, type Forecast } from '../src/recurrences.ts';

function recurrenceError(code: string): (error: unknown) => boolean {
  return error => {
    assert.ok(error instanceof RecurrenceError);
    assert.equal(error.code, code);
    return true;
  };
}

const key = { spaceId: 'espaco', seriesId: 'serie', segmentId: 'segmento', ordinal: 0n };
const metadata = { actorId: 'proprietario-ficticio', reason: 'Revisão explícita fictícia',
  recordedAt: '2027-11-10T03:00:00Z', recordedOn: '2027-11-10' as const };
function state(dueMinor: bigint | null = 10000n, medium: 'bank' | 'card' = 'bank'): AttendanceState {
  return { key, direction: 'expense', medium, dueMinor, forecast: { mode: 'fixed', amountMinor: 10000n },
    intent: 'active', revisions: [], closureProofs: [] };
}
function origin(id = 'fato', amount = 10000n, kind: FinancialOrigin['kind'] = 'expense'): FinancialOrigin {
  return { id, spaceId: 'espaco', kind, signedMinor: kind === 'income' ? amount : -amount,
    occurredOn: '2027-11-05', effective: true, invalidReason: null, refunds: [], predecessorIds: [] };
}
function allocation(id = 'alocacao', originId = 'fato', amountMinor = 10000n): EvidenceAllocation {
  return { id, key, originId, amountMinor };
}
function context(origins: readonly FinancialOrigin[] = [origin()], allocations: readonly EvidenceAllocation[] = []): AttendanceContext {
  return { financialDay: '2027-11-10', cutoff: '2027-11-10', origins, book: { allocations, releases: [] } };
}
const evaluate = evaluateRecurrenceAttendance;
const transition = transitionRecurrenceAttendance;

for (const [amount, remaining, excess, status] of [[9000n, 1000n, 0n, 'partial'], [10000n, 0n, 0n, 'attended'],
  [11000n, 0n, 1000n, 'excess']] as const) {
  test(`S4 A09/A11/A43: E=${amount}, remaining/excess exact and conservative`, () => {
    const c = context([origin('fato', amount)], [allocation('a', 'fato', amount)]);
    const result = evaluate(state(), c);
    assert.equal(result.effectiveMinor, amount);
    assert.equal(result.confirmedRemainingMinor, remaining);
    assert.equal(result.excessMinor, excess);
    assert.equal(result.status, status);
    assert.equal(result.needsReview, amount > 10000n);
  });
}
test('S4 A02/A03/A26/A36/A50/A51: V unknown/zero is not D; E never implies confirmed due', () => {
  const c = context([origin()], [allocation()]);
  const forecasts: readonly Forecast[] = [{ mode: 'unknown', amountMinor: null },
    { mode: 'estimated', amountMinor: 0n }, { mode: 'fixed', amountMinor: 10000n }];
  for (const forecast of forecasts) {
    const s = { ...state(null), forecast };
    const r = evaluate(s, c);
    assert.equal(r.confirmedRemainingMinor, null); assert.equal(r.excessMinor, null);
    assert.notEqual(r.status, 'attended');
    assert.equal(r.estimatedRemainingMinor, forecast.amountMinor === null ? null : 0n);
    const confirmed = transition(s, { kind: 'confirm', dueMinor: 10000n }, c, metadata);
    assert.equal(evaluate(confirmed, c).status, 'attended');
    assert.deepEqual(confirmed.forecast, forecast);
    assert.equal(s.dueMinor, null);
  }
});
test('S4 A10: two partials in different canonical origins meet one occurrence, no aggregate financial event', () => {
  const s = state(), c = context([origin('a', 4000n), origin('b', 6000n)]);
  const before = structuredClone(c);
  const first = allocateRecurrenceEvidence(s, c, [allocation('aa', 'a', 4000n)]);
  assert.equal(evaluate(s, { ...c, book: first }).confirmedRemainingMinor, 6000n);
  const both = allocateRecurrenceEvidence(s, { ...c, book: first }, [allocation('bb', 'b', 6000n)]);
  assert.equal(evaluate(s, { ...c, book: both }).status, 'attended');
  assert.equal(both.allocations.length, 2);
  assert.deepEqual(c, before);
});
test('S4 A12/A22/A37/A66: CURRENT D in historical cutoff; later payments never travel backwards', () => {
  const c = context([origin(), { ...origin('dezembro', 2000n), occurredOn: '2027-12-05' }],
    [allocation(), allocation('extra', 'dezembro', 2000n)]);
  const revised = transition(state(), { kind: 'revise', dueMinor: 12000n },
    { ...c, financialDay: '2027-12-10', cutoff: '2027-12-10' },
    { ...metadata, recordedAt: '2027-12-10T03:00:00Z', recordedOn: '2027-12-10' });
  const november = evaluate(revised, { ...c, financialDay: '2027-12-10', cutoff: '2027-11-30' });
  assert.equal(november.effectiveMinor, 10000n); assert.equal(november.confirmedRemainingMinor, 2000n);
  assert.equal(november.laterRevisions, true);
  assert.deepEqual(revised.revisions.map(r => [r.before, r.after]), [[10000n, 12000n]]);
  assert.equal(evaluate(revised, { ...c, financialDay: '2027-12-10', cutoff: '2027-12-10' }).status, 'attended');
  assert.equal(evaluate(state(), { ...c, cutoff: '2027-11-04' }).effectiveMinor, 0n);
});
test('S4 financial day for revision history is explicit, not UTC/computer date', () => {
  const c = { ...context(), financialDay: '2027-11-09' as const, cutoff: '2027-11-09' as const };
  const revised = transition(state(), { kind: 'revise', dueMinor: 12000n }, c,
    { ...metadata, recordedAt: '2027-11-10T01:00:00Z', recordedOn: '2027-11-09' });
  assert.equal(evaluate(revised, c).laterRevisions, false);
  assert.throws(() => transition(state(), { kind: 'revise', dueMinor: 1n }, c, metadata), recurrenceError('REVIEW_DAY_CONFLICT'));
});
for (const kind of ['opening', 'transfer', 'compensation', 'card_payment', 'income', 'card_purchase'] as const) {
  test(`S4 A28/A39: bank expense rejects ${kind}`, () => {
    const c = context([origin('fato', 10000n, kind)]);
    assert.throws(() => allocateRecurrenceEvidence(state(), c, [allocation()]), recurrenceError('EVIDENCE_INVALID'));
  });
}
test('S4 A28/A47: wrong space/sign, neutralized, future or arbitrary replacement is rejected', () => {
  for (const o of [{ ...origin(), spaceId: 'alheio' }, { ...origin(), signedMinor: 10000n },
    { ...origin(), effective: false }, { ...origin(), occurredOn: '2027-11-11' as const }]) {
    assert.throws(() => allocateRecurrenceEvidence(state(), context([o]), [allocation()]), recurrenceError('EVIDENCE_INVALID'));
  }
  const c = context([origin(), origin('substituto')], [allocation()]);
  assert.throws(() => rebindRecurrenceEvidence(state(), c, 'alocacao', allocation('nova', 'substituto'), 'Correção'), recurrenceError('REPLACEMENT_CHAIN_REQUIRED'));
});
test('S4 A13/A25/A43: N→1 exclusive even with unused capacity; duplicate allocation cannot inflate E', () => {
  const c = context([origin('fato', 20000n)]);
  const book = allocateRecurrenceEvidence(state(), c, [allocation()]);
  const other = { ...state(), key: { ...key, ordinal: 1n } };
  assert.throws(() => allocateRecurrenceEvidence(other, { ...c, book }, [{ ...allocation('outra'), key: other.key }]), recurrenceError('ORIGIN_OCCUPIED'));
  assert.throws(() => allocateRecurrenceEvidence(state(), { ...c, book }, [allocation('segunda')]), recurrenceError('ORIGIN_OCCUPIED'));
  assert.throws(() => allocateRecurrenceEvidence(state(), c, [allocation(), allocation()]), recurrenceError('DUPLICATE_ORIGIN'));
  assert.throws(() => allocateRecurrenceEvidence(state(), c, [allocation('grande', 'fato', 20001n)]), recurrenceError('CAPACITY_EXCEEDED'));
  assert.equal(evaluate(state(), { ...c, book }).effectiveMinor, 10000n);
});
test('S4 A16/A17/A27/A65: invalidation, explicit release/rebind and observation lifetime independent of facts', () => {
  const original = { ...origin('a', 6000n), effective: false, invalidReason: 'corrected' };
  const replacement = { ...origin('b', 5000n), predecessorIds: ['a'] };
  const c = context([original, replacement, origin('outro', 4000n)],
    [allocation('antiga', 'a', 6000n), allocation('preservada', 'outro', 4000n)]);
  assert.equal(evaluate(state(), c).effectiveMinor, 4000n);
  assert.equal(evaluate(state(), c).needsReview, true);
  const rebound = rebindRecurrenceEvidence(state(), c, 'antiga', allocation('nova', 'b', 5000n), 'Substituto escolhido');
  assert.equal(evaluate(state(), { ...c, book: rebound }).confirmedRemainingMinor, 1000n);
  assert.equal(evaluate(state(), { ...c, book: rebound }).needsReview, false);
  assert.equal(rebound.allocations.length, 3); assert.equal(rebound.releases.length, 1);
  assert.equal(c.book.releases.length, 0);
  const released = releaseRecurrenceEvidence(state(), { ...c, book: rebound }, ['nova'], 'Desassociar');
  assert.equal(evaluate(state(), { ...c, book: released }).effectiveMinor, 4000n);
  assert.throws(() => releaseRecurrenceEvidence(state(), { ...c, book: released }, ['nova'], 'Novamente'), recurrenceError('ALLOCATION_NOT_CURRENT'));
  // No claim status is an input: undo of mere observation cannot invalidate an effective manual fact.
  assert.equal(evaluate(state(), context([origin()], [allocation()])).effectiveMinor, 10000n);
});
test('S4 A23: aggregate above MAX_SAFE_INTEGER exact, individual amount limits unchanged', () => {
  const origins = Array.from({ length: 12 }, (_, i) => origin(`o${i}`, RECURRENCE_MAX_MINOR));
  const allocations = origins.map(o => allocation(o.id, o.id, RECURRENCE_MAX_MINOR));
  const r = evaluate(state(), context(origins, allocations));
  assert.equal(r.effectiveMinor, 10_800_000_000_000_000n);
  assert.ok(r.effectiveMinor > BigInt(Number.MAX_SAFE_INTEGER));
  for (const amount of [0n, -1n, RECURRENCE_MAX_MINOR + 1n, 10 as unknown as bigint]) {
    assert.throws(() => allocateRecurrenceEvidence(state(), context(), [allocation('a', 'fato', amount)]),
      recurrenceError(amount > RECURRENCE_MAX_MINOR ? 'CAPACITY_EXCEEDED' : 'INVALID_AMOUNT'));
    assert.throws(() => transition(state(null), { kind: 'confirm', dueMinor: amount }, context(), metadata), recurrenceError('INVALID_AMOUNT'));
  }
});
for (const forecast of [{ mode: 'unknown', amountMinor: null }, { mode: 'estimated', amountMinor: 0n },
  { mode: 'fixed', amountMinor: 10000n }] as const) {
  test(`S4 A53/A56–58/A68: dispense ${forecast.mode}/${forecast.amountMinor}, reopen unknown preserves history`, () => {
    const s = { ...state(), forecast };
    const waived = transition(s, { kind: 'waive', supplierWaiverConfirmed: true }, context(), metadata);
    assert.equal(evaluate(waived, context()).status, 'waived'); assert.equal(waived.dueMinor, null);
    const reopened = transition(waived, { kind: 'reopen', dueMinor: null }, context(), metadata);
    assert.equal(reopened.intent, 'active'); assert.equal(reopened.dueMinor, null);
    assert.equal(evaluate(reopened, context()).status, 'pending');
    assert.equal(reopened.revisions.length, 2); assert.equal(waived.revisions.length, 1);
    assert.deepEqual(reopened.key, s.key);
  });
}
test('S4 A59/A60/A61: real reduction after partial revises D only, lower than E requires excess review', () => {
  const c = context([origin('a', 1000n), origin('b', 3000n)], [allocation('a', 'a', 1000n), allocation('b', 'b', 3000n)]);
  const before = structuredClone(c);
  const reduced = transition(state(), { kind: 'rebate', dueMinor: 4000n, supplierReductionConfirmed: true }, c, metadata);
  assert.equal(evaluate(reduced, c).status, 'attended');
  assert.deepEqual(reduced.revisions[0].before, 10000n);
  const excess = transition(reduced, { kind: 'revise', dueMinor: 2000n }, c, metadata);
  assert.equal(evaluate(excess, c).status, 'excess'); assert.equal(evaluate(excess, c).excessMinor, 2000n);
  assert.deepEqual(c, before);
  assert.throws(() => transition(state(), { kind: 'waive', supplierWaiverConfirmed: true }, c, metadata), recurrenceError('WAIVER_NOT_ALLOWED'));
  assert.throws(() => transition(state(), { kind: 'rebate', dueMinor: 4000n }, c, metadata), recurrenceError('REDUCTION_CONFIRMATION_REQUIRED'));
});
test('S4 A69: re-opened unknown with evidence is not attended before explicit due', () => {
  const waived = transition(state(), { kind: 'waive', supplierWaiverConfirmed: true }, context(), metadata);
  const reopened = transition(waived, { kind: 'reopen', dueMinor: null }, context(), metadata);
  const c = context([origin('fato', 4000n)], [allocation('a', 'fato', 4000n)]);
  assert.equal(evaluate(reopened, c).status, 'partial');
  assert.equal(evaluate(reopened, c).confirmedRemainingMinor, null);
  const due = transition(reopened, { kind: 'confirm', dueMinor: 5000n }, c, metadata);
  assert.equal(evaluate(due, c).confirmedRemainingMinor, 1000n);
});
test('S4 waiver always checks current financial day even if caller chose old cutoff', () => {
  const c = { ...context([origin()], [allocation()]), cutoff: '2027-11-01' as const };
  assert.equal(evaluate(state(), c).effectiveMinor, 0n);
  assert.throws(() => transition(state(), { kind: 'waive', supplierWaiverConfirmed: true }, c, metadata), recurrenceError('WAIVER_NOT_ALLOWED'));
});
function refund(amountMinor = 10000n): FinancialRefund {
  return { id: 'refund', purchaseOriginId: 'compra', kind: 'refund', amountMinor, occurredOn: '2027-11-08', effective: true };
}
function cardContext(r: FinancialRefund = refund(), amount = 10000n): AttendanceContext {
  return context([{ ...origin('compra', 10000n, 'card_purchase'), refunds: [r] }], [allocation('cartao', 'compra', amount)]);
}
const proofs = [{ allocationId: 'cartao', refundIds: ['refund'], obligationClosedConfirmed: true, unambiguous: true }];
test('S4 A14/A15/A72/A79: card is consumption, full real refund closes only explicit applicable obligation', () => {
  const s = state(10000n, 'card'), c = cardContext();
  const r = evaluate(s, c);
  assert.equal(r.effectiveMinor, 10000n); assert.equal(r.cardNetMinor, 0n); assert.equal(r.needsReview, true);
  assert.equal(r.evidenceMeaning, 'card_consumption_not_bank_settlement');
  const closed = transition(s, { kind: 'close_by_refund', proofs }, c, metadata);
  assert.equal(evaluate(closed, c).status, 'closed_by_refund');
  assert.equal(evaluate(closed, c).effectiveMinor, 10000n);
  assert.equal(closed.dueMinor, 10000n); assert.equal(closed.revisions[0].kind, 'close_by_refund');
  assert.equal(c.origins.length, 1); assert.equal(c.book.allocations.length, 1);
  assert.throws(() => transition(closed, { kind: 'reopen', dueMinor: null }, c, metadata), recurrenceError('CLOSURE_REQUIRES_REVIEW'));
  assert.throws(() => allocateRecurrenceEvidence(s, context([origin('fatura', 10000n, 'card_payment')]), [allocation('x', 'fatura')]), recurrenceError('EVIDENCE_INVALID'));
});
for (const [label, r, proof] of [
  ['partial', refund(2000n), proofs],
  ['correction not refund', { ...refund(), kind: 'correction' as const }, proofs],
  ['neutralized refund', { ...refund(), effective: false }, proofs],
  ['ambiguous', refund(), [{ ...proofs[0], unambiguous: false }]],
  ['still due', refund(), [{ ...proofs[0], obligationClosedConfirmed: false }]],
  ['wrong proof', refund(), [{ ...proofs[0], refundIds: ['outro'] }]],
] as const) {
  test(`S4 A73/A74/A75: ${label} never closes`, () => {
    assert.throws(() => transition(state(10000n, 'card'), { kind: 'close_by_refund', proofs: proof }, cardContext(r), metadata), recurrenceError('REFUND_PROOF_REQUIRED'));
  });
}
test('S4 A29/A38/A75: partial card allocation with refund cannot invent pro rata net', () => {
  const r = evaluate(state(4000n, 'card'), cardContext(refund(2000n), 4000n));
  assert.equal(r.effectiveMinor, 4000n); assert.equal(r.cardNetMinor, null); assert.equal(r.needsReview, true);
});
test('S4 A76/A77: corrected refund invalidates closure, earlier cutoff does not borrow future refund', () => {
  const s = transition(state(10000n, 'card'), { kind: 'close_by_refund', proofs }, cardContext(), metadata);
  assert.equal(evaluate(s, cardContext({ ...refund(), effective: false })).status, 'needs_review');
  const before = evaluate(s, { ...cardContext(), cutoff: '2027-11-07' });
  assert.equal(before.effectiveMinor, 10000n); assert.equal(before.cardNetMinor, 10000n);
  assert.equal(before.status, 'needs_review');
  assert.equal(evaluate(s, cardContext()).status, 'closed_by_refund');
});
test('S4 adversarial: malformed books and ambiguous projections fail, not partial totals', () => {
  assert.throws(() => validateEvidenceBook({ allocations: [allocation(), allocation()], releases: [] }), recurrenceError('DUPLICATE_ALLOCATION'));
  assert.throws(() => validateEvidenceBook({ allocations: [], releases: [{ allocationId: 'missing', reason: 'Teste' }] }), recurrenceError('UNKNOWN_ALLOCATION'));
  assert.throws(() => evaluate(state(), context([origin(), origin()], [allocation()])), recurrenceError('DUPLICATE_ORIGIN'));
  assert.throws(() => evaluate(state(), { ...context(), cutoff: '2027-11-11' }), recurrenceError('FUTURE_FINANCIAL_CUTOFF'));
  assert.throws(() => transition(state(), { kind: 'revise', dueMinor: 10n }, context(), { ...metadata, reason: '\uD800' }), recurrenceError('INVALID_TEXT'));
  assert.throws(() => evaluate(state(10000n, 'card'), cardContext({ ...refund(), purchaseOriginId: 'alheia' })), recurrenceError('INVALID_REFUND'));
  assert.throws(() => evaluate(state(), context([], [allocation()])), recurrenceError('INCOMPLETE_FINANCIAL_PROJECTION'));
});

test('S4 A11/A43: explicit excess acknowledgement belongs to exact current D/E/allocations', () => {
  const c = context([origin('fato', 11000n)], [allocation('a', 'fato', 11000n)]);
  const acknowledged = { ...c, excessAcknowledgement: { dueMinor: 10000n, effectiveMinor: 11000n, allocationIds: ['a'] } };
  assert.equal(evaluate(state(), acknowledged).status, 'attended');
  assert.equal(evaluate(state(), acknowledged).excessMinor, 1000n);
  assert.equal(evaluate(state(9000n), acknowledged).status, 'excess');
  const changed = { ...acknowledged, book: { allocations: [allocation('b', 'fato', 11000n)], releases: [] } };
  assert.equal(evaluate(state(), changed).status, 'excess');
});
test('S4 adversarial: missing evidence cannot prove E0 for waiver; contradictory history rejected', () => {
  assert.throws(() => transition(state(), { kind: 'waive', supplierWaiverConfirmed: true }, context([], [allocation()]), metadata), recurrenceError('INCOMPLETE_FINANCIAL_PROJECTION'));
  const revised = transition(state(), { kind: 'revise', dueMinor: 8000n }, context(), metadata);
  assert.throws(() => evaluate({ ...revised, dueMinor: 7000n }, context()), recurrenceError('INVALID_DUE_HISTORY'));
});
test('S4 A16/A76: corrected purchase after closure permits explicit descendant rebind, never automatic', () => {
  const closed = transition(state(10000n, 'card'), { kind: 'close_by_refund', proofs }, cardContext(), metadata);
  const c = { ...cardContext(), origins: [{ ...cardContext().origins[0], effective: false },
    { ...origin('substituta', 9000n, 'card_purchase'), predecessorIds: ['compra'] }] };
  assert.equal(evaluate(closed, c).effectiveMinor, 0n);
  const book = rebindRecurrenceEvidence(closed, c, 'cartao', allocation('nova', 'substituta', 9000n), 'Substituta explícita');
  assert.equal(evaluate(closed, { ...c, book }).effectiveMinor, 9000n);
  assert.equal(evaluate(closed, { ...c, book }).status, 'needs_review'); // old closure proof cannot migrate
});
test('S4 A25/A27: partial capacity revision replaces assignment, explicit release permits new owner', () => {
  const c = context([origin()], [allocation('parcial', 'fato', 4000n)]);
  const book = reviseRecurrenceAllocation(state(), c, 'parcial', allocation('revisada', 'fato', 7000n), 'Rever magnitude');
  assert.equal(evaluate(state(), { ...c, book }).effectiveMinor, 7000n);
  assert.equal(book.allocations.length, 2); assert.equal(book.releases.length, 1);
  const released = releaseRecurrenceEvidence(state(), { ...c, book }, ['revisada'], 'Liberar para outra intenção');
  const other = { ...state(), key: { ...key, ordinal: 1n } };
  const newOwner = allocateRecurrenceEvidence(other, { ...c, book: released }, [{ ...allocation('outra'), key: other.key }]);
  assert.equal(evaluate(other, { ...c, book: newOwner }).effectiveMinor, 10000n);
  assert.equal(evaluate(state(), { ...c, book: newOwner }).effectiveMinor, 0n);
});
test('S4 A09/A28: income only uses positive effective income origin, independent of expense', () => {
  const income = { ...state(), direction: 'income' as const };
  const c = context([origin('receita', 10000n, 'income')]);
  const book = allocateRecurrenceEvidence(income, c, [allocation('r', 'receita')]);
  assert.equal(evaluate(income, { ...c, book }).status, 'attended');
  assert.throws(() => allocateRecurrenceEvidence(income, context(), [allocation()]), recurrenceError('EVIDENCE_INVALID'));
});
test('S4 A03: variable estimate180 and actual210 preserve forecast while explicitly confirming due210', () => {
  const s = { ...state(null), forecast: { mode: 'estimated' as const, amountMinor: 18000n } };
  const c = context([origin('energia', 21000n)], [allocation('energia', 'energia', 21000n)]);
  assert.notEqual(evaluate(s, c).status, 'attended');
  const confirmed = transition(s, { kind: 'confirm', dueMinor: 21000n }, c, metadata);
  assert.equal(confirmed.forecast.amountMinor, 18000n);
  assert.equal(evaluate(confirmed, c).effectiveMinor, 21000n);
  assert.equal(evaluate(confirmed, c).status, 'attended');
});
test('S4 A29: real partial card refund and corrected amount preserve gross and separate net', () => {
  const s = state(10000n, 'card');
  const before = evaluate(s, cardContext(refund(2000n)));
  const corrected = evaluate(s, cardContext(refund(1000n)));
  assert.equal(before.effectiveMinor, 10000n); assert.equal(before.cardNetMinor, 8000n);
  assert.equal(corrected.effectiveMinor, 10000n); assert.equal(corrected.cardNetMinor, 9000n);
  assert.equal(before.needsReview, true); assert.equal(corrected.needsReview, true);
});
