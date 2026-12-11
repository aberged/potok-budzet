// Writing: transactions, the budget's setup, its settings and plans, the
// recurring items' times in the group's calendar, and the viewer's
// notifications. Potok checks each write against the collection's rule; what
// comes back goes into the state at once, and the same change arriving live
// later changes nothing.

import { fromConfigData, settingsProblems, toConfigData, TX, type Recurring, type Settings, type TemplateId } from '../model/config';
import { csvAmount, separatorFor, toCsv } from '../model/csv';
import { dayDate, isDay, money, monthName, shortDate, type Lang } from '../model/format';
import { amountInput, parseAmount } from '../model/money';
import {
  bounds,
  dayFor,
  defaultPeriod,
  fitPeriod,
  keyOfPeriod,
  monthOf,
  previousKey,
  projectPeriod,
  samePeriod,
  stepPeriod,
  yearOf,
  type ViewPeriod,
} from '../model/period';
import { confirmedTimes, confirmTx, eventKey, nextTime, type Due } from '../model/recurring';
import { pathOf } from '../model/route';
import { templateFacts, templateSettings } from '../model/templates';
import { emptyTx, toTxData, txProblems, type Tx, type TxKind } from '../model/tx';
import { toCyrillic, type Translate } from '../i18n';
import type { PotokError, PotokEventAttrs } from '../potok';
import { asTx, byDate, loadPeriod, loadTotals, putTx, refreshConfig, start } from './data';
import { canWrite, isEditor, noFilter, readsAll, state, toast, update, viewerId, type Screen, type SettingsTab, type TxValue } from './state';

let t: Translate;

export function setActionsTranslator(translate: Translate) {
  t = translate;
}

export function errorText(error: PotokError): string {
  if (error.message) return error.message;
  switch (error.error) {
    case 'rate_limited':
      return t('errorRate');
    case 'forbidden':
    case 'not_a_member':
      return t('errorForbidden');
    case 'conflict':
      return t('errorConflict');
    case 'disconnected':
    case 'stale_app':
      return t('errorOffline');
    default:
      return t('errorGeneric');
  }
}

export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** One write at a time under `key`; the button shows it is busy. */
export async function run(key: string, write: () => Promise<void>) {
  if (state.busy[key]) return;
  update((s) => (s.busy[key] = true));
  try {
    await write();
  } catch {
    toast(t('errorOffline'));
  } finally {
    update((s) => delete s.busy[key]);
  }
}

export function confirm(text: string, action: () => void, options: { danger?: boolean; label?: string } = {}) {
  update((s) => (s.dialog = { kind: 'confirm', text, action, danger: options.danger ?? true, label: options.label }));
}

// --- Moving around ---

/**
 * Shows a screen: the menu closes, and the drafts of a settings or a plan left
 * behind go with it. The page's address is not touched.
 */
export function applyScreen(screen: Screen) {
  update((s) => {
    s.screen = screen;
    s.menu = null;
    if (screen.kind !== 'settings') {
      s.settingsDraft = null;
      s.settingsTried = false;
    }
    if (screen.kind !== 'plan') s.planDraft = null;
  });
  window.scrollTo?.(0, 0);
}

/**
 * Puts the screen in the page's address: a new entry of the history, so that
 * Back comes back to it, or in place for the first one. A page older than this
 * build keeps no address, and nothing else changes.
 */
export function writePage(screen: Screen, push = true) {
  if (typeof window.potok.linkPage !== 'function') return;
  const page = pathOf(screen, state.period, defaultPeriod(state.settings.period, state.today));
  void window.potok.linkPage(page, { push }).catch(() => {});
}

/** Shows a screen and puts it in the page's address. */
export function go(screen: Screen) {
  applyScreen(screen);
  writePage(screen);
}

/**
 * Shows the screen a page names, with the drafts it needs: what a link opens,
 * and what Back and Forward bring. It never writes the address back. A dialog
 * over the screen closes with it, as the address no longer names that screen.
 */
