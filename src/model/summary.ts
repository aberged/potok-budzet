// What the numbers say: a period's totals from its transactions, the plan
// against what was spent, the balance of each account and goal from Potok's
// sums, and what each party has paid against what it owes.

import type { PotokAggregate } from '../potok';
import {
  goals,
  liveCategories,
  liveParties,
  planOf,
  type Account,
  type Category,
  type Kind,
  type Party,
  type Settings,
} from './config';
import { monthOf, type ViewKind } from './period';
import type { Tx } from './tx';

/** The key of transactions with no category. */
export const NONE = '';

export type CategoryTotal = { amount: number; count: number };

export type PeriodSummary = {
  income: number;
  expense: number;
  /** Income less expense. */
  balance: number;
  /** Put into the goals less taken out of them. */
  saved: number;
  income_by: Map<string, CategoryTotal>;
  expense_by: Map<string, CategoryTotal>;
  /** What each party paid in. */
  paid: Map<string, number>;
  /** What each account gained or lost in the period. */
  net: Map<string, number>;
  count: number;
};

function add(map: Map<string, number>, key: string, amount: number) {
  map.set(key, (map.get(key) ?? 0) + amount);
}

function addTotal(map: Map<string, CategoryTotal>, key: string, amount: number) {
  const total = map.get(key) ?? { amount: 0, count: 0 };
  map.set(key, { amount: total.amount + amount, count: total.count + 1 });
}

/** The period's totals; voided transactions count nowhere. */
export function summarize(txs: Tx[], settings: Settings): PeriodSummary {
  const summary: PeriodSummary = {
    income: 0,
    expense: 0,
    balance: 0,
    saved: 0,
    income_by: new Map(),
    expense_by: new Map(),
    paid: new Map(),
    net: new Map(),
    count: 0,
  };

  for (const tx of txs) {
    if (tx.void) continue;
    summary.count++;
    if (tx.kind === 'income') {
      summary.income += tx.amount;
      addTotal(summary.income_by, tx.category ?? NONE, tx.amount);
      if (tx.party) add(summary.paid, tx.party, tx.amount);
      if (tx.account) add(summary.net, tx.account, tx.amount);
    } else if (tx.kind === 'expense') {
      summary.expense += tx.amount;
      addTotal(summary.expense_by, tx.category ?? NONE, tx.amount);
      if (tx.account) add(summary.net, tx.account, -tx.amount);
    } else {
      if (tx.account) add(summary.net, tx.account, -tx.amount);
      if (tx.to) add(summary.net, tx.to, tx.amount);
    }
  }

  summary.balance = summary.income - summary.expense;
  const goalIds = new Set(goals(settings).map((g) => g.id));
  for (const [id, amount] of summary.net) if (goalIds.has(id)) summary.saved += amount;
  return summary;
}

export type PlanRow = {
  /** Null for what has no category. */
  category: Category | null;
  plan: number;
  actual: number;
  count: number;
};

/**
 * One row per category of `kind`: those in use, and any other that took money
 * in the period, with what has no category last. Ranked by what was spent,
 * then by the plan, so the biggest parts lead.
 */
export function planRows(settings: Settings, key: string, summary: PeriodSummary, kind: Kind): PlanRow[] {
  const totals = kind === 'income' ? summary.income_by : summary.expense_by;
  const rows: PlanRow[] = [];

  for (const category of settings.categories) {
    if (category.kind !== kind) continue;
    const total = totals.get(category.id);
    const plan = planOf(settings, key, category.id);
    if (category.archived && !total && plan === 0) continue;
    rows.push({ category, plan, actual: total?.amount ?? 0, count: total?.count ?? 0 });
  }

  // Money on a category since deleted counts with what has none.
  const known = new Set(settings.categories.map((c) => c.id));
  let loose = { amount: 0, count: 0 };
  for (const [id, total] of totals) {
    if (id === NONE || !known.has(id)) loose = { amount: loose.amount + total.amount, count: loose.count + total.count };
  }

  rows.sort((a, b) => b.actual - a.actual || b.plan - a.plan);
  if (loose.count > 0) rows.push({ category: null, plan: 0, actual: loose.amount, count: loose.count });
  return rows;
}

/** The sum of the plans of `kind` for the period. */
export function planTotal(settings: Settings, key: string, kind: Kind): number {
  return liveCategories(settings, kind).reduce((sum, c) => sum + planOf(settings, key, c.id), 0);
}

type Buckets = PotokAggregate['buckets'];

/** A field's sum per bucket value, in whole para. */
export function bucketSums(buckets: Buckets, field: string): Map<string, number> {
  const sums = new Map<string, number>();
  for (const bucket of buckets ?? []) {
    if (bucket.value === null) continue;
    const sum = bucket.fields[field]?.sum ?? 0;
    sums.set(bucket.value, Math.round(sum));
  }
  return sums;
}

/**
 * Each account's balance: what it opened with, plus every flow on it (Potok's
 * sum of `flow` by `account`), plus every transfer into it (the sum of `tin`
 * by `to`).
 */
export function balances(accounts: Account[], flows: Map<string, number>, transfersIn: Map<string, number>): Map<string, number> {
  const result = new Map<string, number>();
  for (const a of accounts) result.set(a.id, a.opening + (flows.get(a.id) ?? 0) + (transfersIn.get(a.id) ?? 0));
  return result;
}

const monthIndex = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return y * 12 + m - 1;
};

export type GoalProgress = {
  saved: number;
  target: number;
  /** What is still missing, 0 once reached. */
  left: number;
  /** Months until the due day's month, this one in; null without a day or once it passed. */
  months: number | null;
  /** What to put aside each month to make it. */
  perMonth: number | null;
  reached: boolean;
};

export function goalProgress(goal: Account, balance: number, today: string): GoalProgress {
  const left = Math.max(0, goal.target - balance);
  const months = goal.due && goal.due >= today ? monthIndex(monthOf(goal.due)) - monthIndex(monthOf(today)) + 1 : null;
  return {
    saved: balance,
    target: goal.target,
    left,
    months,
    perMonth: months && left > 0 ? Math.ceil(left / months / 100) * 100 : null,
    reached: goal.target > 0 && left === 0,
  };
}

export type PartyRow = { party: Party; expected: number; paid: number; owes: number };

/**
 * What each party is expected to pay in the period and what it paid: a
 * monthly amount once a month, once per month a year, a project or a range
 * spans; a yearly one in a year or once a year of a project or a longer range,
 * and not in a single month.
 */
export function partyRows(settings: Settings, summary: PeriodSummary, months: number, kind: ViewKind): PartyRow[] {
  const singleMonth = kind === 'month' || (kind === 'range' && months === 1);
  return liveParties(settings).map((party) => {
    let expected = 0;
    if (party.every === 'month') expected = party.expected * (singleMonth ? 1 : months);
    else if (!singleMonth) expected = party.expected * Math.max(1, Math.ceil(months / 12));
    const paid = summary.paid.get(party.id) ?? 0;
    return { party, expected, paid, owes: Math.max(0, expected - paid) };
  });
}

export type TrendPoint = { month: string; income: number; expense: number };

/** The months asked for, each with Potok's sums of `inc` and `exp` grouped by `month`. */
export function trend(months: string[], buckets: Buckets): TrendPoint[] {
  const income = bucketSums(buckets, 'inc');
  const expense = bucketSums(buckets, 'exp');
  return months.map((month) => ({ month, income: income.get(month) ?? 0, expense: expense.get(month) ?? 0 }));
}
