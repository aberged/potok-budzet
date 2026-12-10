// The screen the budget is on, as the page's address: `?page=/plan`,
// `?page=/settings/accounts`. The address is what a copied link and the
// browser's Back hand back, so the names are short and in no language: the app
// translates its own words, never the address. The overview, which is where the
// app opens, has no page of its own.

import type { Screen, SettingsTab } from '../store/state';

const SETTINGS = '/settings';
const SETTINGS_TABS: SettingsTab[] = ['general', 'categories', 'accounts', 'parties', 'recurring', 'access'];

/** The page of a screen: "/plan", "/settings/accounts"; null for the overview. */
export function pathOf(screen: Screen): string | null {
  switch (screen.kind) {
    case 'overview':
      return null;
    case 'settings':
      return screen.tab === 'general' ? SETTINGS : `${SETTINGS}/${screen.tab}`;
    default:
      return `/${screen.kind}`;
  }
}

/** The screen of a page: the overview for one that names none, and for one this app does not have. */
export function screenOf(page: string | null | undefined): Screen {
  const path = (page ?? '').trim().toLowerCase().replace(/\/+$/, '');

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

/** Whether two screens show the same thing: the same tab, when both are the settings. */
export function sameScreen(a: Screen, b: Screen): boolean {
  if (a.kind === 'settings' && b.kind === 'settings') return a.tab === b.tab;
  return a.kind === b.kind;
}