export function prepareScreen(screen: Screen) {
  update((s) => {
    s.draft = null;
    s.dialog = null;
  });
  applyScreen(screen);
  if (screen.kind === 'plan') startPlanDraft();
  else if (screen.kind === 'settings' && !state.settingsDraft) {
    update((s) => {
      s.settingsDraft = structuredClone(s.settings);
      s.settingsTried = false;
    });
  }
}

/** The top bar's Back: the overview in place of this screen, so the address's Back goes further. */
export function backToOverview() {
  applyScreen({ kind: 'overview' });
  writePage({ kind: 'overview' }, false);
}

// --- The period on screen ---

/**
 * Shows a period: the list, the sums and the plan's draft follow. The page's
 * address is not touched, so what a page names can show it without writing back.
 */
export function preparePeriod(view: ViewPeriod) {
  const period = fitPeriod(state.settings.period, view, state.today);
  if (samePeriod(period, state.period)) return;
  update((s) => {
    s.period = period;
    s.periodKey = keyOfPeriod(period);
  });
  if (state.screen.kind === 'plan') startPlanDraft();
  void loadPeriod();
  void loadTotals();
}

/** Shows a period and puts it in the page's address in place, so stepping adds no history. */
function setPeriod(view: ViewPeriod) {
  preparePeriod(view);
  writePage(state.screen, false);
}

/** The header's three kinds: a month, a year, or the project's days turned into a range. */
export function choosePeriodKind(kind: 'month' | 'year' | 'range') {
  const { settings, today } = state;
  if (kind === 'month') return setPeriod({ kind: 'month', month: monthOf(today) });
  if (kind === 'year') return setPeriod({ kind: 'year', year: yearOf(today) });
  if (settings.period.kind === 'project' && state.period.kind !== 'range') return setPeriod(projectPeriod(settings.period));

  // A range begins as the stretch on screen, which the two days then narrow.
  const { first, last } = bounds(state.period);
  setPeriod({ kind: 'range', start: first ?? today, end: last ?? today });
}

/** The first or the last day of the range on screen; the other moves along when they cross. */
export function setRangeDate(which: 'from' | 'to', day: string) {
  if (!isDay(day)) return;
  const period = state.period;
  const span = bounds(period);
  const open = period.kind === 'range' || period.kind === 'project';
  let first = which === 'from' ? day : ((open ? period.start : span.first) ?? day);
  let last = which === 'to' ? day : ((open ? period.end : span.last) ?? day);
  if (first > last) {
    if (which === 'from') last = first;
    else first = last;
  }
  setPeriod({ kind: 'range', start: first, end: last });
}

/** The period before or after; the list and the sums follow. */
export function shiftPeriod(by: number) {
  setPeriod(stepPeriod(state.period, by));
}

/** Back to this month or this year; a project and a range stay as they are. */
export function thisPeriod() {
  const { today } = state;
  setPeriod(state.period.kind === 'year' ? { kind: 'year', year: yearOf(today) } : { kind: 'month', month: monthOf(today) });
}

/** Opens the list narrowed to what was tapped: a category, an account, a party. */
export function showList(filter: Partial<typeof state.filter>) {
  update((s) => (s.filter = { ...noFilter(), ...filter }));
  go({ kind: 'list' });
}

// --- Transactions ---

/** The viewer's own, which they may change, or any for an editor, who may delete it. */
export const isMine = (value: TxValue) => value.creator_id !== null && value.creator_id === viewerId();

function newDraft(tx: Tx) {
  update((s) => {
    s.draft = { id: null, revision: 0, tx, amountText: tx.amount > 0 ? amountInput(tx.amount, t.lang) : '', tried: false, readOnly: false, creator: null };
    s.menu = null;
  });
}

