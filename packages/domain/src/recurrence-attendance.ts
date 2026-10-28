/** Explicit projections of financial facts. The future authorized adapter must resolve
 * canonical origins, signs, correction chains and S2 refunds; these types do not prove them. */
import { parseCivilDate, type ISODate } from './index.ts';
import {
  occurrenceIdentity, requireRecurrence, validateForecast, validateRecurrenceAmount,
  validateRecurrenceText, type Direction, type Forecast, type OccurrenceKey,
} from './recurrences.ts';

export interface FinancialRefund {
  readonly id: string;
  readonly purchaseOriginId: string;
  readonly amountMinor: bigint;
  readonly occurredOn: ISODate;
  readonly effective: boolean;
  readonly kind: 'refund' | 'correction';
}
export interface FinancialOrigin {
  /** Canonical asset line or managed purchase ID, NOT claim/FITID/receipt/alias. */
  readonly id: string;
  readonly spaceId: string;
  readonly kind: 'income' | 'expense' | 'card_purchase' | 'card_payment' | 'opening' | 'transfer' | 'compensation';
  readonly signedMinor: bigint;
  readonly occurredOn: ISODate;
  readonly effective: boolean;
  readonly invalidReason: string | null;
  readonly refunds: readonly FinancialRefund[];
  /** Explicit authorized-chain projection, never inferred by matching amount/date. */
  readonly predecessorIds: readonly string[];
}
export interface EvidenceAllocation {
  readonly id: string;
  readonly key: OccurrenceKey;
  readonly originId: string;
  readonly amountMinor: bigint;
}
export interface EvidenceRelease { readonly allocationId: string; readonly reason: string; }
export interface EvidenceBook {
  /** Complete occupation set in the supplied space, including other occurrences. */
  readonly allocations: readonly EvidenceAllocation[];
  readonly releases: readonly EvidenceRelease[];
}
export interface DueRevision {
  readonly before: bigint | null;
  readonly after: bigint | null;
  readonly kind: 'confirm' | 'revise' | 'rebate' | 'waive' | 'reopen' | 'close_by_refund';
  readonly reason: string;
  readonly actorId: string;
  readonly recordedAt: string;
  /** Explicit financial civil date, not the UTC date portion of recordedAt. */
  readonly recordedOn: ISODate;
}
export interface RefundClosureProof {
  readonly allocationId: string;
  readonly refundIds: readonly string[];
  readonly obligationClosedConfirmed: boolean;
  readonly unambiguous: boolean;
}
export interface AttendanceState {
  readonly key: OccurrenceKey;
  readonly direction: Direction;
  readonly medium: 'bank' | 'card';
  readonly forecast: Forecast;
  readonly dueMinor: bigint | null;
  readonly intent: 'active' | 'paused' | 'cancelled' | 'waived';
  readonly revisions: readonly DueRevision[];
  readonly closureProofs: readonly RefundClosureProof[];
}
export interface AttendanceContext {
  readonly financialDay: ISODate;
  readonly cutoff: ISODate;
  readonly origins: readonly FinancialOrigin[];
  readonly book: EvidenceBook;
  /** Explicit recognition for this exact in-memory amount/allocation set. It is
   * not a server snapshot token and must be revalidated by the future adapter. */
  readonly excessAcknowledgement?: Readonly<{
    dueMinor: bigint; effectiveMinor: bigint; allocationIds: readonly string[];
  }>;
}
export interface AttendanceResult {
  readonly effectiveMinor: bigint;
  readonly confirmedRemainingMinor: bigint | null;
  readonly estimatedRemainingMinor: bigint | null;
  readonly excessMinor: bigint | null;
  readonly cardNetMinor: bigint | null;
  readonly status: 'pending' | 'partial' | 'attended' | 'excess' | 'needs_review' | 'waived' | 'closed_by_refund';
  readonly evidenceMeaning: 'bank_movement' | 'card_consumption_not_bank_settlement';
  readonly needsReview: boolean;
  readonly reasons: readonly string[];
  readonly invalidAllocationIds: readonly string[];
  readonly laterRevisions: boolean;
}
const magnitude = (value: bigint): bigint => value < 0n ? -value : value;
const unique = (values: readonly string[]): boolean => new Set(values).size === values.length;
function validateOrigin(origin: FinancialOrigin): void {
  validateRecurrenceText(origin.id, 120); validateRecurrenceText(origin.spaceId, 120);
  requireRecurrence(['income', 'expense', 'card_purchase', 'card_payment', 'opening', 'transfer', 'compensation'].includes(origin.kind), 'INVALID_ORIGIN');
  requireRecurrence(typeof origin.signedMinor === 'bigint', 'INVALID_AMOUNT');
  validateRecurrenceAmount(magnitude(origin.signedMinor)); parseCivilDate(origin.occurredOn);
  requireRecurrence(typeof origin.effective === 'boolean' && unique(origin.refunds.map(r => r.id)), 'INVALID_ORIGIN');
  requireRecurrence(unique(origin.predecessorIds) && !origin.predecessorIds.includes(origin.id), 'INVALID_ORIGIN_CHAIN');
  requireRecurrence(origin.kind === 'card_purchase' || origin.refunds.length === 0, 'INVALID_REFUND');
  for (const r of origin.refunds) {
    validateRecurrenceText(r.id, 120); validateRecurrenceAmount(r.amountMinor); parseCivilDate(r.occurredOn);
    requireRecurrence(r.purchaseOriginId === origin.id && ['refund', 'correction'].includes(r.kind)
      && typeof r.effective === 'boolean', 'INVALID_REFUND');
  }
}
function compatible(state: AttendanceState, origin: FinancialOrigin): boolean {
  return origin.spaceId === state.key.spaceId && origin.effective && (
    state.medium === 'card' ? state.direction === 'expense' && origin.kind === 'card_purchase' && origin.signedMinor < 0n
      : state.direction === 'income' ? origin.kind === 'income' && origin.signedMinor > 0n
        : origin.kind === 'expense' && origin.signedMinor < 0n);
}
function validateState(state: AttendanceState): void {
  occurrenceIdentity(state.key); validateForecast(state.forecast);
  requireRecurrence(['income', 'expense'].includes(state.direction) && ['bank', 'card'].includes(state.medium)
    && (state.medium !== 'card' || state.direction === 'expense')
    && ['active', 'paused', 'cancelled', 'waived'].includes(state.intent), 'INVALID_STATE');
  if (state.dueMinor !== null) validateRecurrenceAmount(state.dueMinor);
  requireRecurrence(state.intent !== 'waived' || state.dueMinor === null, 'INVALID_WAIVER');
  for (const [index, event] of state.revisions.entries()) {
    validateRecurrenceText(event.actorId, 120); validateRecurrenceText(event.reason, 300);
    requireRecurrence(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(event.recordedAt)
      && Number.isFinite(Date.parse(event.recordedAt)), 'INVALID_RECORDED_AT');
    parseCivilDate(event.recordedAt.slice(0, 10));
    parseCivilDate(event.recordedOn);
    for (const amount of [event.before, event.after]) if (amount !== null) validateRecurrenceAmount(amount);
    requireRecurrence(['confirm', 'revise', 'rebate', 'waive', 'reopen', 'close_by_refund'].includes(event.kind)
      && (index === 0 || state.revisions[index - 1].after === event.before), 'INVALID_DUE_HISTORY');
  }
  requireRecurrence(state.revisions.length === 0 || state.revisions.at(-1)!.after === state.dueMinor, 'INVALID_DUE_HISTORY');
}
export function validateEvidenceBook(book: EvidenceBook): void {
  requireRecurrence(unique(book.allocations.map(a => a.id)) && unique(book.releases.map(r => r.allocationId)), 'DUPLICATE_ALLOCATION');
  const occupied = new Set<string>();
  for (const a of book.allocations) {
    occurrenceIdentity(a.key); validateRecurrenceText(a.id, 120); validateRecurrenceText(a.originId, 120);
    validateRecurrenceAmount(a.amountMinor);
    if (!book.releases.some(r => r.allocationId === a.id)) {
      const origin = JSON.stringify([a.key.spaceId, a.originId]);
      requireRecurrence(!occupied.has(origin), 'ORIGIN_OCCUPIED'); occupied.add(origin);
    }
  }
  for (const r of book.releases) {
    validateRecurrenceText(r.reason, 300);
    requireRecurrence(book.allocations.some(a => a.id === r.allocationId), 'UNKNOWN_ALLOCATION');
  }
}
function current(state: AttendanceState, book: EvidenceBook): readonly EvidenceAllocation[] {
  return book.allocations.filter(a => occurrenceIdentity(a.key) === occurrenceIdentity(state.key)
    && !book.releases.some(r => r.allocationId === a.id));
}
function validRefunds(origin: FinancialOrigin, cutoff: ISODate): readonly FinancialRefund[] {
  return origin.refunds.filter(r => r.effective && r.kind === 'refund' && r.occurredOn <= cutoff);
}
function closureValid(state: AttendanceState, context: AttendanceContext, allocations: readonly EvidenceAllocation[]): boolean {
  if (state.medium !== 'card' || allocations.length === 0 || allocations.length !== state.closureProofs.length
    || !unique(state.closureProofs.map(p => p.allocationId))) return false;
  return allocations.every(a => {
    const origin = context.origins.find(o => o.id === a.originId && o.spaceId === a.key.spaceId);
    const proof = state.closureProofs.find(p => p.allocationId === a.id);
    if (!origin || !compatible(state, origin) || origin.occurredOn > context.cutoff || !proof
      || proof.obligationClosedConfirmed !== true || proof.unambiguous !== true || !unique(proof.refundIds)) return false;
    const refunds = validRefunds(origin, context.cutoff);
    return a.amountMinor <= magnitude(origin.signedMinor)
      && refunds.reduce((sum, r) => sum + r.amountMinor, 0n) === magnitude(origin.signedMinor)
      && refunds.length === proof.refundIds.length && refunds.every(r => proof.refundIds.includes(r.id));
  });
}

