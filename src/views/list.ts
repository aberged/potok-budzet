// The transactions of the period, newest day first, narrowed by kind,
// category, account, party or words. A tap opens one: the viewer's own to
// change, anyone's to look at.

import { html, nothing } from 'lit-html';
import { liveParties, moneyAccounts, goals, type Settings } from '../model/config';
import { day } from '../model/format';
import { signed, type TxKind } from '../model/tx';
import { openTx } from '../store/actions';
import { canWrite, noFilter, state, update, type Filter, type TxValue } from '../store/state';
import { button, empty, field, label, money, notice, segments, select, ui, type Option } from './common';
import { icon } from './icons';

const nameOf = (id: string | null, list: { id: string; name: string }[]) => (id ? (list.find((x) => x.id === id)?.name ?? '') : '');

/** What a row is called: its category, or where a transfer moved the money. */
export function txTitle(value: TxValue, settings: Settings): string {
  const t = ui.t;
  const tx = value.tx;
  if (tx.kind === 'transfer') {
    const from = nameOf(tx.account, settings.accounts) || t('noAccount');
    return `${from} → ${nameOf(tx.to, settings.accounts) || t('noAccount')}`;
  }
  return nameOf(tx.category, settings.categories) || t('noCategory');
}

function matches(value: TxValue, filter: Filter): boolean {
  const tx = value.tx;
  if (tx.void) return false;
  if (filter.kind && tx.kind !== filter.kind) return false;
  if (filter.category !== null && (tx.category ?? '') !== filter.category) return false;
  if (filter.account && tx.account !== filter.account && tx.to !== filter.account) return false;
  if (filter.party && tx.party !== filter.party) return false;
  const words = filter.text.trim().toLowerCase();
  if (words) {
    const haystack = [tx.payee, tx.note, txTitle(value, state.settings), value.creator_username ?? ''].join(' ').toLowerCase();
    if (!haystack.includes(words)) return false;
  }
  return true;
}

function setFilter(change: (filter: Filter) => void) {
  update((s) => change(s.filter));
}

function filters() {
  const t = ui.t;
  const { settings, filter } = state;
  const kinds: Option<TxKind | 'all'>[] = [
    { value: 'all', label: t('all') },
    { value: 'expense', label: label('expense') },
    { value: 'income', label: label('income') },
  ];
  const accounts = [...moneyAccounts(settings), ...goals(settings)];
  if (accounts.length > 0) kinds.push({ value: 'transfer', label: t('transfers') });

  const categories = settings.categories.filter((c) => !filter.kind || filter.kind === c.kind);
  const parties = liveParties(settings);
  const narrowed = JSON.stringify(filter) !== JSON.stringify(noFilter());

  return html`<div class="pb-filters" id="filters">
    ${segments(filter.kind ?? 'all', kinds, (value) => setFilter((f) => {
      f.kind = value === 'all' ? null : value;
      if (f.kind === 'transfer') f.category = null;
    }), 'filter-kind', t('filterKind'))}
    <div class="pb-filter-row">
      ${filter.kind !== 'transfer'
        ? select(
            filter.category === null ? '*' : filter.category,
            [
              { value: '*', label: t('allCategories') },
              ...categories.map((c) => ({ value: c.id, label: c.name || t('unnamed') })),
              { value: '', label: t('noCategory') },
            ],
            (value) => setFilter((f) => (f.category = value === '*' ? null : value)),
            { id: 'filter-category', label: t('category'), className: 'pb-grow' },
          )
        : nothing}
      ${accounts.length > 0
        ? select(
            filter.account ?? '*',
            [{ value: '*', label: t('allAccounts') }, ...accounts.map((a) => ({ value: a.id, label: a.name }))],
            (value) => setFilter((f) => (f.account = value === '*' ? null : value)),
            { id: 'filter-account', label: t('account'), className: 'pb-grow' },
          )
        : nothing}
      ${parties.length > 0
        ? select(
            filter.party ?? '*',
            [{ value: '*', label: t('allParties', { parties: label('parties') }) }, ...parties.map((p) => ({ value: p.id, label: p.name }))],
            (value) => setFilter((f) => (f.party = value === '*' ? null : value)),
            { id: 'filter-party', label: label('party'), className: 'pb-grow' },
          )
        : nothing}
    </div>
    <div class="pb-filter-row">
      ${field(filter.text, (value) => setFilter((f) => (f.text = value)), {
        id: 'filter-text',
        type: 'search',
        placeholder: t('searchPlaceholder'),
        className: 'pb-grow',
      })}
      ${narrowed ? button(t('clearFilters'), () => update((s) => (s.filter = noFilter())), { kind: 'text', small: true, icon: 'close', id: 'filter-clear' }) : nothing}
    </div>
  </div>`;
}

