/** S4A-T1: planning only. No clock, persistence, posting, authorization or locking. */
import { dateInMonth, parseCivilDate, toCivilDate, type ISODate } from './index.ts';

export const RECURRENCE_MAX_MINOR = 900_000_000_000_000n;
const MAX_ORDINAL = 9_223_372_036_854_775_807n;
const DAY = 86_400_000;
export type Direction = 'income' | 'expense';
export type RecurrenceNature = 'recurring_bill' | 'subscription';
export type Forecast = Readonly<{ mode: 'unknown'; amountMinor: null }
  | { mode: 'fixed' | 'estimated'; amountMinor: bigint }>;
export interface RecurrenceTerms {
  readonly name: string;
  readonly direction: Direction;
  readonly nature: RecurrenceNature;
  readonly medium: 'bank' | 'card';
  readonly resourceId: string | null;
  readonly categoryId: string | null;
  readonly forecast: Forecast;
}
export interface Schedule {
  readonly frequency: 'weekly' | 'monthly' | 'yearly';
  readonly anchorOn: ISODate;
  readonly startsOn: ISODate;
  readonly endsBefore: ISODate | null;
}
export interface OccurrenceKey {
  readonly spaceId: string;
  readonly seriesId: string;
  readonly segmentId: string;
  readonly ordinal: bigint;
}
export interface OrdinalRange { readonly from: bigint; readonly until: bigint; }
export interface RecurrenceSegment {
  readonly id: string;
  readonly schedule: Schedule;
  /** Current cut of FREE slots; original schedule is retained for protected slots. */
  readonly freeEndsBefore: ISODate | null;
  readonly pauses: readonly OrdinalRange[];
}
export interface TermsRange {
  readonly segmentId: string;
  readonly from: bigint;
  readonly until: bigint | null;
  readonly versionId: string;
}
export interface TermsVersion { readonly id: string; readonly terms: RecurrenceTerms; }
export interface ProtectedOccurrence {
  readonly key: OccurrenceKey;
  readonly nominalOn: ISODate;
  readonly adjustedOn: ISODate;
  readonly versionId: string;
  readonly terms: RecurrenceTerms;
  readonly intent: 'active' | 'paused' | 'cancelled' | 'waived';
}
export interface RecurrenceSeries {
  readonly spaceId: string;
  readonly id: string;
  readonly direction: Direction;
  readonly lifecycle: 'active' | 'cancelled';
  readonly segments: readonly RecurrenceSegment[];
  readonly versions: readonly TermsVersion[];
  readonly ranges: readonly TermsRange[];
  readonly protected: readonly ProtectedOccurrence[];
}
export interface CalendarOccurrence extends ProtectedOccurrence { readonly protected: boolean; }
export interface CalendarRange { readonly from: ISODate; readonly to: ISODate; }