/** Recomposition uses CURRENT D/effectiveness with facts through cutoff, not knowledge as of cutoff. */
export function evaluateRecurrenceAttendance(state: AttendanceState, context: AttendanceContext): AttendanceResult {
  validateState(state); validateEvidenceBook(context.book);
  parseCivilDate(context.financialDay); parseCivilDate(context.cutoff);
  requireRecurrence(context.cutoff <= context.financialDay, 'FUTURE_FINANCIAL_CUTOFF');
  requireRecurrence(unique(context.origins.map(o => JSON.stringify([o.spaceId, o.id]))), 'DUPLICATE_ORIGIN');
  for (const o of context.origins) validateOrigin(o);
  const allocations = current(state, context.book);
  let effectiveMinor = 0n, cardNetMinor: bigint | null = state.medium === 'card' ? 0n : null;
  const reasons = new Set<string>(), invalid: string[] = [];
  for (const a of allocations) {
    const origin = context.origins.find(o => o.id === a.originId && o.spaceId === a.key.spaceId);
    requireRecurrence(origin, 'INCOMPLETE_FINANCIAL_PROJECTION');
    if (!compatible(state, origin) || a.amountMinor > magnitude(origin.signedMinor)) {
      reasons.add('EVIDENCE_INVALID'); invalid.push(a.id); continue;
    }
    if (origin.occurredOn > context.cutoff) continue;
    effectiveMinor += a.amountMinor;
    if (state.medium === 'card') {
      const refund = validRefunds(origin, context.cutoff).reduce((sum, r) => sum + r.amountMinor, 0n);
      if (refund > magnitude(origin.signedMinor)) { reasons.add('REFUND_INVALID'); cardNetMinor = null; }
      else if (refund > 0n) {
        reasons.add('REFUND_REVIEW');
        if (a.amountMinor !== magnitude(origin.signedMinor)) cardNetMinor = null; // no invented pro rata
        else if (cardNetMinor !== null) cardNetMinor += a.amountMinor - refund;
      } else if (cardNetMinor !== null) cardNetMinor += a.amountMinor;
    }
  }
  const remaining = state.dueMinor === null ? null : state.dueMinor > effectiveMinor ? state.dueMinor - effectiveMinor : 0n;
  const excess = state.dueMinor === null ? null : effectiveMinor > state.dueMinor ? effectiveMinor - state.dueMinor : 0n;
  const estimated = state.dueMinor === null && state.forecast.amountMinor !== null
    ? state.forecast.amountMinor > effectiveMinor ? state.forecast.amountMinor - effectiveMinor : 0n : null;
  const closed = closureValid(state, context, allocations);
  if (closed) { reasons.delete('REFUND_REVIEW'); cardNetMinor = 0n; }
  else if (state.closureProofs.length) reasons.add('CLOSURE_PROOF_INVALID');
  if (state.intent === 'waived' && effectiveMinor > 0n) reasons.add('WAIVER_WITH_EVIDENCE');
  const acknowledgement = context.excessAcknowledgement;
  const excessAcknowledged = acknowledgement !== undefined && acknowledgement.dueMinor === state.dueMinor
    && acknowledgement.effectiveMinor === effectiveMinor && unique(acknowledgement.allocationIds)
    && acknowledgement.allocationIds.length === allocations.length
    && allocations.every(a => acknowledgement.allocationIds.includes(a.id));
  if (excess !== null && excess > 0n && !excessAcknowledged) reasons.add('EXCESS_REVIEW');
  const needsReview = reasons.size > 0;
  const status = needsReview ? (excess !== null && excess > 0n ? 'excess' : 'needs_review')
    : closed ? 'closed_by_refund' : state.intent === 'waived' ? 'waived'
      : state.intent !== 'active' ? 'pending' : state.dueMinor !== null && effectiveMinor >= state.dueMinor ? 'attended'
        : effectiveMinor > 0n ? 'partial' : 'pending';
  return { effectiveMinor, confirmedRemainingMinor: remaining, estimatedRemainingMinor: estimated,
    excessMinor: excess, cardNetMinor, status, needsReview, reasons: [...reasons].sort(), invalidAllocationIds: invalid,
    evidenceMeaning: state.medium === 'card' ? 'card_consumption_not_bank_settlement' : 'bank_movement',
    laterRevisions: state.revisions.some(r => r.recordedOn > context.cutoff) };
}