/** A new transaction, on today when the period on screen holds it. */
export function newTx(kind: TxKind = 'expense', preset: Partial<Tx> = {}) {
  const { settings } = state;
  const tx = { ...emptyTx(kind, dayFor(state.period, state.today)), ...preset };
  if (!preset.account && settings.features.accounts) {
    tx.account = settings.accounts.find((a) => !a.archived && a.kind !== 'goal')?.id ?? null;
  }
  if (kind !== 'transfer' && !preset.category) {
    tx.category = settings.categories.find((c) => !c.archived && c.kind === kind)?.id ?? null;
  }
  newDraft(tx);
}

/** Saving into a goal: a transfer to it from the first account. */
export function saveIntoGoal(goal: string) {
  newTx('transfer', { to: goal });
}

export function openTx(value: TxValue) {
  const mine = isMine(value) && canWrite() && value.managed === null;
  update((s) => {
    s.draft = {
      id: value.id,
      revision: value.revision,
      tx: structuredClone(value.tx),
      amountText: amountInput(value.tx.amount, t.lang),
      tried: false,
      readOnly: !mine,
      creator: value.creator_username,
    };
    s.menu = null;
  });
}

export function closeDraft() {
  update((s) => (s.draft = null));
}

/** Changes the draft; the kind keeps what fits and finds a category of its own. */
export function editDraft(change: (tx: Tx) => void) {
  update((s) => {
    const draft = s.draft;
    if (!draft) return;
    const kind = draft.tx.kind;
    change(draft.tx);
    if (draft.tx.kind !== kind) {
      const category = s.settings.categories.find((c) => c.id === draft.tx.category);
      if (draft.tx.kind === 'transfer') draft.tx.category = null;
      else if (!category || category.kind !== draft.tx.kind) {
        draft.tx.category = s.settings.categories.find((c) => !c.archived && c.kind === draft.tx.kind)?.id ?? null;
      }
      if (draft.tx.kind !== 'transfer') draft.tx.to = null;
      else draft.tx.party = null;
    }
  });
}

export function setDraftAmount(text: string) {
  update((s) => {
    if (!s.draft) return;
    s.draft.amountText = text;
    s.draft.tx.amount = parseAmount(text) ?? 0;
  });
}

export function saveTx() {
  return run('tx', async () => {
    const draft = state.draft;
    if (!draft || draft.readOnly) return;
    if (txProblems(draft.tx).length > 0) {
      update((s) => s.draft && (s.draft.tried = true));
      return;
    }

    const data = toTxData(draft.tx);
    const reply =
      draft.id === null
        ? await window.potok.insertValue(data, { collection: TX })
        : await window.potok.updateValue(draft.id, data, { revision: draft.revision });
    if (!reply.ok) {
      if (reply.error === 'conflict') void loadPeriod();
      toast(errorText(reply));
      return;
    }

    putTx(reply.value);
    const rec = draft.tx.rec ? state.settings.recurring.find((r) => r.id === draft.tx.rec) : null;
    update((s) => (s.draft = null));
    if (draft.id === null && rec?.remind) await moveEvent(rec);
    toast(draft.id === null ? t('txSaved') : t('txChanged'));
  });
}

/**
 * Takes a transaction out of every sum: an editor deletes it; its author,
 * who may not delete, voids it, which keeps it in the data as it was.
 */
export function removeTx(id: number) {
  const value = state.txs.find((v) => v.id === id);
  if (!value) return;
  const editor = isEditor();

  confirm(editor ? t('deleteTxConfirm') : t('voidTxConfirm'), () => {
    void run(`remove:${id}`, async () => {
      if (editor) {
        const reply = await window.potok.deleteValue(id);
        if (!reply.ok && reply.error !== 'not_found') {
          toast(errorText(reply));
          return;
        }
        update((s) => {
          s.txs = s.txs.filter((v) => v.id !== id);
          s.draft = null;
        });
        void loadTotals();
        toast(t('txDeleted'));
        return;
      }

      const reply = await window.potok.updateValue(id, toTxData({ ...value.tx, void: true }), { revision: value.revision });
      if (!reply.ok) {
        toast(errorText(reply));
        return;
      }
      putTx(reply.value);
      update((s) => (s.draft = null));
      toast(t('txVoided'));
    });
  }, { label: editor ? t('delete') : t('voidTx') });
}