export function txRow(value: TxValue) {
  const t = ui.t;
  const { settings } = state;
  const tx = value.tx;
  const amount = signed(tx);
  const parts = [
    tx.payee,
    tx.kind !== 'transfer' ? nameOf(tx.account, settings.accounts) : '',
    nameOf(tx.party, settings.parties),
    value.creator_username ? t('byAuthor', { name: value.creator_username }) : '',
  ].filter(Boolean);

  return html`<li>
    <button type="button" class="pb-row pb-row-button" id="tx-${value.id}" @click=${() => openTx(value)}>
      <span class="pb-row-icon pb-kind-${tx.kind}" aria-hidden="true">${icon(tx.kind === 'income' ? 'income' : tx.kind === 'expense' ? 'expense' : 'transfer', 'size-4')}</span>
      <span class="pb-row-main">
        <span class="pb-row-title">${txTitle(value, settings)}${tx.rec ? html` ${icon('repeat', 'size-3.5 pb-inline-icon pb-muted')}` : nothing}</span>
        ${parts.length > 0 ? html`<span class="pb-row-sub">${parts.join(' · ')}</span>` : nothing}
        ${tx.note ? html`<span class="pb-row-note">${tx.note}</span>` : nothing}
      </span>
      <span class="pb-row-amount ${amount > 0 ? 'pb-positive' : ''}">${tx.kind === 'transfer' ? money(tx.amount) : money(amount, { sign: true })}</span>
    </button>
  </li>`;
}

export function listView() {
  const t = ui.t;

  if (state.txFailed && !state.txLoaded) return html`<div class="pb-column">${notice(t('txFailed'), 'warning', 'tx-failed')}</div>`;
  if (!state.txLoaded) return html`<div class="pb-column"><div class="pb-skeleton" aria-hidden="true"></div></div>`;

  const shown = state.txs.filter((v) => matches(v, state.filter));
  const days: [string, TxValue[]][] = [];
  for (const value of shown) {
    const last = days[days.length - 1];
    if (last && last[0] === value.tx.date) last[1].push(value);
    else days.push([value.tx.date, [value]]);
  }
  const total = shown.reduce((sum, v) => sum + signed(v.tx), 0);

  return html`<div class="pb-column" id="tx-list-screen">
    ${filters()}
    ${state.txCapped ? notice(t('txCapped'), 'info', 'tx-capped') : nothing}
    ${shown.length === 0
      ? empty('list', t('noTxTitle'), state.txs.length > 0 ? t('noTxFiltered') : canWrite() ? t('noTxWrite') : t('noTxRead'), 'tx-empty')
      : html`<div class="pb-list-summary" id="tx-summary">
            <span>${t.plural('transactions', shown.length)}</span>
            <strong>${money(total, { sign: true })}</strong>
          </div>
          <div class="pb-days" id="tx-days">
            ${days.map(
              ([date, values]) => html`<section class="pb-day" id="day-${date}">
                <header class="pb-day-head">
                  <span>${day(date, t.lang)}</span>
                  <span class="pb-muted">${money(values.reduce((sum, v) => sum + signed(v.tx), 0), { sign: true })}</span>
                </header>
                <ul class="pb-rows" role="list">
                  ${values.map(txRow)}
                </ul>
              </section>`,
            )}
          </div>`}
  </div>`;
}