export class RecurrenceError extends Error {
  readonly code: string;
  constructor(code: string) { super(code); this.name = 'RecurrenceError'; this.code = code; }
}
export function requireRecurrence(condition: unknown, code: string): asserts condition {
  if (!condition) throw new RecurrenceError(code);
}
export function validateRecurrenceText(value: string, max: number): void {
  requireRecurrence(typeof value === 'string' && value.replace(/^ +| +$/g, '').length > 0
    && [...value].length <= max && !value.includes('\0') && !/[\uD800-\uDFFF]/u.test(value), 'INVALID_TEXT');
}
export function validateRecurrenceAmount(value: bigint, allowZero = false): void {
  requireRecurrence(typeof value === 'bigint' && value >= (allowZero ? 0n : 1n)
    && value <= RECURRENCE_MAX_MINOR, 'INVALID_AMOUNT');
}
function ordinal(value: bigint): void {
  requireRecurrence(typeof value === 'bigint' && value >= 0n && value <= MAX_ORDINAL, 'INVALID_ORDINAL');
}
export function validateForecast(value: Forecast): void {
  requireRecurrence(value && ['unknown', 'fixed', 'estimated'].includes(value.mode), 'INVALID_FORECAST');
  if (value.mode === 'unknown') requireRecurrence(value.amountMinor === null, 'INVALID_FORECAST');
  else validateRecurrenceAmount(value.amountMinor, true);
}
export function validateRecurrenceTerms(terms: RecurrenceTerms): void {
  validateRecurrenceText(terms.name, 100);
  requireRecurrence(['income', 'expense'].includes(terms.direction)
    && ['recurring_bill', 'subscription'].includes(terms.nature)
    && ['bank', 'card'].includes(terms.medium), 'INVALID_TERMS');
  requireRecurrence(terms.medium !== 'card' || terms.direction === 'expense', 'INVALID_TERMS');
  for (const id of [terms.resourceId, terms.categoryId]) if (id !== null) validateRecurrenceText(id, 120);
  validateForecast(terms.forecast);
}
export function occurrenceIdentity(key: OccurrenceKey): string {
  for (const id of [key.spaceId, key.seriesId, key.segmentId]) validateRecurrenceText(id, 120);
  ordinal(key.ordinal);
  // Tuple serialization, never ambiguous concatenation or date/value identity.
  return JSON.stringify([key.spaceId, key.seriesId, key.segmentId, key.ordinal.toString()]);
}
function monthIndex(date: Date): number { return date.getUTCFullYear() * 12 + date.getUTCMonth(); }
function grid(schedule: Schedule, offset: number): ISODate | null {
  const anchor = parseCivilDate(schedule.anchorOn);
  if (schedule.frequency === 'weekly') {
    const value = anchor.getTime() + offset * 7 * DAY;
    if (value < Date.UTC(1900, 0, 1) || value > Date.UTC(9999, 11, 31)) return null;
    return toCivilDate(new Date(value));
  }
  const target = schedule.frequency === 'monthly' ? monthIndex(anchor) + offset
    : (anchor.getUTCFullYear() + offset) * 12 + anchor.getUTCMonth();
  const year = Math.floor(target / 12), month = target - year * 12 + 1;
  if (year < 1900 || year > 9999) return null;
  return dateInMonth(year, month, anchor.getUTCDate());
}
function firstOffset(schedule: Schedule, date: ISODate): number {
  const anchor = parseCivilDate(schedule.anchorOn), start = parseCivilDate(date);
  if (schedule.frequency === 'weekly') return Math.ceil((start.getTime() - anchor.getTime()) / (7 * DAY));
  let offset = schedule.frequency === 'monthly' ? monthIndex(start) - monthIndex(anchor)
    : start.getUTCFullYear() - anchor.getUTCFullYear();
  const candidate = grid(schedule, offset);
  if (candidate !== null && candidate < date) offset++;
  return offset;
}
export function validateSchedule(schedule: Schedule): void {
  requireRecurrence(['weekly', 'monthly', 'yearly'].includes(schedule.frequency), 'INVALID_FREQUENCY');
  parseCivilDate(schedule.anchorOn); parseCivilDate(schedule.startsOn);
  if (schedule.endsBefore !== null) {
    parseCivilDate(schedule.endsBefore);
    requireRecurrence(schedule.endsBefore > schedule.startsOn, 'INVALID_SCHEDULE_RANGE');
  }
}
/** null means the ordinal has exhausted the original civil/nominal domain. */
export function recurrenceNominalOn(schedule: Schedule, index: bigint): ISODate | null {
  validateSchedule(schedule); ordinal(index);
  const anchor = parseCivilDate(schedule.anchorOn), first = firstOffset(schedule, schedule.startsOn);
  const last = schedule.frequency === 'weekly' ? Math.floor((Date.UTC(9999, 11, 31) - anchor.getTime()) / (7 * DAY))
    : schedule.frequency === 'monthly' ? 9999 * 12 + 11 - monthIndex(anchor) : 9999 - anchor.getUTCFullYear();
  if (index > BigInt(last - first)) return null;
  const value = grid(schedule, first + Number(index));
  return value !== null && (schedule.endsBefore === null || value < schedule.endsBefore) ? value : null;
}
function daysAfter(date: ISODate, days: number): ISODate {
  return toCivilDate(new Date(parseCivilDate(date).getTime() + days * DAY));
}
function monthsAfter(date: ISODate, months: number): ISODate {
  const d = parseCivilDate(date), target = monthIndex(d) + months;
  return dateInMonth(Math.floor(target / 12), target % 12 + 1, d.getUTCDate());
}
export function recurrenceQueryRange(financialDay: ISODate, range?: CalendarRange): CalendarRange {
  parseCivilDate(financialDay);
  const result = range ?? { from: financialDay, to: daysAfter(financialDay, 90) };
  parseCivilDate(result.from); parseCivilDate(result.to);
  // At the civil ceiling there is no representable date beyond 9999-12-31.
  const lastAllowed = result.from.slice(0, 4) === '9999' ? '9999-12-31' : monthsAfter(result.from, 12);
  requireRecurrence(result.from < result.to && result.to <= lastAllowed, 'INVALID_QUERY_RANGE');
  return { ...result };
}
function unique(values: readonly string[]): boolean { return new Set(values).size === values.length; }
function compareText(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0; }
function contains(range: OrdinalRange, n: bigint): boolean { return range.from <= n && n < range.until; }

