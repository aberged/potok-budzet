import { describe, expect, it } from 'vitest';
import { emptySettings, type Account, type Settings } from './config';
import { balances, bucketSums, goalProgress, partyRows, planRows, planTotal, summarize, trend } from './summary';
import { emptyTx, type Tx } from './tx';

const account = (over: Partial<Account>): Account => ({ id: 'bank', name: 'Tekući', kind: 'bank', opening: 0, target: 0, due: null, archived: false, ...over });

const base = (): Settings => ({
  ...emptySettings(),
  features: { accounts: true, recurring: false, goals: true, parties: true, payee: false },
  categories: [
    { id: 'food', kind: 'expense', name: 'Hrana', archived: false },
    { id: 'home', kind: 'expense', name: 'Stanovanje', archived: false },
    { id: 'old', kind: 'expense', name: 'Staro', archived: true },
    { id: 'salary', kind: 'income', name: 'Plata', archived: false },
  ],
  accounts: [account({}), account({ id: 'goal', name: 'More', kind: 'goal', target: 20_000_000, due: '2027-06-30' })],
  parties: [
    { id: 'flat1', name: 'Stan 1', expected: 250_000, every: 'month', archived: false },
    { id: 'flat2', name: 'Stan 2', expected: 250_000, every: 'month', archived: false },
    { id: 'member', name: 'Ana', expected: 300_000, every: 'year', archived: false },
  ],
  plans: { '2026-12': { food: 4_000_000, home: 3_000_000, salary: 15_000_000 } },
});

const tx = (over: Partial<Tx>): Tx => ({ ...emptyTx('expense', '2026-12-05'), amount: 100_000, ...over });

const TXS: Tx[] = [
  tx({ category: 'food', amount: 2_500_000, account: 'bank' }),
  tx({ category: 'food', amount: 2_000_000, account: 'bank' }),
  tx({ category: 'home', amount: 1_000_000 }),
  tx({ category: null, amount: 300_000 }),
  tx({ category: 'deleted', amount: 200_000 }),
  tx({ kind: 'income', category: 'salary', amount: 14_000_000, account: 'bank' }),
  tx({ kind: 'income', category: 'salary', amount: 250_000, party: 'flat1' }),
  tx({ kind: 'transfer', amount: 2_000_000, account: 'bank', to: 'goal' }),
  tx({ category: 'food', amount: 9_999_999, void: true }),
];

describe('a period’s totals', () => {
  it('count income, spending and saving, and skip what was voided', () => {
    const s = summarize(TXS, base());
    expect(s.expense).toBe(6_000_000);
    expect(s.income).toBe(14_250_000);
    expect(s.balance).toBe(8_250_000);
    expect(s.saved).toBe(2_000_000);
    expect(s.count).toBe(8);
    expect(s.net.get('bank')).toBe(-4_500_000 + 14_000_000 - 2_000_000);
    expect(s.paid.get('flat1')).toBe(250_000);
  });

  it('set the plan against what was spent, biggest first, what has no category last', () => {
    const settings = base();
    const rows = planRows(settings, '2026-12', summarize(TXS, settings), 'expense');
    expect(rows.map((r) => [r.category?.id ?? null, r.actual, r.plan])).toEqual([
      ['food', 4_500_000, 4_000_000],
      ['home', 1_000_000, 3_000_000],
      [null, 500_000, 0],
    ]);
    expect(planTotal(settings, '2026-12', 'expense')).toBe(7_000_000);
    expect(planTotal(settings, '2027-01', 'expense')).toBe(0);
  });

  it('keep a project’s plan under one key', () => {
    const settings = { ...base(), period: { kind: 'project' as const, start: null, end: null }, plans: { project: { food: 100 } } };
    expect(planRows(settings, 'project', summarize([], settings), 'expense')[0]).toMatchObject({ plan: 100 });
  });
});

describe('balances and goals', () => {
  const buckets = [
    { value: 'bank', count: 3, fields: { flow: { sum: 7_500_000, avg: 0, min: 0, max: 0 } } },
    { value: 'goal', count: 1, fields: { tin: { sum: 2_000_000, avg: 0, min: 0, max: 0 } } },
    { value: null, count: 2, fields: { flow: { sum: -300_000, avg: 0, min: 0, max: 0 } } },
  ];

  it('add the opening, the flows on each account and the transfers into it', () => {
    const settings = base();
    settings.accounts[0].opening = 1_000_000;
    const result = balances(settings.accounts, bucketSums(buckets as never, 'flow'), bucketSums(buckets as never, 'tin'));
    expect(result.get('bank')).toBe(8_500_000);
    expect(result.get('goal')).toBe(2_000_000);
  });

  it('say what a goal still needs each month, in whole units', () => {
    const goal = base().accounts[1];
    const p = goalProgress(goal, 2_000_000, '2026-12-08');
    expect(p.left).toBe(18_000_000);
    expect(p.months).toBe(7);
    expect(p.perMonth).toBe(2_571_500);
    expect(p.reached).toBe(false);
    expect(goalProgress(goal, 25_000_000, '2026-12-08')).toMatchObject({ left: 0, reached: true, perMonth: null });
    expect(goalProgress(goal, 0, '2027-07-01').months).toBeNull();
  });
});

describe('parties', () => {
  it('owe a monthly amount each month and a yearly one only in a year', () => {
    const settings = base();
    const rows = partyRows(settings, summarize(TXS, settings), 1, 'month');
    expect(rows.map((r) => [r.party.id, r.expected, r.paid, r.owes])).toEqual([
      ['flat1', 250_000, 250_000, 0],
      ['flat2', 250_000, 0, 250_000],
      ['member', 0, 0, 0],
    ]);

    const year = { ...settings, period: { kind: 'year' as const, start: null, end: null } };
    expect(partyRows(year, summarize([], year), 12, 'year').map((r) => r.expected)).toEqual([3_000_000, 3_000_000, 300_000]);

    // A range of one month asks what a month asks: a yearly amount waits for its year.
    expect(partyRows(settings, summarize([], settings), 1, 'range').map((r) => r.expected)).toEqual([250_000, 250_000, 0]);
    expect(partyRows(settings, summarize([], settings), 3, 'range').map((r) => r.expected)).toEqual([750_000, 750_000, 300_000]);
  });
});

describe('trend', () => {
  it('fills every month asked for, with zero where Potok has nothing', () => {
    const buckets = [{ value: '2026-11', count: 2, fields: { inc: { sum: 500, avg: 0, min: 0, max: 0 }, exp: { sum: 300, avg: 0, min: 0, max: 0 } } }];
    expect(trend(['2026-10', '2026-11'], buckets as never)).toEqual([
      { month: '2026-10', income: 0, expense: 0 },
      { month: '2026-11', income: 500, expense: 300 },
    ]);
  });
});