/** A recurring item's time: the form opens with what it holds, the amount ready to change. */
export function confirmDue(due: Due) {
  newDraft({ ...emptyTx(due.rec.kind, due.date), ...confirmTx(due.rec, due.month) });
}

// --- The calendar ---

// A page older than the calendar calls has no `saveEvent`: the times then
// simply stay out of the calendar.
function calendar() {
  const potok = window.potok;
  return typeof potok?.saveEvent === 'function' ? potok : null;
}

function eventFor(rec: Recurring, date: string, settings: Settings): PotokEventAttrs {
  const at = dayDate(date);
  at.setHours(9, 0, 0, 0);
  const amount = rec.amount > 0 ? ` · ${money(rec.amount, settings.currency, t.lang)}` : '';
  return {
    title: `${rec.title}${amount}`.slice(0, 120),
    startsAt: at.toISOString(),
    endsAt: at.toISOString(),
    description: t('eventDescription', { name: settings.name || state.groupName || t('appName') }),
    reminders: [1440],
  };
}

type CalendarOutcome = 'ok' | 'forbidden' | 'failed';

/** Puts the item's next time in the calendar, or takes it out when there is none. */
async function moveEvent(rec: Recurring, settings = state.settings): Promise<CalendarOutcome> {
  const potok = calendar();
  if (!potok) return 'ok';
  const confirmed = confirmedTimes(state.txs.map((v) => v.tx));
  const next = rec.remind && !rec.archived ? nextTime(rec, state.today, confirmed) : null;
  const reply = next ? await potok.saveEvent(eventKey(rec), eventFor(rec, next.date, settings)) : await potok.cancelEvent(eventKey(rec));
  if (reply.ok || reply.error === 'not_found' || reply.error === 'unknown_method') return 'ok';
  if (reply.error === 'forbidden' || reply.error === 'not_a_member') {
    toast(t('calendarForbidden'));
    return 'forbidden';
  }
  toast(t('calendarFailed'));
  return 'failed';
}

/** After the settings are saved: the times of the items that changed, in the calendar or out of it. */
async function syncEvents(before: Settings, after: Settings) {
  const old = new Map(before.recurring.map((r) => [r.id, r]));
  const now = new Map(after.recurring.map((r) => [r.id, r]));
  const touched: Recurring[] = [];

  for (const rec of after.recurring) {
    const was = old.get(rec.id);
    const reminding = rec.remind && !rec.archived && after.features.recurring;
    const wasReminding = was ? was.remind && !was.archived && before.features.recurring : false;
    if (reminding && (!wasReminding || JSON.stringify(was) !== JSON.stringify(rec))) touched.push(rec);
    else if (!reminding && wasReminding) touched.push({ ...rec, remind: false });
  }
  for (const was of before.recurring) {
    if (!now.has(was.id) && was.remind && !was.archived) touched.push({ ...was, remind: false });
  }

  for (const rec of touched) {
    const outcome = await moveEvent(rec, after);
    if (outcome !== 'ok') return;
  }
}

// --- Setting the budget up ---

export function chooseTemplate(template: TemplateId) {
  const facts = templateFacts(template);
  update((s) => {
    const name = s.setup?.name ?? s.groupName;
    s.setup = { template, name, currency: s.setup?.currency ?? 'RSD', write: [...facts.write], read: [...facts.read] };
  });
}

/** The editor's choice becomes the config, with the rule every write is checked against. */
export function saveSetup() {
  return run('setup', async () => {
    const setup = state.setup;
    if (!setup) return;
    const settings = templateSettings(setup.template, {
      lang: t.lang,
      name: setup.name.trim() || state.groupName,
      currency: setup.currency,
      month: state.today.slice(0, 7),
      cyrillic: toCyrillic,
    });
    settings.write = setup.write.length > 0 ? setup.write : ['everyone'];
    settings.read = setup.read;

    const saved = await window.potok.saveConfig(toConfigData(settings), { revision: 0 });
    if (!saved.ok && saved.error !== 'conflict') {
      toast(errorText(saved));
      return;
    }
    const reply = await window.potok.getConfig();
    if (!reply.ok || !reply.config) {
      toast(t('errorGeneric'));
      return;
    }
    update((s) => (s.setup = null));
    start(reply);
    toast(t('setupDone'));
  });
}

