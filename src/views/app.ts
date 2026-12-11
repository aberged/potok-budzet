// The whole app: a bar with the budget's name, the period and the tabs, then
// the overview, the transactions, the plan, the parties, the settings or the
// import, with the transaction's dialog and the toast over them. It draws in
// Potok's own look: the page's theme, its icons, its pill buttons and cards.

import { html, nothing } from 'lit-html';
import { monthName, shortDate } from '../model/format';
import { bounds } from '../model/period';
import {
  backToOverview,
  choosePeriodKind,
  exportCsv,
  go,
  newTx,
  openPlan,
  openSettings,
  setNotify,
  setRangeDate,
  shiftPeriod,
  thisPeriod,
} from '../store/actions';
import { boot } from '../store/data';
import { openImport } from '../store/importer';
import { canWrite, isEditor, readsAll, showsParties, state, txCaps, update, type Screen } from '../store/state';
import { button, confirmDialog, field, iconButton, label, menu, menuItem, notice, segments, toggle, ui, type Option } from './common';
import { icon } from './icons';
import { importView } from './import';
import { listView } from './list';
import { overviewView } from './overview';
import { partiesView } from './parties';
import { planView } from './plan';
import { settingsView } from './settings';
import { setupView } from './setup';
import { txDialog } from './tx-form';

/** The period on screen in words: "decembar 2026.", "2026.", a range's days, or the project's dates. */
export function periodLabel(): string {
  const { period } = state;
  const lang = ui.t.lang;
  if (period.kind === 'month') return monthName(period.month, lang);
  if (period.kind === 'year') return period.year;
  if (period.kind === 'range') return `${shortDate(period.start, lang)} – ${shortDate(period.end, lang)}`;
  const { start, end } = period;
  if (start && end) return `${shortDate(start, lang)} – ${shortDate(end, lang)}`;
  if (start) return ui.t('projectFrom', { day: shortDate(start, lang) });
  return ui.t('wholeProject');
}

function notifyMenu() {
  const t = ui.t;
  const caps = txCaps();
  if (!caps || caps.read !== 'all') return nothing;

  return menu(
    'notify',
    iconButton(caps.notify ? 'bellOn' : 'bell', t('notifyTitle'), () => {}, { id: 'notify-button', active: caps.notify }),
    html`<div class="pb-menu-panel" id="notify-panel">
      <strong class="pb-menu-title">${t('notifyTitle')}</strong>
      ${toggle(caps.notify, t('notifyTx'), (value) => void setNotify(value), { id: 'notify-tx', disabled: state.busy.notify === true })}
      <p class="pb-hint">${t('notifyHint')}</p>
    </div>`,
  );
}

function moreMenu() {
  const t = ui.t;
  return menu(
    'more',
    iconButton('more', t('more'), () => {}, { id: 'more-button' }),
    html`${menuItem(t('exportPeriod'), () => void exportCsv('period'), { icon: 'download', id: 'export-period', disabled: state.exporting })}
    ${menuItem(t('exportAll'), () => void exportCsv('all'), { icon: 'download', id: 'export-all', disabled: state.exporting })}
    ${canWrite() ? menuItem(t('importCsv'), openImport, { icon: 'upload', id: 'open-import' }) : nothing}`,
  );
}

function topBar() {
  const t = ui.t;
  const { settings } = state;
  const title = settings.name || state.groupName || t('appName');
  const inSettings = state.screen.kind === 'settings' || state.screen.kind === 'import';

  return html`<header class="pb-topbar" id="topbar">
    <div class="pb-topbar-row">
      ${inSettings
        ? iconButton('back', t('back'), backToOverview, { id: 'back', className: 'pb-back' })
        : html`<span class="pb-tile" aria-hidden="true">${icon('wallet', 'size-6')}</span>`}
      <div class="pb-topbar-title">
        <span class="pb-topbar-name" id="budget-name">${title}</span>
        <span class="pb-topbar-sub">${t(`template_${settings.template}`)}</span>
      </div>
      <div class="pb-topbar-actions">
        ${notifyMenu()} ${inSettings ? nothing : moreMenu()}
        ${isEditor() && !inSettings ? iconButton('settings', t('settingsTitle'), () => openSettings(), { id: 'open-settings' }) : nothing}
      </div>
    </div>
    ${inSettings ? nothing : periodBar()} ${inSettings ? nothing : tabs()}
  </header>`;
}

