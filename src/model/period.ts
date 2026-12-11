// The period the budget is planned and read in: a month (a household, a
// building, a small firm), a year (a club), the whole of a project, or any
// stretch of two days the header picks. A period has a key, which the plans
// are kept under and which transactions carry (`month`, `year`), as Potok
// matches values by what their data holds and has no ranges of dates.

import type { PotokData } from '../potok';
import { isDay, isMonth } from './format';

export type PeriodKind = 'month' | 'year' | 'project';
export const PERIOD_KINDS: PeriodKind[] = ['month', 'year', 'project'];

/** How the budget counts time; a project runs from `start` to `end` (days, either may be open). */
export type Period = { kind: PeriodKind; start: string | null; end: string | null };

/**
 * The period on screen: a month by its "YYYY-MM", a year by its "YYYY", the
 * whole of a project, or any stretch of two days picked in the header. The
 * settings keep the first three; a range is shown and kept in the address,
 * never saved to the config.
 */
export type ViewKind = PeriodKind | 'range';
export type ViewPeriod =
  | { kind: 'month'; month: string }
  | { kind: 'year'; year: string }
  | { kind: 'project'; start: string | null; end: string | null }
  | { kind: 'range'; start: string; end: string };

export const PROJECT_KEY = 'project';
/** What joins a range's first and last day in its key. */
export const RANGE_JOIN = '..';

const pad = (n: number) => String(n).padStart(2, '0');

export const monthOf = (day: string) => day.slice(0, 7);
export const yearOf = (day: string) => day.slice(0, 4);

/** The key of the period a day falls in. */
export function keyOf(kind: PeriodKind, day: string): string {
  if (kind === 'month') return monthOf(day);
  if (kind === 'year') return yearOf(day);
  return PROJECT_KEY;
}

/** The period a budget opens on: this month, this year, or the project's own days. */
export function defaultPeriod(period: Period, today: string): ViewPeriod {
  if (period.kind === 'month') return { kind: 'month', month: monthOf(today) };
  if (period.kind === 'year') return { kind: 'year', year: yearOf(today) };
  return { kind: 'project', start: period.start, end: period.end };
}

/** A project on screen runs over the settings' days; a page names only the kind. */
export function projectPeriod(period: Period): ViewPeriod {
  return { kind: 'project', start: period.start, end: period.end };
}

/** A view a page names, made to fit the budget: a project only where the budget is one. */
export function fitPeriod(period: Period, view: ViewPeriod, today: string): ViewPeriod {
  if (view.kind !== 'project') return view;
  return period.kind === 'project' ? projectPeriod(period) : defaultPeriod(period, today);
}

/** The key of the period on screen; a project's plan is kept under one key. */
export function keyOfPeriod(period: ViewPeriod): string {
  if (period.kind === 'month') return period.month;
  if (period.kind === 'year') return period.year;
  if (period.kind === 'project') return PROJECT_KEY;
  return rangeKey(period);
}

/** The key a range is kept under: "2026-01-15..2026-03-20". */
export function rangeKey(period: { start: string | null; end: string | null }): string {
  return `${period.start ?? ''}${RANGE_JOIN}${period.end ?? ''}`;
}

/** Whether `key` names a stretch of days, the first before the last. */
export function isRangeKey(key: string): boolean {
  const parts = key.split(RANGE_JOIN);
  if (parts.length !== 2) return false;
  const [start, end] = parts;
  return isDay(start) && isDay(end) && start <= end;
}

/** Whether two periods show the same stretch of time. */
export function samePeriod(a: ViewPeriod, b: ViewPeriod): boolean {
  if (a.kind !== b.kind || keyOfPeriod(a) !== keyOfPeriod(b)) return false;
  if (a.kind === 'project' && b.kind === 'project') return a.start === b.start && a.end === b.end;
  return true;
}

/** Whether `key` is a key of this kind of period. */
export function validKey(kind: PeriodKind, key: string): boolean {
  if (kind === 'month') return isMonth(key);
  if (kind === 'year') return /^\d{4}$/.test(key);
  return key === PROJECT_KEY;
}

/** Whether a plan may be kept under `key`: any month, year, project or range. */
export function validPlanKey(key: string): boolean {
  return isMonth(key) || /^\d{4}$/.test(key) || key === PROJECT_KEY || isRangeKey(key);
}

/** The month `by` months away from "YYYY-MM". */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const index = y * 12 + (m - 1) + by;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

/** The period one step before or after; a project and a range have only themselves. */
export function stepPeriod(period: ViewPeriod, by: number): ViewPeriod {
  if (period.kind === 'month') return { kind: 'month', month: shiftMonth(period.month, by) };
  if (period.kind === 'year') return { kind: 'year', year: String(Number(period.year) + by) };
  return period;
}

/** The key of the period before, for a plan to start from; null for a project or a range. */
export function previousKey(period: ViewPeriod): string | null {
  if (period.kind === 'month') return shiftMonth(period.month, -1);
  if (period.kind === 'year') return String(Number(period.year) - 1);
  return null;
}

/** What `listValues` and `aggregateValues` narrow a collection to; a range has no match of its own. */
export function matchFor(period: ViewPeriod): PotokData {
  if (period.kind === 'month') return { month: period.month };
  if (period.kind === 'year') return { year: period.year };
  return {};
}

/** Whether a transaction of `day` counts in the period. A project counts everything it holds. */
export function inPeriod(period: ViewPeriod, day: string): boolean {
  if (period.kind === 'month') return monthOf(day) === period.month;
  if (period.kind === 'year') return yearOf(day) === period.year;
  if (period.kind === 'project') return true;
  return day >= period.start && day <= period.end;
}

/** Months from `from` to `to`, both in, at most 120. */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  for (let month = from; month <= to && months.length < 120; month = shiftMonth(month, 1)) months.push(month);
  return months;
}

/**
 * The months a period spans, for a trend and for recurring items: a month is
 * itself, a year its twelve, a project or a range those from its start to its
 * end, or around today where a project has none.
 */
export function monthsOfPeriod(period: ViewPeriod, today: string): string[] {
  if (period.kind === 'month') return [period.month];
  if (period.kind === 'year') return Array.from({ length: 12 }, (_, i) => `${period.year}-${pad(i + 1)}`);
  const start = period.start && isDay(period.start) ? monthOf(period.start) : shiftMonth(monthOf(today), -11);
  const end = period.end && isDay(period.end) ? monthOf(period.end) : monthOf(today);
  return start <= end ? monthsBetween(start, end) : [monthOf(today)];
}

/** The first and last day of a period: a project's own dates, which may be open. */
export function bounds(period: ViewPeriod): { first: string | null; last: string | null } {
  if (period.kind === 'month') {
    const [y, m] = period.month.split('-').map(Number);
    return { first: `${period.month}-01`, last: `${period.month}-${pad(new Date(y, m, 0).getDate())}` };
  }
  if (period.kind === 'year') return { first: `${period.year}-01-01`, last: `${period.year}-12-31` };
  return { first: period.start, last: period.end };
}

/** A day inside the period for a new transaction: today when it falls there, else the period's last day. */
export function dayFor(period: ViewPeriod, today: string): string {
  if (inPeriod(period, today)) return today;
  const { first, last } = bounds(period);
  if (last && today > last) return last;
  if (first && today < first) return first;
  return today;
}