// --- Settings ---

export function openSettings(tab: SettingsTab = 'general') {
  const draft = state.settingsDraft ?? structuredClone(state.settings);
  go({ kind: 'settings', tab });
  update((s) => {
    s.settingsDraft = draft;
    s.settingsTried = false;
  });
}

export function settingsTab(tab: SettingsTab) {
  update((s) => (s.screen = { kind: 'settings', tab }));
  writePage({ kind: 'settings', tab });
}

export function editSettings(change: (settings: Settings) => void) {
  update((s) => s.settingsDraft && change(s.settingsDraft));
}

/** Saves what the editor changed in the config, and gives a conflict the newer config. */
async function writeConfig(next: Settings): Promise<boolean> {
  const before = state.settings;
  const reply = await window.potok.saveConfig(toConfigData(next), { revision: state.revision });
  if (!reply.ok) {
    if (reply.error === 'conflict') {
      await refreshConfig();
      toast(t('settingsConflict'));
    } else toast(errorText(reply));
    return false;
  }

  const saved = fromConfigData(reply.config.data);
  update((s) => {
    s.settings = saved;
    s.revision = reply.config.revision;
  });
  // The rule changed with the roles: what the viewer may do comes again.
  await refreshConfig();
  await syncEvents(before, saved);
  return true;
}

export function saveSettings() {
  return run('settings', async () => {
    const draft = state.settingsDraft;
    if (!draft) return;
    if (settingsProblems(draft).length > 0) {
      update((s) => (s.settingsTried = true));
      return;
    }
    const kindChanged = draft.period.kind !== state.settings.period.kind;
    if (!(await writeConfig(draft))) return;
    let periodChanged = false;
    update((s) => {
      s.settingsDraft = null;
      s.settingsTried = false;
      // The settings' period is where the budget opens: a new kind starts there,
      // and a project on screen takes the days just saved.
      const next = kindChanged ? defaultPeriod(s.settings.period, s.today) : s.period.kind === 'project' ? projectPeriod(s.settings.period) : s.period;
      if (!samePeriod(next, s.period)) {
        s.period = next;
        s.periodKey = keyOfPeriod(next);
        periodChanged = true;
      }
    });
    backToOverview();
    if (periodChanged) void loadPeriod();
    void loadTotals();
    toast(t('settingsSaved'));
  });
}

export function cancelSettings() {
  backToOverview();
}

// --- Plans ---

export function openPlan() {
  go({ kind: 'plan' });
  startPlanDraft();
}

/** The plan's fields as text, for the period on screen. */
export function startPlanDraft(from?: Record<string, number>) {
  const { settings, periodKey } = state;
  const amounts = from ?? settings.plans[periodKey] ?? {};
  update((s) => {
    s.planDraft = Object.fromEntries(
      s.settings.categories.filter((c) => !c.archived).map((c) => [c.id, amounts[c.id] ? amountInput(amounts[c.id], t.lang) : '']),
    );
  });
}

export function setPlanText(id: string, text: string) {
  update((s) => s.planDraft && (s.planDraft[id] = text));
}

/** The plan of the period before, to start from; a project and a range have none. */
export function copyPreviousPlan() {
  const previous = previousKey(state.period);
  const plan = previous ? state.settings.plans[previous] : undefined;
  if (!plan) {
    toast(t('planNoPrevious'));
    return;
  }
  startPlanDraft(plan);
}

/** Fields that do not read as an amount; empty is no plan. */
export function planErrors(): string[] {
  return Object.entries(state.planDraft ?? {})
    .filter(([, text]) => text.trim() !== '' && parseAmount(text) === null)
    .map(([id]) => id);
}

