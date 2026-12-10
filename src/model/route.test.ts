import { describe, expect, it } from 'vitest';
import type { Screen } from '../store/state';
import { pathOf, sameScreen, screenOf } from './route';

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
});
