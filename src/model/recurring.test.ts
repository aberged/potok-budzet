import { describe, expect, it } from 'vitest';
import { emptySettings, type Recurring, type Settings } from './config';
import { confirmedTimes, confirmTx, dayIn, dueItems, nextTime, occursIn, recurringTotal } from './recurring';
import { emptyTx } from './tx';

const rec = (over: Partial<Recurring>): Recurring => ({
  id: 'rent',
  title: 'Kirija',
  kind: 'expense',
  amount: 4_500_000,
  category: 'home',
  account: 'bank',
  party: null,
  day: 31,
  every: 'month',
  from: '2026-10',
  until: null,
  remind: true,
  archived: false,
  ...over,
});

const settings = (items: Recurring[]): Settings => ({ ...emptySettings(), features: { ...emptySettings().features, recurring: true }, recurring: items });

describe('recurring items', () => {
  it('come every month, quarter or year from their first month, until their last', () => {
    expect(occursIn(rec({}), '2026-09')).toBe(false);
    expect(occursIn(rec({}), '2027-05')).toBe(true);
    expect(occursIn(rec({ every: 'quarter' }), '2027-01')).toBe(true);
    expect(occursIn(rec({ every: 'quarter' }), '2026-12')).toBe(false);
    expect(occursIn(rec({ every: 'year' }), '2027-10')).toBe(true);
    expect(occursIn(rec({ every: 'year' }), '2027-09')).toBe(false);
    expect(occursIn(rec({ until: '2026-11' }), '2026-12')).toBe(false);
  });

  it('fall on the last day of a shorter month', () => {
    expect(dayIn(rec({}), '2027-02')).toBe('2027-02-28');
    expect(dayIn(rec({}), '2028-02')).toBe('2028-02-29');
    expect(dayIn(rec({}), '2026-11')).toBe('2026-11-30');
    expect(dayIn(rec({ day: 5 }), '2026-11')).toBe('2026-11-05');
  });

  it('wait to be confirmed until a transaction confirms that time', () => {
    const s = settings([rec({ day: 5 }), rec({ id: 'salary', title: 'Plata', kind: 'income', day: 20 })]);
    const due = dueItems(s, ['2026-12'], new Set(), '2026-12-08', true);
    expect(due.map((d) => [d.rec.id, d.date, d.overdue])).toEqual([
      ['rent', '2026-12-05', true],
      ['salary', '2026-12-20', false],
    ]);

    const paid = { ...emptyTx('expense', '2026-12-06'), ...confirmTx(s.recurring[0], '2026-12') };
    expect(dueItems(s, ['2026-12'], confirmedTimes([paid]), '2026-12-08', true).map((d) => d.rec.id)).toEqual(['salary']);
    expect(confirmedTimes([{ ...paid, void: true }]).size).toBe(0);
  });

  it('in a year, wait only up to this month, and never when off or archived', () => {
    const s = settings([rec({ day: 1 })]);
    const months = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`);
    expect(dueItems(s, months, new Set(), '2026-11-15', false).map((d) => d.month)).toEqual(['2026-10', '2026-11']);
    expect(dueItems({ ...s, features: { ...s.features, recurring: false } }, months, new Set(), '2026-11-15', false)).toEqual([]);
    expect(dueItems(settings([rec({ archived: true })]), months, new Set(), '2026-11-15', false)).toEqual([]);
  });

  it('put the next unconfirmed time in the calendar', () => {
    const r = rec({ day: 5 });
    expect(nextTime(r, '2026-12-03', new Set())).toEqual({ month: '2026-12', date: '2026-12-05' });
    expect(nextTime(r, '2026-12-06', new Set())).toEqual({ month: '2027-01', date: '2027-01-05' });
    expect(nextTime(r, '2026-12-03', new Set(['rent:2026-12']))).toEqual({ month: '2027-01', date: '2027-01-05' });
    expect(nextTime(rec({ until: '2026-12', day: 5 }), '2026-12-06', new Set())).toBeNull();
    expect(nextTime(rec({ from: '2027-03', day: 5 }), '2026-12-06', new Set())).toEqual({ month: '2027-03', date: '2027-03-05' });
  });

  it('confirm into a transaction of their own and add up for the plan', () => {
    expect(confirmTx(rec({}), '2027-02')).toMatchObject({ kind: 'expense', amount: 4_500_000, date: '2027-02-28', rec: 'rent', due: '2027-02', category: 'home' });
    const s = settings([rec({}), rec({ id: 'b', every: 'quarter' })]);
    expect(recurringTotal(s, ['2026-10', '2026-11', '2026-12'], 'expense', 'home')).toBe(4_500_000 * 4);
    expect(recurringTotal(s, ['2026-10'], 'income', 'home')).toBe(0);
  });
});
