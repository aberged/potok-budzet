// Reading: the config, the transactions of the period on screen, Potok's sums
// over all of them (the accounts' balances and the months' totals), and every
// change Potok sends from then on. Values come in as they are stored and are
// parsed once, here.

import { fromConfigData, goals, moneyAccounts, TX } from '../model/config';
import { today } from '../model/format';
import {
  defaultPeriod,
  fitPeriod,
  inPeriod,
  keyOfPeriod,
  matchFor,
  monthsOfPeriod,
  projectPeriod,
  samePeriod,
  type ViewPeriod,
} from '../model/period';
import { pageOf } from '../model/route';
import { balances, bucketSums, trend } from '../model/summary';
import { fromTxData } from '../model/tx';
import type { Translate } from '../i18n';
import type { PotokAggregate, PotokAggregateOptions, PotokConfigReply, PotokData, PotokError, PotokValueChange } from '../potok';
import { readsAll, state, update, type TxValue, type Value } from './state';

let t: Translate;

export const asTx = (v: Value): TxValue | null => {
  const tx = fromTxData(v.data);
  return tx ? { ...v, tx } : null;
};

/** Newest day first, and within a day the one written last. */
export const byDate = (a: TxValue, b: TxValue) => b.tx.date.localeCompare(a.tx.date) || b.id - a.id;

const PAGE = 100;
/** Pages read for one period: three thousand transactions. */
const MAX_PAGES = 30;

let unsubscribe: (() => void) | null = null;

export async function boot(translate: Translate) {
  t = translate;
  update((s) => (s.phase = 'loading'));

  let first: PotokConfigReply | PotokError;
  try {
    first = await window.potok.getConfig();
  } catch {
    update((s) => (s.phase = 'failed'));
    return;
  }

  if (!first.ok) {
    const error = first.error;
    // A guest is turned away like anyone outside, and may be a member who has
    // not logged in: only the profile tells.
    const denied = error === 'not_a_member' || error === 'forbidden';
    const profile = denied ? await window.potok.getCurrentProfile().catch(() => undefined) : undefined;

    update((s) => {
      s.deniedGuest = profile === null;
      if (error === 'unknown_method') s.phase = 'outdated';
      else if (error === 'preview') s.phase = 'previewFrame';
      else if (denied) s.phase = 'denied';
      else s.phase = 'failed';
    });
    return;
  }

  const reply = first;
  const group = await window.potok.getGroup().catch(() => null);
  const groupName = group?.ok ? group.group.name : '';

  if (!reply.config) {
    // The first editor sets the budget up; until then the others wait.
    update((s) => {
      s.reply = reply;
      s.groupName = groupName;
      s.phase = reply.manage ? 'setup' : 'pending';
    });
    if (reply.manage) void loadRoles();
    listen();
    return;
  }

  start(reply, groupName, await linkedPeriod());
}

/**
 * The period a copied link opens on, read before the list and the sums: a page
 * names it after the screen. A page older than this build names none, and the
 * budget opens on the settings' own period.
 */
async function linkedPeriod(): Promise<ViewPeriod | null> {
  if (typeof window.potok.getLinkedPage !== 'function') return null;
  const reply = await window.potok.getLinkedPage().catch(() => null);
  return reply?.ok ? pageOf(reply.page).period : null;
}

/** The config is there: the budget opens on the period a page names, or on its own. */
export function start(reply: PotokConfigReply, groupName = state.groupName, view?: ViewPeriod | null) {
  const config = reply.config!;
  const settings = fromConfigData(config.data);
  const day = today();
  const period = view ? fitPeriod(settings.period, view, day) : defaultPeriod(settings.period, day);
  update((s) => {
    s.reply = reply;
    s.groupName = groupName;
    s.settings = settings;
    s.revision = config.revision;
    s.today = day;
    s.period = period;
    s.periodKey = keyOfPeriod(period);
    s.phase = 'ready';
  });

  if (reply.manage) void loadRoles();
  void loadPeriod();
  void loadTotals();
  listen();
}

export async function loadRoles() {
  const roles = await window.potok.listRoles().catch(() => null);
  update((s) => (s.roles = roles?.ok ? roles.roles : []));
}

/** After the config changed: the new settings and what the viewer may do now. */
export async function refreshConfig() {
  const reply = await window.potok.getConfig().catch(() => null);
  if (!reply?.ok || !reply.config) return;
  if (state.phase !== 'ready') {
    start(reply);
    return;
  }
  const config = reply.config;
  const before = state.settings.period.kind;
  let periodChanged = false;

  update((s) => {
    const untouched = s.settingsDraft && JSON.stringify(s.settingsDraft) === JSON.stringify(s.settings);
    s.reply = reply;
    s.settings = fromConfigData(config.data);
    s.revision = config.revision;
    if (untouched) s.settingsDraft = structuredClone(s.settings);
    // The budget's own period changed: a viewer who has not picked another follows
    // it; a project on screen takes its new days.
    const next =
      s.settings.period.kind !== before
        ? defaultPeriod(s.settings.period, s.today)
        : s.period.kind === 'project'
          ? projectPeriod(s.settings.period)
          : s.period;
    if (!samePeriod(next, s.period)) {
      s.period = next;
      s.periodKey = keyOfPeriod(next);
      periodChanged = true;
    }
  });
  if (periodChanged) void loadPeriod();
  scheduleTotals();
}

let periodLoad = 0;
/** Months a range reads at most: two years of them, a call each. */
const MAX_RANGE_MONTHS = 24;

/** What Potok narrows the collection to: a month or a year, or each month of a range. */
function matchesFor(period: ViewPeriod, months: string[]): PotokData[] {
  if (period.kind !== 'range') return [matchFor(period)];
  return months.slice(0, MAX_RANGE_MONTHS).map((month) => ({ month }));
}

