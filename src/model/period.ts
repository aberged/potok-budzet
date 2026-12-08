// The period the budget is planned and read in: a month (a household, a
// building, a small firm), a year (a club) or the whole of a project. A
// period has a key, which the plans are kept under and which transactions
// carry (`month`, `year`), as Potok matches values by what their data holds
// and has no ranges of dates.

import type { PotokData } from '../potok';
import { isDay, isMonth } from './format';

export type PeriodKind = 'month' | 'year' | 'project';
export const PERIOD_KINDS: PeriodKind[] = ['month', 'year', 'project'];

/** How the budget counts time; a project runs from `start` to `end` (days, either may be open). */
export type Period = { kind: PeriodKind; start: string | null; end: string | null };

export const PROJECT_KEY = 'project';

const pad = (n: number) => String(n).padStart(2, '0');

export const monthOf = (day: string) => day.slice(0, 7);
export const yearOf = (day: string) => day.slice(0, 4);

/** The key of the period a day falls in. */
export function keyOf(kind: PeriodKind, day: string): string {
  if (kind === 'month') return monthOf(day);
  if (kind === 'year') return yearOf(day);
  return PROJECT_KEY;
}

/** Whether `key` is a key of this kind of period. */
export function validKey(kind: PeriodKind, key: string): boolean {
  if (kind === 'month') return isMonth(key);
  if (kind === 'year') return /^\d{4}$/.test(key);
  return key === PROJECT_KEY;
}

/** The month `by` months away from "YYYY-MM". */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const index = y * 12 + (m - 1) + by;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

/** The period before or after; a project has only itself. */
export function shiftKey(kind: PeriodKind, key: string, by: number): string {
  if (kind === 'month') return shiftMonth(key, by);
  if (kind === 'year') return String(Number(key) + by);
  return key;
}

/** What `listValues` and `aggregateValues` narrow a collection to for the period. */
export function matchFor(kind: PeriodKind, key: string): PotokData {
  if (kind === 'month') return { month: key };
  if (kind === 'year') return { year: key };
  return {};
}

/** Whether a transaction of `day` counts in the period. A project counts everything it holds. */
export function inPeriod(kind: PeriodKind, key: string, day: string): boolean {
  if (kind === 'month') return monthOf(day) === key;
  if (kind === 'year') return yearOf(day) === key;
  return true;
}

/** Months from `from` to `to`, both in, at most 120. */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  for (let month = from; month <= to && months.length < 120; month = shiftMonth(month, 1)) months.push(month);
  return months;
}

/**
 * The months a period spans, for a trend and for recurring items: a month is
 * itself, a year its twelve, a project those from its start to its end, or
 * around today where it has none.
 */
export function monthsOfPeriod(period: Period, key: string, today: string): string[] {
  if (period.kind === 'month') return [key];
  if (period.kind === 'year') return Array.from({ length: 12 }, (_, i) => `${key}-${pad(i + 1)}`);
  const start = period.start && isDay(period.start) ? monthOf(period.start) : shiftMonth(monthOf(today), -11);
  const end = period.end && isDay(period.end) ? monthOf(period.end) : monthOf(today);
  return start <= end ? monthsBetween(start, end) : [monthOf(today)];
}

/** The first and last day of a period: a project's own dates, which may be open. */
export function bounds(period: Period, key: string): { first: string | null; last: string | null } {
  if (period.kind === 'month') {
    const [y, m] = key.split('-').map(Number);
    return { first: `${key}-01`, last: `${key}-${pad(new Date(y, m, 0).getDate())}` };
  }
  if (period.kind === 'year') return { first: `${key}-01-01`, last: `${key}-12-31` };
  return { first: period.start, last: period.end };
}

/** A day inside the period for a new transaction: today when it falls there, else the period's last day. */
export function dayFor(period: Period, key: string, today: string): string {
  if (inPeriod(period.kind, key, today)) return today;
  const { first, last } = bounds(period, key);
  if (last && today > last) return last;
  if (first && today < first) return first;
  return today;
}