function periodBar() {
  const t = ui.t;
  const { period, today } = state;
  // A project shows as the range it is: its days are the project's own until one is changed.
  const active = period.kind === 'project' ? 'range' : period.kind;
  const kinds: Option<'month' | 'year' | 'range'>[] = [
    { value: 'month', label: t('period_month') },
    { value: 'year', label: t('period_year') },
    { value: 'range', label: t('period_range') },
  ];
  const current = period.kind === 'month' ? period.month === today.slice(0, 7) : period.kind === 'year' ? period.year === today.slice(0, 4) : true;
  const span = bounds(period);

  return html`<div class="pb-period" id="period">
    <div class="pb-period-kinds">${segments(active, kinds, choosePeriodKind, 'period-kind', t('periodKind'))}</div>
    <div class="pb-period-nav">
      ${active === 'range'
        ? html`<div class="pb-period-dates">
            ${field(span.first ?? '', (value) => setRangeDate('from', value), {
              id: 'period-from',
              label: t('rangeFrom'),
              type: 'date',
              className: 'pb-period-date',
            })}
            ${field(span.last ?? '', (value) => setRangeDate('to', value), {
              id: 'period-to',
              label: t('rangeTo'),
              type: 'date',
              className: 'pb-period-date',
            })}
          </div>`
        : html`${iconButton('left', t('previousPeriod'), () => shiftPeriod(-1), { id: 'period-prev' })}
            <span class="pb-period-label" id="period-label" aria-live="polite">${periodLabel()}</span>
            ${iconButton('right', t('nextPeriod'), () => shiftPeriod(1), { id: 'period-next' })}
            ${!current ? button(t('thisPeriod'), thisPeriod, { kind: 'soft', small: true, id: 'period-now' }) : nothing}`}
    </div>
  </div>`;
}

function tabs() {
  const t = ui.t;
  const screen = state.screen.kind;
  const options: { value: Screen['kind']; label: string; icon: 'chart' | 'list' | 'plan' | 'people' }[] = [
    { value: 'overview', label: t('tabOverview'), icon: 'chart' },
    { value: 'list', label: t('tabList'), icon: 'list' },
    { value: 'plan', label: t('tabPlan'), icon: 'plan' },
  ];
  if (showsParties()) {
    options.push({ value: 'parties', label: label('parties'), icon: 'people' });
  }

  return html`<nav class="pb-tabs" aria-label=${t('tabs')}>
    ${segments(screen, options, (value) => (value === 'plan' ? openPlan() : go({ kind: value } as Screen)), 'tab', t('tabs'))}
  </nav>`;
}

function screenView() {
  const screen = state.screen;
  switch (screen.kind) {
    case 'overview':
      return overviewView();
    case 'list':
      return listView();
    case 'plan':
      return planView();
    case 'parties':
      return partiesView();
    case 'settings':
      return settingsView(screen.tab);
    case 'import':
      return importView();
  }
}

function phaseView() {
  const t = ui.t;

  switch (state.phase) {
    case 'loading':
      return html`<div class="pb-loading" id="app-loading" role="status">
        <span class="pb-tile pb-pulse" aria-hidden="true">${icon('wallet', 'size-6')}</span>
        <span class="pb-muted">${t('loading')}</span>
      </div>`;
    case 'failed':
      return html`<div class="pb-column">
        ${notice(t('failed'), 'warning', 'app-failed')}
        <div>${button(t('retry'), () => void boot(ui.t), { kind: 'secondary', icon: 'repeat', id: 'app-retry' })}</div>
      </div>`;
    case 'outdated':
      return html`<div class="pb-column">${notice(t('outdated'), 'warning', 'app-outdated')}</div>`;
    case 'previewFrame':
      return html`<div class="pb-column">${notice(t('previewFrame'), 'info', 'app-preview')}</div>`;
    case 'denied':
      return html`<div class="pb-column">
        ${notice(t('membersOnly'), 'info', 'app-denied')}
        ${state.deniedGuest
          ? html`<div>${button(t('logIn'), () => void window.potok.openLogin(), { kind: 'primary', id: 'app-denied-log-in' })}</div>`
          : nothing}
      </div>`;
    case 'pending':
      return html`<div class="pb-column">
        <div class="pb-empty" id="app-pending">
          <span class="pb-tile" aria-hidden="true">${icon('wallet', 'size-6')}</span>
          <strong>${state.groupName || t('appName')}</strong>
          <span class="pb-muted">${t('setupPending')}</span>
        </div>
      </div>`;
    case 'setup':
      return setupView();
    default:
      return null;
  }
}

function fab() {
  const screen = state.screen.kind;
  if (!canWrite() || screen === 'settings' || screen === 'import' || state.draft) return nothing;
  const t = ui.t;
  return html`<button type="button" class="pb-fab" id="new-tx" @click=${() => newTx('expense')}>
    ${icon('plus', 'size-5')}<span>${t('newTx')}</span>
  </button>`;
}

function toast() {
  return state.toast
    ? html`<div class="pb-toast" role="status" id="pb-toast">
        <span class="pb-toast-icon" aria-hidden="true">${icon('check', 'size-4')}</span><span>${state.toast}</span>
      </div>`
    : nothing;
}

export function appView() {
  const phase = phaseView();
  if (phase) return html`<div class="pb-root"><main class="pb-main">${phase}</main>${toast()}</div>`;

  const closeMenu = () => state.menu && update((s) => (s.menu = null));
  const ownOnly = !readsAll() && state.screen.kind !== 'settings';

  return html`<div class="pb-root" @click=${closeMenu}>
    ${topBar()}
    <main class="pb-main">
      ${ownOnly ? html`<div class="pb-column pb-gap-bottom">${notice(ui.t('ownOnly'), 'info', 'own-only')}</div>` : nothing} ${screenView()}
    </main>
    ${fab()} ${state.draft ? txDialog(state.draft) : nothing} ${state.dialog ? confirmDialog() : nothing} ${toast()}
  </div>`;
}
