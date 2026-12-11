// One state for the whole app and one way to change it. Every change draws the
// page again on the next frame; lit-html touches only what changed, so typing
// keeps its cursor.

import type { PotokCollectionValue, PotokConfigReply, PotokData, PotokRole } from '../potok';
import { emptySettings, liveParties, TX, type Settings, type TemplateId } from '../model/config';
import type { BadRow, Mapping, StatementRow } from '../model/csv';
import { today } from '../model/format';
import type { ViewPeriod } from '../model/period';
import type { TrendPoint } from '../model/summary';
import type { Tx, TxKind } from '../model/tx';

export type Phase = 'loading' | 'failed' | 'outdated' | 'previewFrame' | 'denied' | 'pending' | 'setup' | 'ready';

export type SettingsTab = 'general' | 'categories' | 'accounts' | 'parties' | 'recurring' | 'access';

export type Screen =
  | { kind: 'overview' }
  | { kind: 'list' }
  | { kind: 'plan' }
  | { kind: 'parties' }
  | { kind: 'settings'; tab: SettingsTab }
  | { kind: 'import' };

export type Value = PotokCollectionValue<PotokData>;
export type TxValue = Value & { tx: Tx };

/** The transaction in the dialog: a new one (`id` null) or one of the viewer's. */
export type TxDraft = {
  id: number | null;
  revision: number;
  tx: Tx;
  amountText: string;
  tried: boolean;
  /** Only to look at: someone else's, or the viewer may not write. */
  readOnly: boolean;
  creator: string | null;
};

export type SetupDraft = {
  template: TemplateId;
  name: string;
  currency: string;
  write: string[];
  read: string[];
};

export type Filter = { kind: TxKind | null; category: string | null; account: string | null; party: string | null; text: string };

export const noFilter = (): Filter => ({ kind: null, category: null, account: null, party: null, text: '' });

/** Potok's sums over every transaction: the accounts' balances and the months' totals. */
export type Totals = {
  status: 'idle' | 'loading' | 'ready' | 'failed';
  balances: Map<string, number>;
  trend: TrendPoint[];
};

export type ImportItem = {
  row: StatementRow;
  ik: string;
  include: boolean;
  duplicate: boolean;
  category: string | null;
  party: string | null;
};

export type ImportState = {
  step: 'file' | 'map' | 'review' | 'writing' | 'done';
  fileName: string;
  rows: string[][];
  mapping: Mapping | null;
  items: ImportItem[];
  bad: BadRow[];
  account: string | null;
  written: number;
  failed: number;
  stop: boolean;
  checking: boolean;
};

export type ConfirmDialog = { kind: 'confirm'; text: string; action: () => void; danger?: boolean; label?: string };

export type State = {
  phase: Phase;
  /** Turned away with no profile: a guest, who may be a member not logged in. */
  deniedGuest: boolean;
  reply: PotokConfigReply | null;
  groupName: string;
  settings: Settings;
  /** The config's revision the settings came from. */
  revision: number;
  roles: PotokRole[] | null;
  screen: Screen;
  /** The period on screen: a month, a year, the project or a stretch of days the viewer picked. */
  period: ViewPeriod;
  /** The key of that period, which the plans are kept under: "2026-12", "2026", "project" or "first..last". */
  periodKey: string;
  txs: TxValue[];
  txLoading: boolean;
  txLoaded: boolean;
  txFailed: boolean;
  /** More than the app reads at once: the list shows the newest only. */
  txCapped: boolean;
  totals: Totals;
  draft: TxDraft | null;
  setup: SetupDraft | null;
  settingsDraft: Settings | null;
  settingsTried: boolean;
  planDraft: Record<string, string> | null;
  filter: Filter;
  importer: ImportState | null;
  exporting: boolean;
  /** Writes under way, by what they change. */
  busy: Record<string, true>;
  dialog: ConfirmDialog | null;
  menu: string | null;
  toast: string | null;
  today: string;
};

export const state: State = {
  phase: 'loading',
  deniedGuest: false,
  reply: null,
  groupName: '',
  settings: emptySettings(),
  revision: 0,
  roles: null,
  screen: { kind: 'overview' },
  period: { kind: 'month', month: today().slice(0, 7) },
  periodKey: today().slice(0, 7),
  txs: [],
  txLoading: false,
  txLoaded: false,
  txFailed: false,
  txCapped: false,
  totals: { status: 'idle', balances: new Map(), trend: [] },
  draft: null,
  setup: null,
  settingsDraft: null,
  settingsTried: false,
  planDraft: null,
  filter: noFilter(),
  importer: null,
  exporting: false,
  busy: {},
  dialog: null,
  menu: null,
  toast: null,
  today: today(),
};

let draw: () => void = () => {};
let scheduled = false;

export function onChange(render: () => void) {
  draw = render;
}

/** Changes the state and draws on the next frame. */
export function update(change: (current: State) => void) {
  change(state);
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    draw();
  });
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export function toast(text: string) {
  update((s) => (s.toast = text));
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => update((s) => (s.toast = null)), 4_000);
}

export const viewerId = () => state.reply?.viewer.profile_id ?? null;
export const isEditor = () => state.reply?.manage === true;
export const txCaps = () => state.reply?.caps[TX] ?? null;
export const canWrite = () => txCaps()?.write === true;
/** Reads every transaction, so Potok's sums are for them too. */
export const readsAll = () => txCaps()?.read === 'all';
/** The tab of the parties: for those who pay or owe, or for an editor setting them up. */
export const showsParties = () =>
  liveParties(state.settings).length > 0 || (state.settings.features.parties && isEditor());