/**
 * Every transaction of the period on screen. Readers of the whole collection
 * get them narrowed by Potok, a range a month at a time as it has no ranges of
 * dates; the others get their own, narrowed here.
 */
export async function loadPeriod() {
  if (state.phase !== 'ready') return;
  const load = ++periodLoad;
  const period = state.period;
  const all = readsAll();
  update((s) => {
    s.txLoading = true;
    s.txFailed = false;
  });

  const found: TxValue[] = [];
  const months = period.kind === 'range' ? monthsOfPeriod(period, state.today) : [];
  let capped = all && months.length > MAX_RANGE_MONTHS;
  const matches: (PotokData | undefined)[] = all ? matchesFor(period, months) : [undefined];

  try {
    let pages = 0;
    for (const match of matches) {
      let beforeId: number | undefined;
      for (;;) {
        if (pages >= MAX_PAGES) {
          capped = true;
          break;
        }
        pages++;
        const reply = await window.potok.listValues({
          collection: TX,
          match,
          mine: all ? undefined : true,
          orderDir: 'desc',
          limit: PAGE,
          beforeId,
        });
        if (!reply.ok) throw new Error(reply.error);
        for (const value of reply.values) {
          const parsed = asTx(value);
          if (parsed && inPeriod(period, parsed.tx.date)) found.push(parsed);
        }
        if (!reply.has_more || reply.values.length === 0) break;
        beforeId = reply.values[reply.values.length - 1].id;
      }
      if (pages >= MAX_PAGES) break;
    }
  } catch {
    if (load === periodLoad) {
      update((s) => {
        s.txLoading = false;
        s.txFailed = true;
      });
    }
    return;
  }

  if (load !== periodLoad) return;
  update((s) => {
    s.txs = found.sort(byDate);
    s.txLoading = false;
    s.txLoaded = true;
    s.txCapped = capped;
  });
}

async function sums(options: PotokAggregateOptions): Promise<PotokAggregate> {
  const reply = await window.potok.aggregateValues({ collection: TX, ...options });
  if (!reply.ok) throw new Error(reply.error);
  return reply;
}

/** The months the trend shows: the year of the period, or the project's or the range's months. */
export function trendMonths(): string[] {
  const period = state.period;
  if (period.kind === 'month') return monthsOfPeriod({ kind: 'year', year: period.month.slice(0, 4) }, state.today);
  return monthsOfPeriod(period, state.today);
}

/**
 * Potok's sums over every transaction, for those who read them all: each
 * account's flows and the transfers into it, and the months' income and
 * expense. Three calls of the 120 a minute Potok allows.
 */
export async function loadTotals() {
  timer = null;
  if (!readsAll() || state.phase !== 'ready') return;
  if (state.importer?.step === 'writing') {
    scheduleTotals(5_000);
    return;
  }
  update((s) => (s.totals.status = s.totals.status === 'ready' ? 'ready' : 'loading'));

  const settings = state.settings;
  const accounts = [...moneyAccounts(settings), ...goals(settings)];
  const months = trendMonths();
  const years = [...new Set(months.map((month) => month.slice(0, 4)))];
  // A project's months are its own, so its sums go over everything; the others by year.
  const monthQueries =
    state.period.kind === 'project'
      ? [sums({ groupBy: 'month', fields: ['inc', 'exp'] })]
      : years.map((year) => sums({ groupBy: 'month', fields: ['inc', 'exp'], match: { year } }));

  try {
    const [flows, transfers, ...byMonth] = await Promise.all([
      accounts.length > 0 ? sums({ groupBy: 'account', fields: ['flow'] }) : null,
      accounts.length > 0 ? sums({ groupBy: 'to', fields: ['tin'] }) : null,
      ...monthQueries,
    ]);
    const buckets = byMonth.flatMap((reply) => reply.buckets ?? []);

    update((s) => {
      s.totals = {
        status: 'ready',
        balances: balances(accounts, bucketSums(flows?.buckets ?? null, 'flow'), bucketSums(transfers?.buckets ?? null, 'tin')),
        trend: trend(months, buckets),
      };
    });
  } catch (error) {
    update((s) => (s.totals.status = s.totals.status === 'ready' ? 'ready' : 'failed'));
    if (error instanceof Error && error.message === 'rate_limited') scheduleTotals(15_000);
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;

/** Sums again a little later, once for a burst of changes. */
export function scheduleTotals(delay = 3_000) {
  if (timer) return;
  timer = setTimeout(() => void loadTotals(), delay);
}

/** A transaction the viewer may see came or changed: in the list if it is of the period. */
export function putTx(value: Value) {
  const parsed = asTx(value);
  update((s) => {
    s.txs = s.txs.filter((v) => v.id !== value.id);
    if (parsed && inPeriod(s.period, parsed.tx.date)) s.txs = [...s.txs, parsed].sort(byDate);
    if (s.draft?.id === value.id && parsed && s.draft.readOnly) s.draft.tx = parsed.tx;
  });
  scheduleTotals();
}

function removeTx(id: number) {
  update((s) => {
    s.txs = s.txs.filter((v) => v.id !== id);
    if (s.draft?.id === id) s.draft = null;
  });
  scheduleTotals();
}

function listen() {
  unsubscribe?.();
  unsubscribe = window.potok.onValues((change: PotokValueChange) => {
    if (change.event === 'config') {
      void refreshConfig();
      return;
    }
    if (change.event === 'cleared') {
      void loadPeriod();
      scheduleTotals();
      return;
    }
    if (change.event === 'regraded' || change.event === 'process' || change.collection !== TX) return;
    if (change.event === 'deleted') removeTx(change.id);
    else putTx(change.value as Value);
  });
}

export const translate = () => t;
