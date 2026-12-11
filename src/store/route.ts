// The screen the budget is on, and the period it shows, live in the page's
// address (`?page=/plan/y/2026`), which Potok's page keeps and hands back: a
// copied link opens that screen and period, and Back, Forward or the phone's
// back gesture bring the one before. A page older than this build keeps no
// address, and the app goes on without one.

import { pageOf, sameScreen } from '../model/route';
import { defaultPeriod } from '../model/period';
import { preparePeriod, prepareScreen, writePage } from './actions';
import { canWrite, isEditor, showsParties, state, type Screen } from './state';

/** Whether this viewer may be on that screen: the bar and the tabs show only these. */
function allowed(screen: Screen): boolean {
  switch (screen.kind) {
    case 'settings':
      return isEditor();
    case 'import':
      return canWrite();
    case 'parties':
      return showsParties();
    default:
      return true;
  }
}

/** Shows the screen a page names, if this viewer may be there, on the period it names. */
function show(page: string | null) {
  const named = pageOf(page);
  const screen = allowed(named.screen) ? named.screen : ({ kind: 'overview' } as const);
  // The import is a screen of its own only while there is one: a page that names it without goes to the list.
  const next = screen.kind === 'import' && !state.importer ? ({ kind: 'list' } as const) : screen;
  if (!sameScreen(next, state.screen)) prepareScreen(next);
  // A page that names no period shows the budget's own, which is where it opens.
  preparePeriod(named.period ?? defaultPeriod(state.settings.period, state.today));
}

/**
 * Follows the address: the screen a link opened on, and each one Back or
 * Forward brings. The first screen goes into the address in place, so opening
 * the budget adds no entry to the history.
 */
export function trackPage() {
  if (typeof window.potok.onLinkedPageChange !== 'function') return;

  window.potok.onLinkedPageChange((change) => show(change.page));

  void window.potok
    .getLinkedPage()
    .then((reply) => {
      if (!reply.ok) return;
      show(reply.page);
      // The address names the screen that is on, in place, so opening the app adds no entry to the history.
      writePage(state.screen, false);
    })
    .catch(() => {});
}
