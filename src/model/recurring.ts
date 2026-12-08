// Recurring items: when each comes again, which of them wait to be confirmed
// in a period, and the next time for the group's calendar. A month shorter
// than the item's day takes its last day, so an item on the 31st falls on
// 28 February.

import { liveRecurring, type Recurring, type Settings } from './config';
import { monthOf, shiftMonth } from './period';
import type { Tx } from './tx';

const pad = (n: number) => String(n).padStart(2, '0');

const monthIndex = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return y * 12 + m - 1;
};

const STEP: Record<Recurring['every'], number> = { month: 1, quarter: 3, year: 12 };

/** Whether the item comes in `month`. */
export function occursIn(rec: Recurring, month: string): boolean {
  if (month < rec.from || (rec.until !== null && month > rec.until)) return false;
  return (monthIndex(month) - monthIndex(rec.from)) % STEP[rec.every] === 0;
}

/** The day it comes in `month`. */
export function dayIn(rec: Recurring, month: string): string {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${month}-${pad(Math.min(rec.day, last))}`;
}

/** "rec:month" for each time already confirmed by a transaction. */
export function confirmedTimes(txs: Tx[]): Set<string> {
  const times = new Set<string>();
  for (const tx of txs) if (tx.rec && tx.due && !tx.void) times.add(`${tx.rec}:${tx.due}`);
  return times;
}

export type Due = { rec: Recurring; month: string; date: string; overdue: boolean };

/**
 * The times of the period's months not confirmed yet, earliest first: all of
 * a month's when the period is a month, otherwise those up to this month, as
 * the later ones are not due.
 */
export function dueItems(settings: Settings, months: string[], confirmed: Set<string>, today: string, wholePeriod: boolean): Due[] {
  const now = monthOf(today);
  const due: Due[] = [];
  for (const rec of liveRecurring(settings)) {
    for (const month of months) {
      if (!wholePeriod && month > now) continue;
      if (!occursIn(rec, month) || confirmed.has(`${rec.id}:${month}`)) continue;
      const date = dayIn(rec, month);
      due.push({ rec, month, date, overdue: date < today });
    }
  }
  return due.sort((a, b) => a.date.localeCompare(b.date) || a.rec.title.localeCompare(b.rec.title));
}

/**
 * The next time to put in the calendar: the first on or after `from` that is
 * not confirmed, looking at most two years ahead; null when there is none.
 */
export function nextTime(rec: Recurring, from: string, confirmed: Set<string>): { month: string; date: string } | null {
  let month = monthOf(from) < rec.from ? rec.from : monthOf(from);
  for (let i = 0; i < 25; i++, month = shiftMonth(month, 1)) {
    if (rec.until !== null && month > rec.until) return null;
    if (!occursIn(rec, month)) continue;
    const date = dayIn(rec, month);
    if (date < from || confirmed.has(`${rec.id}:${month}`)) continue;
    return { month, date };
  }
  return null;
}

/** The key the app keeps the item's event under in the group's calendar. */
export const eventKey = (rec: Recurring) => `rec.${rec.id}`;

/** What a recurring item sets in a new transaction confirming one of its times. */
export function confirmTx(rec: Recurring, month: string): Partial<Tx> {
  return {
    kind: rec.kind,
    amount: rec.amount,
    date: dayIn(rec, month),
    category: rec.category,
    account: rec.account,
    party: rec.party,
    payee: rec.title,
    rec: rec.id,
    due: month,
  };
}

/** What each item would add to a period of `months`, for planning. */
export function recurringTotal(settings: Settings, months: string[], kind: Recurring['kind'], category: string): number {
  let total = 0;
  for (const rec of liveRecurring(settings)) {
    if (rec.kind !== kind || rec.category !== category) continue;
    for (const month of months) if (occursIn(rec, month)) total += rec.amount;
  }
  return total;
}
