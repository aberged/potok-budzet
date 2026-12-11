// The address and the app: a page names a screen and the period it shows, and
// opening that page, or coming back to it, puts both on. Potok's page is
// mocked; the list and the sums answer empty.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { translator } from '../i18n';
import { setActionsTranslator } from './actions';
import { trackPage } from './route';
import { state } from './state';

setActionsTranslator(translator('en'));

const linkPage = vi.fn(async () => ({ ok: true, entry: 1 }));
const listValues = vi.fn(async () => ({ ok: true, values: [], has_more: false }));
let page: string | null = null;
let change: ((change: { page: string | null; entry: number | null }) => void) | null = null;

/** The page answers; a reader of all of it, so a range is read a month at a time. */
function install(pageText: string | null) {
  page = pageText;
  (globalThis as { window?: unknown }).window = {
    scrollTo: () => {},
    potok: {
      getLinkedPage: async () => ({ ok: true, page, entry: 1 }),
      onLinkedPageChange: (listener: (change: { page: string | null; entry: number | null }) => void) => {
        change = listener;
        return () => {};
      },
      linkPage,
      listValues,
      aggregateValues: async () => ({ ok: true, total: 0, fields: {}, buckets: [], other: null }),
    },
  };
}

beforeEach(() => {
  linkPage.mockClear();
  listValues.mockClear();
  change = null;
  // The app draws on the next frame; a frame is a timer here.
  (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = (draw: () => void) => setTimeout(draw, 0);
  state.phase = 'ready';
  state.screen = { kind: 'overview' };
  state.period = { kind: 'month', month: state.today.slice(0, 7) };
  state.periodKey = state.period.month;
  state.planDraft = null;
  state.settings.period = { kind: 'month', start: null, end: null };
  state.reply = { caps: { tx: { read: 'all', write: true, notify: false } } } as never;
  install(null);
});

describe('the page’s address', () => {
  it('opens the screen and the period it names, and writes them back in place', async () => {
    install('/list/r/2026-01-15..2026-03-20');
    trackPage();

    await vi.waitFor(() => expect(state.screen).toEqual({ kind: 'list' }));
    expect(state.period).toEqual({ kind: 'range', start: '2026-01-15', end: '2026-03-20' });
    expect(state.periodKey).toBe('2026-01-15..2026-03-20');
    // A range is read a month at a time: Potok has no match over days.
    await vi.waitFor(() => expect(listValues).toHaveBeenCalledWith(expect.objectContaining({ match: { month: '2026-01' } })));
    expect(listValues).toHaveBeenCalledWith(expect.objectContaining({ match: { month: '2026-03' } }));
    await vi.waitFor(() => expect(linkPage).toHaveBeenCalledWith('/list/r/2026-01-15..2026-03-20', { push: false }));
  });

  it('shows the budget’s own period when the page names none', async () => {
    install('/plan');
    trackPage();

    await vi.waitFor(() => expect(state.screen).toEqual({ kind: 'plan' }));
    expect(state.periodKey).toBe(state.today.slice(0, 7));
    expect(state.planDraft).not.toBeNull();
    await vi.waitFor(() => expect(linkPage).toHaveBeenCalledWith('/plan', { push: false }));
  });

  it('follows Back to the period a page names', async () => {
    install('/list');
    trackPage();
    await vi.waitFor(() => expect(state.screen).toEqual({ kind: 'list' }));

    page = '/list/y/2025';
    change?.({ page, entry: 2 });
    await vi.waitFor(() => expect(state.periodKey).toBe('2025'));
    expect(state.period).toEqual({ kind: 'year', year: '2025' });
  });
});