export function validateRecurrenceSeries(series: RecurrenceSeries): void {
  validateRecurrenceText(series.spaceId, 120); validateRecurrenceText(series.id, 120);
  requireRecurrence(['income', 'expense'].includes(series.direction), 'INVALID_DIRECTION');
  requireRecurrence(['active', 'cancelled'].includes(series.lifecycle), 'INVALID_LIFECYCLE');
  requireRecurrence(series.segments.length > 0 && series.versions.length > 0
    && unique(series.segments.map(s => s.id)) && unique(series.versions.map(v => v.id)), 'DUPLICATE_OR_MISSING_ID');
  for (const v of series.versions) {
    validateRecurrenceText(v.id, 120); validateRecurrenceTerms(v.terms);
    requireRecurrence(v.terms.direction === series.direction, 'DIRECTION_IMMUTABLE');
  }
  const segments = [...series.segments].sort((a, b) => compareText(a.schedule.startsOn, b.schedule.startsOn));
  for (const [i, s] of segments.entries()) {
    validateRecurrenceText(s.id, 120); validateSchedule(s.schedule);
    requireRecurrence(series.lifecycle !== 'cancelled' || s.freeEndsBefore !== null, 'INVALID_CANCELLED_SERIES');
    if (s.freeEndsBefore !== null) {
      parseCivilDate(s.freeEndsBefore);
      requireRecurrence(s.freeEndsBefore >= s.schedule.startsOn
        && (s.schedule.endsBefore === null || s.freeEndsBefore <= s.schedule.endsBefore), 'INVALID_FREE_CUT');
    }
    if (i) {
      const prior = segments[i - 1];
      const end = prior.freeEndsBefore ?? prior.schedule.endsBefore;
      requireRecurrence(end !== null && end <= s.schedule.startsOn, 'OVERLAPPING_SEGMENTS');
    }
    for (const p of s.pauses) {
      ordinal(p.from); ordinal(p.until);
      requireRecurrence(p.until > p.from && recurrenceNominalOn(s.schedule, p.until - 1n) !== null, 'INVALID_PAUSE');
    }
    const ranges = series.ranges.filter(r => r.segmentId === s.id).sort((a, b) => a.from < b.from ? -1 : 1);
    requireRecurrence(ranges.length > 0 && ranges[0].from === 0n, 'TERMS_COVERAGE');
    for (const [j, r] of ranges.entries()) {
      ordinal(r.from); if (r.until !== null) ordinal(r.until);
      requireRecurrence(series.versions.some(v => v.id === r.versionId)
        && (r.until === null || r.until > r.from)
        && (j === ranges.length - 1 ? r.until === null : r.until === ranges[j + 1].from), 'TERMS_COVERAGE');
    }
  }
  requireRecurrence(series.ranges.every(r => series.segments.some(s => s.id === r.segmentId)), 'UNKNOWN_SEGMENT');
  requireRecurrence(unique(series.protected.map(p => occurrenceIdentity(p.key))), 'DUPLICATE_SLOT');
  for (const p of series.protected) {
    const segment = series.segments.find(s => s.id === p.key.segmentId);
    requireRecurrence(p.key.spaceId === series.spaceId && p.key.seriesId === series.id && segment, 'INVALID_SLOT');
    requireRecurrence(recurrenceNominalOn(segment.schedule, p.key.ordinal) === p.nominalOn, 'INVALID_SLOT');
    parseCivilDate(p.adjustedOn); validateRecurrenceTerms(p.terms);
    const version = series.versions.find(v => v.id === p.versionId);
    requireRecurrence(version && version.terms.direction === p.terms.direction
      && version.terms.nature === p.terms.nature && p.terms.direction === series.direction
      && ['active', 'paused', 'cancelled', 'waived'].includes(p.intent), 'INVALID_PROTECTED_TERMS');
  }
}
/** Complete in-memory interval, never a database snapshot or an external-overdue proof. */
export function expandRecurrenceCalendar(series: RecurrenceSeries, range: CalendarRange): readonly CalendarOccurrence[] {
  recurrenceQueryRange(range.from, range); validateRecurrenceSeries(series);
  const protectedByKey = new Map(series.protected.map(p => [occurrenceIdentity(p.key), p]));
  const result: CalendarOccurrence[] = [];
  for (const segment of series.segments) {
    const schedule = segment.schedule;
    const start = firstOffset(schedule, schedule.startsOn);
    const first = Math.max(0, firstOffset(schedule, range.from) - start);
    for (let n = first; ; n++) {
      const nominalOn = recurrenceNominalOn(schedule, BigInt(n));
      if (nominalOn === null || nominalOn >= range.to
        || (segment.freeEndsBefore !== null && nominalOn >= segment.freeEndsBefore)) break;
      const key = { spaceId: series.spaceId, seriesId: series.id, segmentId: segment.id, ordinal: BigInt(n) };
      if (protectedByKey.has(occurrenceIdentity(key))) continue;
      const r = series.ranges.find(r => r.segmentId === segment.id && r.from <= key.ordinal
        && (r.until === null || key.ordinal < r.until))!;
      const terms = series.versions.find(v => v.id === r.versionId)!.terms;
      result.push({ key, nominalOn, adjustedOn: nominalOn, versionId: r.versionId, terms,
        intent: segment.pauses.some(p => contains(p, key.ordinal)) ? 'paused' : 'active', protected: false });
    }
  }
  for (const p of series.protected) if (p.adjustedOn >= range.from && p.adjustedOn < range.to) result.push({ ...p, protected: true });
  return result.sort((a, b) => compareText(a.adjustedOn, b.adjustedOn)
    || compareText(a.key.seriesId, b.key.seriesId) || compareText(a.key.segmentId, b.key.segmentId)
    || (a.key.ordinal < b.key.ordinal ? -1 : a.key.ordinal > b.key.ordinal ? 1 : 0));
}

