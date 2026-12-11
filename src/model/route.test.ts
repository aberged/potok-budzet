import { describe, expect, it } from 'vitest';
import type { Screen } from '../store/state';
import type { ViewPeriod } from './period';
import { pageOf, pathOf, sameScreen, screenOf } from './route';

const SCREENS: Screen[] = [
  { kind: 'overview' },
  { kind: 'list' },
  { kind: 'plan' },
  { kind: 'parties' },
  { kind: 'import' },
  { kind: 'settings', tab: 'general' },
  { kind: 'settings', tab: 'categories' },
  { kind: 'settings', tab: 'accounts' },
  { kind: 'settings', tab: 'parties' },
  { kind: 'settings', tab: 'recurring' },
  { kind: 'settings', tab: 'access' },
];

describe('the screen in the page address', () => {
  it('names each screen, the overview not at all', () => {
    expect(pathOf({ kind: 'overview' })).toBeNull();
    expect(pathOf({ kind: 'list' })).toBe('/list');
    expect(pathOf({ kind: 'plan' })).toBe('/plan');
    expect(pathOf({ kind: 'parties' })).toBe('/parties');
    expect(pathOf({ kind: 'import' })).toBe('/import');
    expect(pathOf({ kind: 'settings', tab: 'general' })).toBe('/settings');
    expect(pathOf({ kind: 'settings', tab: 'accounts' })).toBe('/settings/accounts');
  });

  it('reads each screen back', () => {
    for (const screen of SCREENS) expect(screenOf(pathOf(screen))).toEqual(screen);
  });

  it('opens the overview for a page it does not have', () => {
    expect(screenOf(null)).toEqual({ kind: 'overview' });
    expect(screenOf(undefined)).toEqual({ kind: 'overview' });
    expect(screenOf('')).toEqual({ kind: 'overview' });
    expect(screenOf('/')).toEqual({ kind: 'overview' });
    expect(screenOf('/nowhere')).toEqual({ kind: 'overview' });
    expect(screenOf('/settings/nowhere')).toEqual({ kind: 'overview' });
    expect(screenOf('plan')).toEqual({ kind: 'overview' });
  });

  it('reads a page typed by hand, in either case and with a trailing slash', () => {
    expect(screenOf('/plan/')).toEqual({ kind: 'plan' });
    expect(screenOf('/PLAN')).toEqual({ kind: 'plan' });
    expect(screenOf('/settings/')).toEqual({ kind: 'settings', tab: 'general' });
    expect(screenOf('/settings/parties')).toEqual({ kind: 'settings', tab: 'parties' });
    expect(screenOf('/settings/general')).toEqual({ kind: 'settings', tab: 'general' });
  });

  it('tells two screens apart, by their tab when both are the settings', () => {
    expect(sameScreen({ kind: 'plan' }, { kind: 'plan' })).toBe(true);
    expect(sameScreen({ kind: 'plan' }, { kind: 'list' })).toBe(false);
    expect(sameScreen({ kind: 'settings', tab: 'access' }, { kind: 'settings', tab: 'access' })).toBe(true);
    expect(sameScreen({ kind: 'settings', tab: 'access' }, { kind: 'settings', tab: 'general' })).toBe(false);
    expect(sameScreen({ kind: 'settings', tab: 'access' }, { kind: 'overview' })).toBe(false);
  });

  it('names the period after the screen, and reads it back', () => {
    const month: ViewPeriod = { kind: 'month', month: '2026-12' };
    const year: ViewPeriod = { kind: 'year', year: '2026' };
    const range: ViewPeriod = { kind: 'range', start: '2026-01-15', end: '2026-03-20' };
    const project: ViewPeriod = { kind: 'project', start: null, end: null };

    expect(pathOf({ kind: 'list' }, month)).toBe('/list/m/2026-12');
    expect(pathOf({ kind: 'overview' }, month)).toBe('/m/2026-12');
    expect(pathOf({ kind: 'plan' }, year)).toBe('/plan/y/2026');
    expect(pathOf({ kind: 'list' }, range)).toBe('/list/r/2026-01-15..2026-03-20');
    expect(pathOf({ kind: 'parties' }, project)).toBe('/parties/p');
    expect(pathOf({ kind: 'settings', tab: 'accounts' }, month)).toBe('/settings/accounts/m/2026-12');

    expect(pageOf('/plan/y/2026')).toEqual({ screen: { kind: 'plan' }, period: year });
    expect(pageOf('/list/r/2026-01-15..2026-03-20')).toEqual({ screen: { kind: 'list' }, period: range });
    expect(pageOf('/parties/p')).toEqual({ screen: { kind: 'parties' }, period: project });
    expect(pageOf('/m/2026-12')).toEqual({ screen: { kind: 'overview' }, period: month });
    expect(pageOf('/settings/accounts/m/2026-12')).toEqual({ screen: { kind: 'settings', tab: 'accounts' }, period: month });
  });

  it('leaves the budget’s own period out of the address', () => {
    const month: ViewPeriod = { kind: 'month', month: '2026-12' };
    expect(pathOf({ kind: 'list' }, month, month)).toBe('/list');
    expect(pathOf({ kind: 'overview' }, month, month)).toBeNull();
    expect(pathOf({ kind: 'overview' }, null)).toBeNull();
    expect(pageOf('/list')).toEqual({ screen: { kind: 'list' }, period: null });
    expect(pageOf(null)).toEqual({ screen: { kind: 'overview' }, period: null });
  });

  it('drops a period it does not have', () => {
    expect(pageOf('/list/m/2026-13')).toEqual({ screen: { kind: 'list' }, period: null });
    expect(pageOf('/list/r/2026-03-20..2026-01-15')).toEqual({ screen: { kind: 'list' }, period: null });
    expect(pageOf('/list/y/26')).toEqual({ screen: { kind: 'list' }, period: null });
  });
});