export type AttendanceCommand =
  | Readonly<{ kind: 'confirm' | 'revise' | 'rebate'; dueMinor: bigint; supplierReductionConfirmed?: boolean }>
  | Readonly<{ kind: 'waive'; supplierWaiverConfirmed: boolean }>
  | Readonly<{ kind: 'reopen'; dueMinor: bigint | null }>
  | Readonly<{ kind: 'close_by_refund'; proofs: readonly RefundClosureProof[] }>;
export interface RevisionMetadata {
  readonly reason: string; readonly actorId: string; readonly recordedAt: string; readonly recordedOn: ISODate;
}

/** Pure transition proposal; metadata is supplied, not authenticated. No replay/receipt/CAS emulation. */
export function transitionRecurrenceAttendance(state: AttendanceState, command: AttendanceCommand,
  context: AttendanceContext, metadata: RevisionMetadata): AttendanceState {
  const evaluated = evaluateRecurrenceAttendance(state, { ...context, cutoff: context.financialDay });
  validateRecurrenceText(metadata.reason, 300); validateRecurrenceText(metadata.actorId, 120);
  requireRecurrence(['confirm', 'revise', 'rebate', 'waive', 'reopen', 'close_by_refund'].includes(command.kind), 'INVALID_TRANSITION');
  requireRecurrence(!closureValid(state, { ...context, cutoff: context.financialDay }, current(state, context.book))
    || command.kind === 'close_by_refund', 'CLOSURE_REQUIRES_REVIEW');
  requireRecurrence(metadata.recordedOn === context.financialDay, 'REVIEW_DAY_CONFLICT');
  let next: AttendanceState;
  if (command.kind === 'close_by_refund') {
    requireRecurrence(state.intent === 'active', 'STATE_CONFLICT');
    next = { ...state, closureProofs: command.proofs, revisions: [...state.revisions,
      { ...metadata, before: state.dueMinor, after: state.dueMinor, kind: 'close_by_refund' }] };
    requireRecurrence(closureValid(next, { ...context, cutoff: context.financialDay }, current(state, context.book)), 'REFUND_PROOF_REQUIRED');
  } else {
    let dueMinor: bigint | null, intent = state.intent;
    switch (command.kind) {
      case 'confirm':
        requireRecurrence(state.intent === 'active' && state.dueMinor === null, 'STATE_CONFLICT');
        validateRecurrenceAmount(command.dueMinor); dueMinor = command.dueMinor; break;
      case 'revise': case 'rebate':
        requireRecurrence(state.intent === 'active' && state.dueMinor !== null, 'STATE_CONFLICT');
        validateRecurrenceAmount(command.dueMinor); dueMinor = command.dueMinor;
        if (command.kind === 'rebate') requireRecurrence(command.supplierReductionConfirmed === true
          && dueMinor < state.dueMinor, 'REDUCTION_CONFIRMATION_REQUIRED');
        break;
      case 'waive':
        requireRecurrence(state.intent === 'active' && command.supplierWaiverConfirmed === true
          && evaluated.effectiveMinor === 0n, 'WAIVER_NOT_ALLOWED');
        dueMinor = null; intent = 'waived'; break;
      case 'reopen':
        requireRecurrence(state.intent === 'waived', 'STATE_CONFLICT');
        if (command.dueMinor !== null) validateRecurrenceAmount(command.dueMinor);
        dueMinor = command.dueMinor; intent = 'active'; break;
    }
    next = { ...state, dueMinor, intent, revisions: [...state.revisions,
      { ...metadata, before: state.dueMinor, after: dueMinor, kind: command.kind }] };
  }
  validateState(next); return next;
}

