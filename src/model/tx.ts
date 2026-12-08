// A transaction: one value of the collection `tx`. Besides what it is, each
// carries the numbers Potok sums in the database (`aggregateValues`), so the
// app never has to read every value to know a total:
//
// - `inc` and `exp`: the amount of an income or an expense;
// - `flow`: what it does to `account` (+ income, − expense, − transfer out);
// - `tin`: what a transfer puts into `to`;
// - `month` and `year`: what `match` narrows a period to.
//
// A voided transaction keeps what it was but none of the numbers, so no sum
// counts it: an author who is not an editor cannot delete their own value.

import type { PotokData } from '../potok';
import { isDay, isMonth } from './format';
import { isId } from './ids';
import { MAX_AMOUNT } from './money';
import { monthOf, yearOf } from './period';

export type TxKind = 'expense' | 'income' | 'transfer';
export const TX_KINDS: TxKind[] = ['expense', 'income', 'transfer'];

export type Tx = {
  kind: TxKind;
  /** Para, above zero. */
  amount: number;
  date: string;
  category: string | null;
  /** The account the money is on: paid from, received into, moved from. */
  account: string | null;
  /** Where a transfer moves the money to. */
  to: string | null;
  party: string | null;
  payee: string;
  note: string;
  /** The recurring item this confirms, and the month of the time it confirms. */
  rec: string | null;
  due: string | null;
  /** The key of the bank statement row it came from, to skip it the next time. */
  ik: string | null;
  void: boolean;
};

export function emptyTx(kind: TxKind, date: string): Tx {
  return { kind, amount: 0, date, category: null, account: null, to: null, party: null, payee: '', note: '', rec: null, due: null, ik: null, void: false };
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const ref = (value: unknown) => (isId(value) ? value : null);

/** A transaction from a value's data, or null for anything it cannot be. */
export function fromTxData(data: unknown): Tx | null {
  if (!data || typeof data !== 'object') return null;
  const raw = data as Record<string, unknown>;
  const kind = TX_KINDS.includes(raw.kind as TxKind) ? (raw.kind as TxKind) : null;
  const amount = raw.amount;
  if (!kind || typeof amount !== 'number' || !Number.isInteger(amount) || amount <= 0 || amount > MAX_AMOUNT) return null;
  if (!isDay(raw.date)) return null;
  const to = kind === 'transfer' ? ref(raw.to) : null;
  if (kind === 'transfer' && !to) return null;

  return {
    kind,
    amount,
    date: raw.date,
    category: kind === 'transfer' ? null : ref(raw.category),
    account: ref(raw.account),
    to,
    party: kind === 'transfer' ? null : ref(raw.party),
    payee: text(raw.payee, 120),
    note: text(raw.note, 500),
    rec: ref(raw.rec),
    due: ref(raw.rec) && isMonth(raw.due) ? raw.due : null,
    ik: typeof raw.ik === 'string' && /^[a-z0-9:#-]{1,40}$/.test(raw.ik) ? raw.ik : null,
    void: raw.void === true,
  };
}

export function toTxData(tx: Tx): PotokData {
  const data: PotokData = {
    v: 1,
    kind: tx.kind,
    amount: tx.amount,
    date: tx.date,
    month: monthOf(tx.date),
    year: yearOf(tx.date),
  };

  if (tx.void) data.void = true;
  else if (tx.kind === 'income') Object.assign(data, { inc: tx.amount, flow: tx.amount });
  else if (tx.kind === 'expense') Object.assign(data, { exp: tx.amount, flow: -tx.amount });
  else Object.assign(data, { flow: -tx.amount, tin: tx.amount });

  if (tx.kind !== 'transfer' && tx.category) data.category = tx.category;
  if (tx.account) data.account = tx.account;
  if (tx.kind === 'transfer' && tx.to) data.to = tx.to;
  if (tx.kind !== 'transfer' && tx.party) data.party = tx.party;
  if (tx.payee.trim()) data.payee = tx.payee.trim().slice(0, 120);
  if (tx.note.trim()) data.note = tx.note.trim().slice(0, 500);
  if (tx.rec) data.rec = tx.rec;
  if (tx.rec && tx.due) data.due = tx.due;
  if (tx.ik) data.ik = tx.ik;
  return data;
}

export type TxProblem = 'amount' | 'date' | 'to' | 'sameAccount';

/** What keeps a transaction from being saved. */
export function txProblems(tx: Tx): TxProblem[] {
  const problems: TxProblem[] = [];
  if (!(tx.amount > 0 && tx.amount <= MAX_AMOUNT)) problems.push('amount');
  if (!isDay(tx.date)) problems.push('date');
  if (tx.kind === 'transfer' && !tx.to) problems.push('to');
  if (tx.kind === 'transfer' && tx.to && tx.to === tx.account) problems.push('sameAccount');
  return problems;
}

/** The signed amount for a list: what came in is +, what went out is −, a transfer 0. */
export function signed(tx: Tx): number {
  if (tx.kind === 'income') return tx.amount;
  if (tx.kind === 'expense') return -tx.amount;
  return 0;
}
