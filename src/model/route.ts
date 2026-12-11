// The screen the budget is on, as the page's address: `?page=/plan`,
// `?page=/settings/accounts`, and after it the period it shows:
// `?page=/list/m/2026-12`, `?page=/plan/y/2026`,
// `?page=/list/r/2026-01-15..2026-03-20`, `?page=/parties/p`. The address is
// what a copied link and the browser's Back hand back, so the names are short
// and in no language: the app translates its own words, never the address. The
// overview, which is where the app opens, has no page of its own unless it
// shows a period of its own.

import { isDay, isMonth } from './format';
import { RANGE_JOIN, rangeKey, samePeriod, type ViewPeriod } from './period';
import type { Screen, SettingsTab } from '../store/state';

const SETTINGS = '/settings';
const SETTINGS_TABS: SettingsTab[] = ['general', 'categories', 'accounts', 'parties', 'recurring', 'access'];

/** What a page names: the screen, and the period it shows if it names one. */
export type Page = { screen: Screen; period: ViewPeriod | null };

/**
 * The page of a screen and a period: "/plan/y/2026"; null for the overview.
 * The period is left out while it is the budget's own, which is where the
 * budget opens anyway.
 */
export function pathOf(screen: Screen, period?: ViewPeriod | null, own?: ViewPeriod | null): string | null {
  const path = screenPath(screen);
  const kept = period && !(own && samePeriod(period, own)) ? periodPath(period) : '';
  if (path === null) return kept || null;
  return kept ? `${path}${kept}` : path;
}

/** The screen and the period of a page: the overview for one that names none, or one this app does not have. */
export function pageOf(page: string | null | undefined): Page {
  const path = (page ?? '').trim().toLowerCase().replace(/\/+$/, '');
  if (path !== '' && !path.startsWith('/')) return { screen: { kind: 'overview' }, period: null };

  const segments = path.split('/').filter((segment) => segment !== '');
  const { rest, period } = splitPeriod(segments);
  return { screen: readScreen(`/${rest.join('/')}`), period };
}

/** The screen of a page, without its period: the overview for one that names none. */
export function screenOf(page: string | null | undefined): Screen {
  return pageOf(page).screen;
}

/** Whether two screens show the same thing: the same tab, when both are the settings. */
export function sameScreen(a: Screen, b: Screen): boolean {
  if (a.kind === 'settings' && b.kind === 'settings') return a.tab === b.tab;
  return a.kind === b.kind;
}

/** The screen a path names; "/" and "" are the overview. */
function readScreen(path: string): Screen {
  switch (path) {
    case '':
    case '/':
      return { kind: 'overview' };
    case '/list':
      return { kind: 'list' };
    case '/plan':
      return { kind: 'plan' };
    case '/parties':
      return { kind: 'parties' };
    case '/import':
      return { kind: 'import' };
    case SETTINGS:
      return { kind: 'settings', tab: 'general' };
    default: {
      const tab = path.startsWith(`${SETTINGS}/`) ? (path.slice(SETTINGS.length + 1) as SettingsTab) : null;
      return tab !== null && SETTINGS_TABS.includes(tab) ? { kind: 'settings', tab } : { kind: 'overview' };
    }
  }
}

/** The path of a screen: "/plan", "/settings/accounts"; null for the overview. */
function screenPath(screen: Screen): string | null {
  switch (screen.kind) {
    case 'overview':
      return null;
    case 'settings':
      return screen.tab === 'general' ? SETTINGS : `${SETTINGS}/${screen.tab}`;
    default:
      return `/${screen.kind}`;
  }
}

/** The period's part of the page: "/m/2026-12", "/y/2026", "/r/…", "/p". */
function periodPath(period: ViewPeriod): string {
  if (period.kind === 'month') return `/m/${period.month}`;
  if (period.kind === 'year') return `/y/${period.year}`;
  if (period.kind === 'project') return '/p';
  return `/r/${rangeKey(period)}`;
}

/** Takes the period off the end of a page's segments; a period it does not have is dropped too. */
function splitPeriod(segments: string[]): { rest: string[]; period: ViewPeriod | null } {
  const last = segments[segments.length - 1];
  const mark = segments[segments.length - 2];
  const single = last === 'p';
  if (!single && mark !== 'm' && mark !== 'y' && mark !== 'r') return { rest: segments, period: null };

  return {
    rest: segments.slice(0, segments.length - (single ? 1 : 2)),
    period: readPeriod(single ? ['p'] : [mark, last]),
  };
}

/** The period two segments name; null for one this app does not have. */
function readPeriod(segments: string[]): ViewPeriod | null {
  const [mark, key] = segments;
  if (mark === 'p') return { kind: 'project', start: null, end: null };
  if (mark === 'm' && isMonth(key)) return { kind: 'month', month: key };
  if (mark === 'y' && typeof key === 'string' && /^\d{4}$/.test(key)) return { kind: 'year', year: key };
  if (mark === 'r' && typeof key === 'string') {
    const parts = key.split(RANGE_JOIN);
    if (parts.length === 2) {
      const [start, end] = parts;
      if (isDay(start) && isDay(end) && start <= end) return { kind: 'range', start, end };
    }
  }
  return null;
}