/** Entire evidence set must be supplied. This proves only the in-memory proposal. */
export function allocateRecurrenceEvidence(state: AttendanceState, context: AttendanceContext,
  additions: readonly EvidenceAllocation[]): EvidenceBook {
  evaluateRecurrenceAttendance(state, context);
  requireRecurrence(state.intent === 'active'
    && !closureValid(state, { ...context, cutoff: context.financialDay }, current(state, context.book))
    && additions.length > 0, 'STATE_CONFLICT');
  requireRecurrence(unique(additions.map(a => a.originId)), 'DUPLICATE_ORIGIN');
  for (const a of additions) {
    requireRecurrence(occurrenceIdentity(a.key) === occurrenceIdentity(state.key), 'INVALID_SLOT');
    const origin = context.origins.find(o => o.id === a.originId && o.spaceId === state.key.spaceId);
    requireRecurrence(origin && compatible(state, origin) && origin.occurredOn <= context.financialDay, 'EVIDENCE_INVALID');
    requireRecurrence(a.amountMinor <= magnitude(origin.signedMinor), 'CAPACITY_EXCEEDED');
  }
  const next = { ...context.book, allocations: [...context.book.allocations, ...additions] };
  validateEvidenceBook(next); return next;
}
export function releaseRecurrenceEvidence(state: AttendanceState, context: AttendanceContext,
  allocationIds: readonly string[], reason: string): EvidenceBook {
  evaluateRecurrenceAttendance(state, context); validateRecurrenceText(reason, 300);
  requireRecurrence(allocationIds.length > 0 && unique(allocationIds), 'INVALID_RELEASE');
  const assigned = current(state, context.book);
  requireRecurrence(allocationIds.every(id => assigned.some(a => a.id === id)), 'ALLOCATION_NOT_CURRENT');
  return { ...context.book, releases: [...context.book.releases, ...allocationIds.map(allocationId => ({ allocationId, reason }))] };
}
/** Replacing the magnitude of the SAME origin is not an additional payment. */
export function reviseRecurrenceAllocation(state: AttendanceState, context: AttendanceContext,
  previousAllocationId: string, replacement: EvidenceAllocation, reason: string): EvidenceBook {
  const previous = current(state, context.book).find(a => a.id === previousAllocationId);
  requireRecurrence(previous && previous.originId === replacement.originId, 'ALLOCATION_ORIGIN_MISMATCH');
  const released = releaseRecurrenceEvidence(state, context, [previousAllocationId], reason);
  return allocateRecurrenceEvidence(state, { ...context, book: released }, [replacement]);
}
export function rebindRecurrenceEvidence(state: AttendanceState, context: AttendanceContext,
  previousAllocationId: string, replacement: EvidenceAllocation, reason: string): EvidenceBook {
  const previous = current(state, context.book).find(a => a.id === previousAllocationId);
  const origin = context.origins.find(o => o.id === replacement.originId && o.spaceId === state.key.spaceId);
  requireRecurrence(previous && origin && origin.id !== previous.originId
    && origin.predecessorIds.includes(previous.originId), 'REPLACEMENT_CHAIN_REQUIRED');
  const released = releaseRecurrenceEvidence(state, context, [previousAllocationId], reason);
  return allocateRecurrenceEvidence(state, { ...context, book: released }, [replacement]);
}
