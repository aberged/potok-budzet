import { describe, expect, it } from 'vitest';
import { bounds, dayFor, inPeriod, keyOf, matchFor, monthsOfPeriod, shiftKey, shiftMonth, validKey } from './period';

describe('periods', () => {
  it('keys a day by the kind of period', () => {
    expect(keyOf('month', '2026-12-08')).toBe('2026-12');
    expect(keyOf('year', '2026-12-08')).toBe('2026');
    expect(keyOf('project', '2026-12-08')).toBe('project');
    expect(validKey('month', '2026-13')).toBe(false);
    expect(validKey('year', '2026')).toBe(true);
  });

  it('moves across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-03', -15)).toBe('2024-12');
    expect(shiftKey('year', '2026', -1)).toBe('2025');
    expect(shiftKey('project', 'project', 1)).toBe('project');
  });

  it('narrows the collection by what each transaction carries', () => {
    expect(matchFor('month', '2026-12')).toEqual({ month: '2026-12' });
    expect(matchFor('year', '2026')).toEqual({ year: '2026' });
    expect(matchFor('project', 'project')).toEqual({});
    expect(inPeriod('month', '2026-12', '2026-11-30')).toBe(false);
    expect(inPeriod('project', 'project', '2020-01-01')).toBe(true);
  });

  it('spans the months of a period', () => {
    expect(monthsOfPeriod({ kind: 'month', start: null, end: null }, '2026-12', '2026-12-08')).toEqual(['2026-12']);
    expect(monthsOfPeriod({ kind: 'year', start: null, end: null }, '2026', '2026-12-08')).toHaveLength(12);
    expect(monthsOfPeriod({ kind: 'project', start: '2026-10-15', end: '2027-01-31' }, 'project', '2026-12-08')).toEqual([
      '2026-10',
      '2026-11',
      '2026-12',
      '2027-01',
    ]);
    expect(monthsOfPeriod({ kind: 'project', start: null, end: null }, 'project', '2026-12-08')).toHaveLength(12);
  });

  it('knows the last day of February and picks a day inside the period', () => {
    expect(bounds({ kind: 'month', start: null, end: null }, '2027-02')).toEqual({ first: '2027-02-01', last: '2027-02-28' });
    expect(dayFor({ kind: 'month', start: null, end: null }, '2026-12', '2026-12-08')).toBe('2026-12-08');
    expect(dayFor({ kind: 'month', start: null, end: null }, '2026-11', '2026-12-08')).toBe('2026-11-30');
    expect(dayFor({ kind: 'month', start: null, end: null }, '2027-01', '2026-12-08')).toBe('2027-01-01');
  });
});