export function savePlan() {
  return run('plan', async () => {
    const draftTexts = state.planDraft;
    if (!draftTexts || planErrors().length > 0) return;
    const key = state.periodKey;
    const amounts: Record<string, number> = {};
    for (const [id, text] of Object.entries(draftTexts)) {
      const amount = text.trim() === '' ? null : parseAmount(text);
      if (amount) amounts[id] = amount;
    }
    const next = structuredClone(state.settings);
    // Archived categories keep the plan they had.
    const kept = Object.fromEntries(Object.entries(next.plans[key] ?? {}).filter(([id]) => !(id in draftTexts)));
    next.plans[key] = { ...kept, ...amounts };
    if (Object.keys(next.plans[key]).length === 0) delete next.plans[key];
    if (await writeConfig(next)) {
      startPlanDraft();
      toast(t('planSaved'));
    }
  });
}

// --- Notifications ---

export function setNotify(on: boolean) {
  return run(`notify`, async () => {
    const reply = await window.potok.setNotifications(TX, on);
    if (!reply.ok) {
      toast(errorText(reply));
      return;
    }
    update((s) => {
      const caps = s.reply?.caps[TX];
      if (caps) caps.notify = reply.on;
    });
  });
}

// --- CSV out ---

function download(name: string, text: string) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'budzet'}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** The period on screen in words, for the name of a file. */
function periodName(lang: Lang): string {
  const period = state.period;
  if (period.kind === 'month') return monthName(period.month, lang);
  if (period.kind === 'year') return period.year;
  if (period.kind === 'project') return '';
  return `${shortDate(period.start, lang)} – ${shortDate(period.end, lang)}`;
}

async function everything(): Promise<TxValue[]> {
  const found: TxValue[] = [];
  let beforeId: number | undefined;
  for (let page = 0; page < 200; page++) {
    const reply = await window.potok.listValues({ collection: TX, orderDir: 'desc', limit: 100, beforeId, mine: readsAll() ? undefined : true });
    if (!reply.ok) throw new Error(reply.error);
    for (const value of reply.values) {
      const parsed = asTx(value);
      if (parsed) found.push(parsed);
    }
    if (!reply.has_more || reply.values.length === 0) break;
    beforeId = reply.values[reply.values.length - 1].id;
  }
  return found.sort(byDate);
}

/** The period on screen, or every transaction, as a spreadsheet. */
export function exportCsv(scope: 'period' | 'all') {
  return run('export', async () => {
    update((s) => (s.exporting = true));
    try {
      const values = scope === 'period' ? state.txs : await everything();
      const { settings } = state;
      const lang = t.lang;
      const name = (id: string | null, list: { id: string; name: string }[]) => (id ? (list.find((x) => x.id === id)?.name ?? '') : '');
      const kindWord: Record<TxKind, string> = { expense: t('kindExpense'), income: t('kindIncome'), transfer: t('kindTransfer') };

      const lines = [
        [t('csvDate'), t('csvKind'), t('csvCategory'), t('csvAmount'), t('csvAccount'), t('csvTo'), t('csvParty'), t('csvPayee'), t('csvNote'), t('csvAuthor')],
        ...values
          .filter((v) => !v.tx.void)
          .map((v) => [
            v.tx.date,
            kindWord[v.tx.kind],
            name(v.tx.category, settings.categories),
            csvAmount(v.tx.kind === 'expense' ? -v.tx.amount : v.tx.amount, lang),
            name(v.tx.account, settings.accounts),
            name(v.tx.to, settings.accounts),
            name(v.tx.party, settings.parties),
            v.tx.payee,
            v.tx.note,
            v.creator_username ?? '',
          ]),
      ];

      const base = settings.name || state.groupName || t('appName');
      const scopeName = scope === 'all' ? t('csvAll') : periodName(lang);
      download([base, scopeName].filter(Boolean).join(' – '), toCsv(lines, separatorFor(lang)));
    } catch {
      toast(t('errorOffline'));
    } finally {
      update((s) => (s.exporting = false));
    }
  });
}