/** Pure prospective plan. Explicit interval avoids silently overwriting later scheduled terms. */
export function reviseRecurrenceTerms(series: RecurrenceSeries, segmentId: string, from: bigint,
  until: bigint | null, version: TermsVersion, financialDay: ISODate): RecurrenceSeries {
  validateRecurrenceSeries(series); parseCivilDate(financialDay); ordinal(from);
  requireRecurrence(series.lifecycle === 'active', 'SERIES_CANCELLED');
  const segment = series.segments.find(s => s.id === segmentId);
  requireRecurrence(segment && !series.versions.some(v => v.id === version.id), 'INVALID_VERSION');
  const date = recurrenceNominalOn(segment.schedule, from);
  requireRecurrence(date && date >= financialDay
    && (segment.freeEndsBefore === null || date < segment.freeEndsBefore), 'NON_PROSPECTIVE_CHANGE');
  validateRecurrenceTerms(version.terms);
  requireRecurrence(version.terms.direction === series.direction, 'DIRECTION_IMMUTABLE');
  if (until !== null) { ordinal(until); requireRecurrence(until > from, 'INVALID_TERMS_RANGE'); }
  const ranges: TermsRange[] = [];
  for (const r of series.ranges) {
    if (r.segmentId !== segmentId || (r.until !== null && r.until <= from) || (until !== null && r.from >= until)) ranges.push(r);
    else {
      if (r.from < from) ranges.push({ ...r, until: from });
      if (until !== null && (r.until === null || r.until > until)) ranges.push({ ...r, from: until });
    }
  }
  ranges.push({ segmentId, from, until, versionId: version.id });
  const next = { ...series, versions: [...series.versions, version], ranges };
  validateRecurrenceSeries(next); return next;
}

export function replaceRecurrenceSchedule(series: RecurrenceSeries, segmentId: string, cutoff: ISODate,
  nextSegment: RecurrenceSegment, baseVersionId: string, financialDay: ISODate): RecurrenceSeries {
  validateRecurrenceSeries(series); parseCivilDate(cutoff); parseCivilDate(financialDay); validateSchedule(nextSegment.schedule);
  requireRecurrence(series.lifecycle === 'active', 'SERIES_CANCELLED');
  const previous = series.segments.find(s => s.id === segmentId);
  requireRecurrence(previous && cutoff >= financialDay && cutoff >= previous.schedule.startsOn
    && nextSegment.schedule.startsOn >= cutoff && !series.segments.some(s => s.id === nextSegment.id), 'INVALID_SEGMENT_CHANGE');
  const previousEnd = previous.freeEndsBefore ?? previous.schedule.endsBefore;
  requireRecurrence((previousEnd === null || cutoff <= previousEnd)
    && (previous.schedule.frequency !== nextSegment.schedule.frequency
      || previous.schedule.anchorOn !== nextSegment.schedule.anchorOn), 'INVALID_SEGMENT_CHANGE');
  requireRecurrence(!series.protected.some(p => p.key.segmentId === segmentId && p.nominalOn >= cutoff), 'PROTECTED_SEGMENT_TAIL');
  // Caller selects the applicable existing version, never new Terms through a calendar command.
  const offset = BigInt(Math.max(0, firstOffset(previous.schedule, cutoff) - firstOffset(previous.schedule, previous.schedule.startsOn)));
  const applicable = series.ranges.find(r => r.segmentId === segmentId && r.from <= offset && (r.until === null || offset < r.until));
  requireRecurrence(applicable?.versionId === baseVersionId, 'BASE_VERSION_CONFLICT');
  requireRecurrence(nextSegment.freeEndsBefore === null && nextSegment.pauses.length === 0, 'INVALID_SEGMENT_CHANGE');
  const next = { ...series, segments: [...series.segments.map(s => s.id === segmentId ? { ...s, freeEndsBefore: cutoff } : s), nextSegment],
    ranges: [...series.ranges, { segmentId: nextSegment.id, from: 0n, until: null, versionId: baseVersionId }] };
  validateRecurrenceSeries(next); return next;
}

