import { describe, expect, it } from 'vitest';
import { emptyTx, fromTxData, signed, toTxData, txProblems, type Tx } from './tx';

const tx = (over: Partial<Tx>): Tx => ({ ...emptyTx('expense', '2026-12-08'), amount: 150_000, ...over });

describe('transactions', () => {
  it('carry the month and year Potok matches by, and the fields it sums', () => {
    expect(toTxData(tx({ category: 'food', account: 'cash' }))).toEqual({
      v: 1,
      kind: 'expense',
      amount: 150_000,
      date: '2026-12-08',
      month: '2026-12',
      year: '2026',
      exp: 150_000,
      flow: -150_000,
      category: 'food',
      account: 'cash',
    });
    expect(toTxData(tx({ kind: 'income' }))).toMatchObject({ inc: 150_000, flow: 150_000 });
    expect(toTxData(tx({ kind: 'transfer', account: 'bank', to: 'goal', category: 'food' }))).toMatchObject({
      flow: -150_000,
      tin: 150_000,
      to: 'goal',
    });
    expect(toTxData(tx({ kind: 'transfer', account: 'bank', to: 'goal', category: 'food' })).category).toBeUndefined();
  });

  it('count nowhere once voided', () => {
    const data = toTxData(tx({ void: true }));
    expect(data.void).toBe(true);
    for (const field of ['inc', 'exp', 'flow', 'tin']) expect(data[field]).toBeUndefined();
  });

  it('come back the same from their data', () => {
    const full = tx({ kind: 'income', category: 'salary', account: 'bank', party: 'flat1', payee: 'Firma', note: 'Decembar', rec: 'r1', due: '2026-12', ik: 'b:0a1b2c3d#2' });
    expect(fromTxData(toTxData(full))).toEqual(full);
    const transfer = tx({ kind: 'transfer', account: 'bank', to: 'goal' });
    expect(fromTxData(toTxData(transfer))).toEqual(transfer);
  });

  it('turn away data they cannot be', () => {
    expect(fromTxData(null)).toBeNull();
    expect(fromTxData({ kind: 'expense', amount: 0, date: '2026-12-08' })).toBeNull();
    expect(fromTxData({ kind: 'expense', amount: 1.5, date: '2026-12-08' })).toBeNull();
    expect(fromTxData({ kind: 'expense', amount: 100, date: '2026-02-30' })).toBeNull();
    expect(fromTxData({ kind: 'transfer', amount: 100, date: '2026-12-08' })).toBeNull();
    expect(fromTxData({ kind: 'gift', amount: 100, date: '2026-12-08' })).toBeNull();
    expect(fromTxData({ kind: 'expense', amount: 100, date: '2026-12-08', category: '<script>', ik: 'BAD KEY' })).toMatchObject({
      category: null,
      ik: null,
    });
  });

  it('say what keeps them from being saved', () => {
    expect(txProblems(tx({}))).toEqual([]);
    expect(txProblems(tx({ amount: 0, date: 'x' }))).toEqual(['amount', 'date']);
    expect(txProblems(tx({ kind: 'transfer' }))).toEqual(['to']);
    expect(txProblems(tx({ kind: 'transfer', account: 'a', to: 'a' }))).toEqual(['sameAccount']);
    expect([signed(tx({})), signed(tx({ kind: 'income' })), signed(tx({ kind: 'transfer', to: 'a' }))]).toEqual([-150_000, 150_000, 0]);
  });
});
