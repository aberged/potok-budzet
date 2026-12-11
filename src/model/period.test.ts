import { describe, expect, it } from 'vitest';
import {
  bounds,
  dayFor,
  defaultPeriod,
  fitPeriod,
  inPeriod,
  isRangeKey,
  keyOf,
  keyOfPeriod,
  matchFor,
  monthsOfPeriod,
  previousKey,
  rangeKey,
  samePeriod,
  shiftMonth,
  stepPeriod,
  validKey,
  validPlanKey,
  type ViewPeriod,
} from './period';

const month = (value: string): ViewPeriod => ({ kind: 'month', month: value });
const year = (value: string): ViewPeriod => ({ kind: 'year', year: value });
const range = (start: string, end: string): Extract<ViewPeriod, { kind: 'range' }> => ({ kind: 'range', start, end });

describe('periods', () => {
  it('keys a day by the kind of period', () => {
    expect(keyOf('month', '2026-12-08')).toBe('2026-12');
    expect(keyOf('year', '2026-12-08')).toBe('2026');
    expect(keyOf('project', '2026-12-08')).toBe('project');
    expect(validKey('month', '2026-13')).toBe(false);
    expect(validKey('year', '2026')).toBe(true);
  });

  it('opens on the budget’s own period, this month or this year', () => {
    expect(defaultPeriod({ kind: 'month', start: null, end: null }, '2026-12-08')).toEqual(month('2026-12'));
    expect(defaultPeriod({ kind: 'year', start: null, end: null }, '2026-12-08')).toEqual(year('2026'));
    expect(defaultPeriod({ kind: 'project', start: '2026-10-15', end: '2027-01-31' }, '2026-12-08')).toEqual({
      kind: 'project',
      start: '2026-10-15',
      end: '2027-01-31',
    });
    expect(samePeriod(month('2026-12'), month('2026-12'))).toBe(true);
    expect(samePeriod(month('2026-12'), month('2027-01'))).toBe(false);
    expect(samePeriod(range('2026-01-15', '2026-03-20'), range('2026-01-15', '2026-03-21'))).toBe(false);
  });

  it('fits a period a page names to the budget: a project only where it is one', () => {
    const household = { kind: 'month' as const, start: null, end: null };
    const project = { kind: 'project' as const, start: '2026-01-01', end: '2026-06-30' };
    expect(fitPeriod(household, { kind: 'project', start: null, end: null }, '2026-12-08')).toEqual(month('2026-12'));
    expect(fitPeriod(household, range('2026-01-15', '2026-03-20'), '2026-12-08')).toEqual(range('2026-01-15', '2026-03-20'));
    expect(fitPeriod(project, { kind: 'project', start: null, end: null }, '2026-12-08')).toEqual(project);
  });

  it('keeps the period on screen under a key, a range by its days', () => {
    expect(keyOfPeriod(month('2026-12'))).toBe('2026-12');
    expect(keyOfPeriod(year('2026'))).toBe('2026');
    expect(keyOfPeriod({ kind: 'project', start: null, end: null })).toBe('project');
    expect(keyOfPeriod(range('2026-01-15', '2026-03-20'))).toBe('2026-01-15..2026-03-20');
    expect(rangeKey(range('2026-01-15', '2026-03-20'))).toBe('2026-01-15..2026-03-20');
    expect(isRangeKey('2026-01-15..2026-03-20')).toBe(true);
    expect(isRangeKey('2026-03-20..2026-01-15')).toBe(false);
    expect(isRangeKey('2026-12')).toBe(false);
    expect(validPlanKey('2026-12')).toBe(true);
    expect(validPlanKey('2026')).toBe(true);
    expect(validPlanKey('project')).toBe(true);
    expect(validPlanKey('2026-01-15..2026-03-20')).toBe(true);
    expect(validPlanKey('nonsense')).toBe(false);
  });

  it('moves across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-03', -15)).toBe('2024-12');
    expect(stepPeriod(month('2026-12'), 1)).toEqual(month('2027-01'));
    expect(stepPeriod(year('2026'), -1)).toEqual(year('2025'));
    expect(stepPeriod(range('2026-01-15', '2026-03-20'), 1)).toEqual(range('2026-01-15', '2026-03-20'));
    expect(previousKey(month('2026-01'))).toBe('2025-12');
    expect(previousKey(year('2026'))).toBe('2025');
    expect(previousKey(range('2026-01-15', '2026-03-20'))).toBeNull();
  });

  it('narrows the collection by what each transaction carries', () => {
    expect(matchFor(month('2026-12'))).toEqual({ month: '2026-12' });
    expect(matchFor(year('2026'))).toEqual({ year: '2026' });
    expect(matchFor({ kind: 'project', start: null, end: null })).toEqual({});
    expect(matchFor(range('2026-01-15', '2026-03-20'))).toEqual({});
    expect(inPeriod(month('2026-12'), '2026-11-30')).toBe(false);
    expect(inPeriod(year('2026'), '2026-12-31')).toBe(true);
    expect(inPeriod({ kind: 'project', start: null, end: null }, '2020-01-01')).toBe(true);
    expect(inPeriod(range('2026-01-15', '2026-03-20'), '2026-01-14')).toBe(false);
    expect(inPeriod(range('2026-01-15', '2026-03-20'), '2026-01-15')).toBe(true);
    expect(inPeriod(range('2026-01-15', '2026-03-20'), '2026-03-21')).toBe(false);
  });

  it('spans the months of a period', () => {
    expect(monthsOfPeriod(month('2026-12'), '2026-12-08')).toEqual(['2026-12']);
    expect(monthsOfPeriod(year('2026'), '2026-12-08')).toHaveLength(12);
    expect(monthsOfPeriod({ kind: 'project', start: '2026-10-15', end: '2027-01-31' }, '2026-12-08')).toEqual([
      '2026-10',
      '2026-11',
      '2026-12',
      '2027-01',
    ]);
    expect(monthsOfPeriod({ kind: 'project', start: null, end: null }, '2026-12-08')).toHaveLength(12);
    expect(monthsOfPeriod(range('2026-11-15', '2027-02-10'), '2026-12-08')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });

  it('knows the last day of February and picks a day inside the period', () => {
    expect(bounds(month('2027-02'))).toEqual({ first: '2027-02-01', last: '2027-02-28' });
    expect(bounds(year('2026'))).toEqual({ first: '2026-01-01', last: '2026-12-31' });
    expect(bounds(range('2026-01-15', '2026-03-20'))).toEqual({ first: '2026-01-15', last: '2026-03-20' });
    expect(dayFor(month('2026-12'), '2026-12-08')).toBe('2026-12-08');
    expect(dayFor(month('2026-11'), '2026-12-08')).toBe('2026-11-30');
    expect(dayFor(month('2027-01'), '2026-12-08')).toBe('2027-01-01');
    expect(dayFor(range('2026-01-15', '2026-03-20'), '2026-02-01')).toBe('2026-02-01');
    expect(dayFor(range('2026-01-15', '2026-03-20'), '2026-05-01')).toBe('2026-03-20');
    expect(dayFor(range('2026-01-15', '2026-03-20'), '2025-12-01')).toBe('2026-01-15');
  });
});