export function setRecurrencePause(series: RecurrenceSeries, segmentId: string, range: OrdinalRange,
  action: 'pause' | 'resume', financialDay: ISODate): RecurrenceSeries {
  validateRecurrenceSeries(series); parseCivilDate(financialDay); ordinal(range.from); ordinal(range.until);
  requireRecurrence(series.lifecycle === 'active', 'SERIES_CANCELLED');
  const segment = series.segments.find(s => s.id === segmentId);
  requireRecurrence(segment && range.until > range.from && ['pause', 'resume'].includes(action), 'INVALID_PAUSE');
  const date = recurrenceNominalOn(segment.schedule, range.from);
  requireRecurrence(date && date >= financialDay
    && (segment.freeEndsBefore === null || date < segment.freeEndsBefore)
    && recurrenceNominalOn(segment.schedule, range.until - 1n) !== null, 'NON_PROSPECTIVE_CHANGE');
  let pauses: OrdinalRange[];
  if (action === 'pause') pauses = [...segment.pauses, range];
  else pauses = segment.pauses.flatMap(p => p.until <= range.from || p.from >= range.until ? [p]
    : [...(p.from < range.from ? [{ from: p.from, until: range.from }] : []), ...(p.until > range.until ? [{ from: range.until, until: p.until }] : [])]);
  pauses.sort((a, b) => a.from < b.from ? -1 : 1);
  const merged: OrdinalRange[] = [];
  for (const p of pauses) {
    const last = merged.at(-1);
    if (last && p.from <= last.until) merged[merged.length - 1] = { from: last.from, until: p.until > last.until ? p.until : last.until };
    else merged.push(p);
  }
  return { ...series, segments: series.segments.map(s => s.id === segmentId ? { ...s, pauses: merged } : s) };
}
export function cancelRecurrenceSeries(series: RecurrenceSeries, cutoff: ISODate, financialDay: ISODate): RecurrenceSeries {
  validateRecurrenceSeries(series); parseCivilDate(cutoff); parseCivilDate(financialDay);
  requireRecurrence(cutoff >= financialDay, 'NON_PROSPECTIVE_CHANGE');
  const next: RecurrenceSeries = { ...series, lifecycle: 'cancelled', segments: series.segments.map(s => {
    const cut = cutoff < s.schedule.startsOn ? s.schedule.startsOn : cutoff;
    const end = s.freeEndsBefore ?? s.schedule.endsBefore;
    return { ...s, freeEndsBefore: end !== null && end < cut ? end : cut };
  }) };
  validateRecurrenceSeries(next); return next;
}

export type OccurrenceOverride = Partial<Pick<RecurrenceTerms, 'name' | 'medium' | 'resourceId' | 'categoryId' | 'forecast'>>;
export function overrideOccurrenceTerms(terms: RecurrenceTerms, override: OccurrenceOverride): RecurrenceTerms {
  requireRecurrence(Object.keys(override).every(k => ['name', 'medium', 'resourceId', 'categoryId', 'forecast'].includes(k)), 'INVALID_OVERRIDE');
  const next = { ...terms, ...override }; validateRecurrenceTerms(next); return next;
}
export function rescheduleRecurrenceOccurrence(occurrence: ProtectedOccurrence, adjustedOn: ISODate,
  financialDay: ISODate): ProtectedOccurrence {
  parseCivilDate(adjustedOn); parseCivilDate(financialDay);
  requireRecurrence(adjustedOn >= financialDay, 'INVALID_RESCHEDULE_DATE');
  return { ...occurrence, adjustedOn };
}
export function recurrenceConfigurationPending(terms: RecurrenceTerms, resourceArchived: boolean): boolean {
  validateRecurrenceTerms(terms);
  return terms.resourceId !== null && resourceArchived;
}
