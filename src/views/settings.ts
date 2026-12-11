// For editors: the budget's name, currency and period, what it uses and its
// own words; its categories, accounts and goals, parties and recurring items;
// and who writes and reads. Saving writes the config, and with it the rule
// Potok checks every transaction against.

import { html, nothing, type TemplateResult } from 'lit-html';
import {
  ACCOUNT_KINDS,
  CURRENCIES,
  EVERY,
  FEATURES,
  LABELS,
  MAX_ACCOUNTS,
  MAX_CATEGORIES,
  MAX_PARTIES,
  MAX_RECURRING,
  settingsProblems,
  type Account,
  type Kind,
  type Settings,
} from '../model/config';
import { currencyLabel } from '../model/format';
import { newId } from '../model/ids';
import { PERIOD_KINDS } from '../model/period';
import { cancelSettings, confirm, editSettings, saveSettings, settingsTab } from '../store/actions';
import { state, update, type SettingsTab } from '../store/state';
import { button, card, cardHead, field, iconButton, kindLabel, label, moneyField, notice, rolePicker, segments, select, toggle, ui, type Option } from './common';

const TABS: SettingsTab[] = ['general', 'categories', 'accounts', 'parties', 'recurring', 'access'];

const change = editSettings;

function archiveButton(archived: boolean, id: string, onToggle: () => void) {
  const t = ui.t;
  return iconButton(archived ? 'restore' : 'archive', archived ? t('restore') : t('archive'), onToggle, { id, active: archived });
}

function removeButton(id: string, text: string, onRemove: () => void) {
  return iconButton('trash', ui.t('delete'), () => confirm(text, onRemove), { id });
}

// --- General ---

function generalTab(s: Settings) {
  const t = ui.t;
  const currencies = CURRENCIES.includes(s.currency) ? CURRENCIES : [...CURRENCIES, s.currency];

  return html`${card(
      html`<div class="pb-form">
        ${field(s.name, (value) => change((d) => (d.name = value)), { id: 'settings-name', label: t('budgetName'), maxlength: 80, placeholder: state.groupName })}
        ${select(s.currency, currencies.map((code) => ({ value: code, label: code })), (value) => change((d) => (d.currency = value)), {
          id: 'settings-currency',
          label: t('currency'),
        })}
        <div class="pb-labelled">
          <span class="pb-label">${t('periodDefault')}</span>
          ${segments(
            s.period.kind,
            PERIOD_KINDS.map((kind) => ({ value: kind, label: t(`period_${kind}`) })),
            (value) => change((d) => (d.period = { kind: value, start: d.period.start, end: d.period.end })),
            'settings-period',
            t('periodKind'),
          )}
          <span class="pb-hint">${t('periodDefaultHint')}</span>
          <span class="pb-hint">${t(`periodHint_${s.period.kind}`)}</span>
        </div>
        ${s.period.kind === 'project'
          ? html`<div class="pb-form-row">
              ${field(s.period.start ?? '', (value) => change((d) => (d.period.start = value || null)), { id: 'settings-start', label: t('projectStart'), type: 'date' })}
              ${field(s.period.end ?? '', (value) => change((d) => (d.period.end = value || null)), { id: 'settings-end', label: t('projectEnd'), type: 'date' })}
            </div>`
          : nothing}
      </div>`,
      { id: 'settings-basics' },
    )}
    ${card(
      html`${cardHead(t('featuresTitle'), 'settings')}
        <div class="pb-form">
          ${FEATURES.map((key) =>
            toggle(s.features[key], t(`feature_${key}`), (value) => change((d) => (d.features[key] = value)), {
              id: `settings-feature-${key}`,
              hint: t(`featureHint_${key}`),
            }),
          )}
        </div>`,
      { id: 'settings-features' },
    )}
    ${card(
      html`${cardHead(t('labelsTitle'), 'edit')}
        <p class="pb-hint">${t('labelsHint')}</p>
        <div class="pb-form pb-form-grid">
          ${LABELS.map((key) =>
            field(s.labels[key], (value) => change((d) => (d.labels[key] = value)), {
              id: `settings-label-${key}`,
              label: t(`labelOf_${key}`),
              placeholder: t(key),
              maxlength: 40,
            }),
          )}
        </div>`,
      { id: 'settings-labels' },
    )}`;
}

// --- Categories ---

function categoryList(s: Settings, kind: Kind, tried: boolean) {
  const t = ui.t;
  const rows = s.categories.map((c, index) => ({ c, index })).filter(({ c }) => c.kind === kind);

  return card(
    html`${cardHead(kindLabel(kind), kind === 'income' ? 'income' : 'expense')}
      <ul class="pb-edit-rows" role="list" id="settings-categories-${kind}">
        ${rows.map(
          ({ c, index }) => html`<li class="pb-edit-row ${c.archived ? 'pb-off' : ''}" id="settings-category-${c.id}">
            ${field(c.name, (value) => change((d) => (d.categories[index].name = value)), {
              id: `settings-category-name-${c.id}`,
              placeholder: t('categoryName'),
              maxlength: 60,
              className: 'pb-grow',
              error: tried && c.name.trim() === '',
            })}
            ${archiveButton(c.archived, `settings-category-archive-${c.id}`, () => change((d) => (d.categories[index].archived = !c.archived)))}
            ${removeButton(`settings-category-delete-${c.id}`, t('deleteCategoryConfirm', { name: c.name || t('unnamed') }), () =>
              change((d) => d.categories.splice(index, 1)),
            )}
          </li>`,
        )}
      </ul>
      <div>
        ${button(t('addCategory'), () => change((d) => d.categories.push({ id: newId(), kind, name: '', archived: false })), {
          kind: 'soft',
          small: true,
          icon: 'plus',
          id: `settings-add-category-${kind}`,
          disabled: s.categories.length >= MAX_CATEGORIES,
        })}
      </div>`,
    { id: `settings-card-categories-${kind}` },
  );
}

function categoriesTab(s: Settings, tried: boolean) {
  return html`<p class="pb-hint">${ui.t('categoriesHint')}</p>
    ${categoryList(s, 'expense', tried)} ${categoryList(s, 'income', tried)}`;
}

// --- Accounts and goals ---

function accountRow(s: Settings, a: Account, index: number, tried: boolean) {
  const t = ui.t;
  const cur = currencyLabel(s.currency, t.lang);
  const goal = a.kind === 'goal';
  const kinds: Option<Account['kind']>[] = ACCOUNT_KINDS.filter((k) => k !== 'goal').map((k) => ({ value: k, label: t(`account_${k}`) }));

  return html`<li class="pb-edit-card ${a.archived ? 'pb-off' : ''}" id="settings-account-${a.id}">
    <div class="pb-edit-row">
      ${field(a.name, (value) => change((d) => (d.accounts[index].name = value)), {
        id: `settings-account-name-${a.id}`,
        label: goal ? t('goalName') : t('accountName'),
        maxlength: 60,
        className: 'pb-grow',
        error: tried && a.name.trim() === '',
      })}
      ${goal ? nothing : select(a.kind, kinds, (value) => change((d) => (d.accounts[index].kind = value)), { id: `settings-account-kind-${a.id}`, label: t('accountKind') })}
    </div>
    <div class="pb-edit-row">
      ${goal
        ? moneyField(a.target, (value) => change((d) => (d.accounts[index].target = value)), {
            id: `settings-goal-target-${a.id}`,
            label: t('goalTarget'),
            suffix: cur,
            className: 'pb-grow',
          })
        : nothing}
      ${goal
        ? field(a.due ?? '', (value) => change((d) => (d.accounts[index].due = value || null)), { id: `settings-goal-due-${a.id}`, label: t('goalDueDay'), type: 'date' })
        : nothing}
      ${moneyField(a.opening, (value) => change((d) => (d.accounts[index].opening = value)), {
        id: `settings-account-opening-${a.id}`,
        label: goal ? t('goalOpening') : t('accountOpening'),
        suffix: cur,
        negative: !goal,
        className: 'pb-grow',
      })}
      <div class="pb-edit-tools">
        ${archiveButton(a.archived, `settings-account-archive-${a.id}`, () => change((d) => (d.accounts[index].archived = !a.archived)))}
        ${removeButton(`settings-account-delete-${a.id}`, t('deleteAccountConfirm', { name: a.name || t('unnamed') }), () => change((d) => d.accounts.splice(index, 1)))}
      </div>
    </div>
  </li>`;
}

function accountsTab(s: Settings, tried: boolean) {
  const t = ui.t;
  const rows = s.accounts.map((a, index) => ({ a, index }));
  const add = (kind: Account['kind']) =>
    change((d) => d.accounts.push({ id: newId(), name: '', kind, opening: 0, target: 0, due: null, archived: false }));
  const full = s.accounts.length >= MAX_ACCOUNTS;

  return html`${!s.features.accounts && !s.features.goals ? notice(t('accountsOff'), 'info', 'settings-accounts-off') : nothing}
    ${s.features.accounts
      ? card(
          html`${cardHead(t('accountsTitle'), 'bank')}
            <p class="pb-hint">${t('accountsHint')}</p>
            <ul class="pb-edit-rows" role="list" id="settings-accounts">
              ${rows.filter(({ a }) => a.kind !== 'goal').map(({ a, index }) => accountRow(s, a, index, tried))}
            </ul>
            <div>${button(t('addAccount'), () => add('bank'), { kind: 'soft', small: true, icon: 'plus', id: 'settings-add-account', disabled: full })}</div>`,
          { id: 'settings-card-accounts' },
        )
      : nothing}
    ${s.features.goals
      ? card(
          html`${cardHead(t('goalsTitle'), 'goal')}
            <p class="pb-hint">${t('goalsHint')}</p>
            <ul class="pb-edit-rows" role="list" id="settings-goals">
              ${rows.filter(({ a }) => a.kind === 'goal').map(({ a, index }) => accountRow(s, a, index, tried))}
            </ul>
            <div>${button(t('addGoal'), () => add('goal'), { kind: 'soft', small: true, icon: 'plus', id: 'settings-add-goal', disabled: full })}</div>`,
          { id: 'settings-card-goals' },
        )
      : nothing}`;
}

// --- Parties ---

let bulkText = '';
let bulkAmount = 0;

function partiesTab(s: Settings, tried: boolean) {
  const t = ui.t;
  const cur = currencyLabel(s.currency, t.lang);
  const every: Option<'month' | 'year'>[] = [
    { value: 'month', label: t('everyMonth') },
    { value: 'year', label: t('everyYear') },
  ];

  const addMany = () => {
    const names = bulkText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, MAX_PARTIES - s.parties.length);
    if (names.length === 0) return;
    change((d) => {
      for (const name of names) d.parties.push({ id: newId(), name: name.slice(0, 80), expected: bulkAmount, every: 'month', archived: false });
    });
    bulkText = '';
  };

  return html`${!s.features.parties ? notice(t('partiesOff', { parties: label('parties') }), 'info', 'settings-parties-off') : nothing}
    ${card(
      html`${cardHead(label('parties'), 'people', html`<span class="pb-count">${s.parties.length}</span>`)}
        <p class="pb-hint">${t('partiesHint')}</p>
        <ul class="pb-edit-rows" role="list" id="settings-parties">
          ${s.parties.map(
            (p, index) => html`<li class="pb-edit-row pb-edit-row-wrap ${p.archived ? 'pb-off' : ''}" id="settings-party-${p.id}">
              ${field(p.name, (value) => change((d) => (d.parties[index].name = value)), {
                id: `settings-party-name-${p.id}`,
                placeholder: label('party'),
                maxlength: 80,
                className: 'pb-grow',
                error: tried && p.name.trim() === '',
              })}
              ${moneyField(p.expected, (value) => change((d) => (d.parties[index].expected = value)), {
                id: `settings-party-expected-${p.id}`,
                placeholder: t('expected'),
                suffix: cur,
                className: 'pb-party-amount',
              })}
              ${select(p.every, every, (value) => change((d) => (d.parties[index].every = value)), { id: `settings-party-every-${p.id}` })}
              ${archiveButton(p.archived, `settings-party-archive-${p.id}`, () => change((d) => (d.parties[index].archived = !p.archived)))}
              ${removeButton(`settings-party-delete-${p.id}`, t('deletePartyConfirm', { name: p.name || t('unnamed') }), () => change((d) => d.parties.splice(index, 1)))}
            </li>`,
          )}
        </ul>
        <div class="pb-bulk" id="settings-parties-bulk">
          ${field(bulkText, (value) => {
            bulkText = value;
            update(() => {});
          }, { id: 'settings-parties-bulk-names', label: t('addManyParties', { parties: label('parties') }), multiline: true, placeholder: t('addManyPlaceholder'), maxlength: 20_000 })}
          <div class="pb-form-row">
            ${moneyField(bulkAmount, (value) => (bulkAmount = value), { id: 'settings-parties-bulk-amount', label: t('expectedMonthly'), suffix: cur, className: 'pb-grow' })}
            ${button(t('addParties'), () => addMany(), { kind: 'soft', icon: 'plus', id: 'settings-parties-bulk-add', disabled: s.parties.length >= MAX_PARTIES })}
          </div>
        </div>`,
      { id: 'settings-card-parties' },
    )}`;
}

// --- Recurring ---

function recurringTab(s: Settings, tried: boolean) {
  const t = ui.t;
  const cur = currencyLabel(s.currency, t.lang);
  const days: Option<string>[] = Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));
  const accounts = s.features.accounts ? s.accounts.filter((a) => !a.archived && a.kind !== 'goal') : [];
  const parties = s.features.parties ? s.parties.filter((p) => !p.archived) : [];

  const rows = s.recurring.map((r, index) => {
    const categories = s.categories.filter((c) => c.kind === r.kind && (!c.archived || c.id === r.category));
    return html`<li class="pb-edit-card ${r.archived ? 'pb-off' : ''}" id="settings-recurring-${r.id}">
      <div class="pb-edit-row">
        ${field(r.title, (value) => change((d) => (d.recurring[index].title = value)), {
          id: `settings-recurring-title-${r.id}`,
          label: t('recurringTitle'),
          maxlength: 80,
          className: 'pb-grow',
          error: tried && r.title.trim() === '',
        })}
        ${select(r.kind, [{ value: 'expense', label: label('expense') }, { value: 'income', label: label('income') }] as Option<Kind>[], (value) =>
          change((d) => {
            d.recurring[index].kind = value;
            d.recurring[index].category = d.categories.find((c) => c.kind === value && !c.archived)?.id ?? null;
          }), { id: `settings-recurring-kind-${r.id}`, label: t('kind') })}
      </div>
      <div class="pb-edit-row pb-edit-row-wrap">
        ${moneyField(r.amount, (value) => change((d) => (d.recurring[index].amount = value)), {
          id: `settings-recurring-amount-${r.id}`,
          label: t('amount'),
          suffix: cur,
          className: 'pb-grow',
          error: tried && !r.archived && r.amount <= 0,
        })}
        ${select(r.category ?? '', [...categories.map((c) => ({ value: c.id, label: c.name || t('unnamed') })), { value: '', label: t('noCategory') }], (value) =>
          change((d) => (d.recurring[index].category = value || null)), { id: `settings-recurring-category-${r.id}`, label: t('category'), className: 'pb-grow' })}
        ${accounts.length > 0
          ? select(r.account ?? '', [...accounts.map((a) => ({ value: a.id, label: a.name })), { value: '', label: t('noAccount') }], (value) =>
              change((d) => (d.recurring[index].account = value || null)), { id: `settings-recurring-account-${r.id}`, label: t('account') })
          : nothing}
        ${parties.length > 0
          ? select(r.party ?? '', [{ value: '', label: t('noParty') }, ...parties.map((p) => ({ value: p.id, label: p.name }))], (value) =>
              change((d) => (d.recurring[index].party = value || null)), { id: `settings-recurring-party-${r.id}`, label: label('party') })
          : nothing}
      </div>
      <div class="pb-edit-row pb-edit-row-wrap pb-edit-row-tight">
        ${select(r.every, EVERY.map((e) => ({ value: e, label: t(`every_${e}`) })), (value) => change((d) => (d.recurring[index].every = value)), {
          id: `settings-recurring-every-${r.id}`,
          label: t('every'),
        })}
        ${select(String(r.day), days, (value) => change((d) => (d.recurring[index].day = Number(value))), { id: `settings-recurring-day-${r.id}`, label: t('dayOfMonth') })}
        ${field(r.from, (value) => value && change((d) => (d.recurring[index].from = value)), { id: `settings-recurring-from-${r.id}`, label: t('fromMonth'), type: 'month' })}
        ${field(r.until ?? '', (value) => change((d) => (d.recurring[index].until = value || null)), { id: `settings-recurring-until-${r.id}`, label: t('untilMonth'), type: 'month' })}
      </div>
      <div class="pb-edit-row pb-edit-row-wrap pb-edit-foot">
        ${toggle(!r.archived, t('recurringActive'), (value) => change((d) => (d.recurring[index].archived = !value)), { id: `settings-recurring-active-${r.id}` })}
        ${toggle(r.remind, t('recurringRemind'), (value) => change((d) => (d.recurring[index].remind = value)), {
          id: `settings-recurring-remind-${r.id}`,
          hint: t('recurringRemindHint'),
        })}
        <div class="pb-edit-tools">
          ${removeButton(`settings-recurring-delete-${r.id}`, t('deleteRecurringConfirm', { name: r.title || t('unnamed') }), () => change((d) => d.recurring.splice(index, 1)))}
        </div>
      </div>
    </li>`;
  });

  return html`${!s.features.recurring ? notice(t('recurringOff'), 'info', 'settings-recurring-off') : nothing}
    ${card(
      html`${cardHead(t('recurringTitlePlural'), 'repeat')}
        <p class="pb-hint">${t('recurringHint')}</p>
        <ul class="pb-edit-rows" role="list" id="settings-recurring">
          ${rows}
        </ul>
        <div>
          ${button(
            t('addRecurring'),
            () =>
              change((d) =>
                d.recurring.push({
                  id: newId(),
                  title: '',
                  kind: 'expense',
                  amount: 0,
                  category: d.categories.find((c) => c.kind === 'expense' && !c.archived)?.id ?? null,
                  account: d.accounts.find((a) => !a.archived && a.kind !== 'goal')?.id ?? null,
                  party: null,
                  day: 1,
                  every: 'month',
                  from: state.today.slice(0, 7),
                  until: null,
                  remind: true,
                  archived: false,
                }),
              ),
            { kind: 'soft', small: true, icon: 'plus', id: 'settings-add-recurring', disabled: s.recurring.length >= MAX_RECURRING },
          )}
        </div>`,
      { id: 'settings-card-recurring' },
    )}`;
}

// --- Access ---

function accessTab(s: Settings) {
  const t = ui.t;
  return card(
    html`${cardHead(t('accessTitle'), 'lock')}
      <div class="pb-form">
        <div class="pb-labelled">
          <span class="pb-label">${t('whoWrites')}</span>
          ${rolePicker('settings-write', s.write, (keys) => change((d) => (d.write = keys)))}
          <span class="pb-hint">${t('writesHint')}</span>
        </div>
        <div class="pb-labelled">
          <span class="pb-label">${t('whoReads')}</span>
          ${rolePicker('settings-read', s.read, (keys) => change((d) => (d.read = keys)), { empty: true })}
          ${s.read.includes('everyone') ? nothing : html`<span class="pb-hint">${s.read.length === 0 ? t('readsOwnOnly') : t('readsHint')}</span>`}
        </div>
        <p class="pb-hint">${t('editorsHint')}</p>
      </div>`,
    { id: 'settings-card-access' },
  );
}

const PROBLEM_WORDS = {
  categoryName: 'problemCategoryName',
  noExpenseCategory: 'problemNoExpenseCategory',
  accountName: 'problemAccountName',
  partyName: 'problemPartyName',
  recurringTitle: 'problemRecurringTitle',
  recurringAmount: 'problemRecurringAmount',
  projectDates: 'problemProjectDates',
  noWriters: 'problemNoWriters',
} as const;

export function settingsView(tab: SettingsTab) {
  const t = ui.t;
  const draft = state.settingsDraft;
  if (!draft) return nothing;
  const tried = state.settingsTried;
  const problems = tried ? settingsProblems(draft) : [];
  const changed = JSON.stringify(draft) !== JSON.stringify(state.settings);

  const tabs: Record<SettingsTab, () => TemplateResult> = {
    general: () => generalTab(draft),
    categories: () => categoriesTab(draft, tried),
    accounts: () => accountsTab(draft, tried),
    parties: () => partiesTab(draft, tried),
    recurring: () => recurringTab(draft, tried),
    access: () => accessTab(draft),
  };

  return html`<div class="pb-column" id="settings">
    <h1 class="pb-screen-title">${t('settingsTitle')}</h1>
    <nav class="pb-settings-tabs" aria-label=${t('settingsTitle')}>
      ${segments(tab, TABS.map((key) => ({ value: key, label: key === 'parties' ? label('parties') : t(`settingsTab_${key}`) })), settingsTab, 'settings-tab', t('settingsTitle'))}
    </nav>
    ${tabs[tab]()}
    ${problems.length > 0
      ? notice(html`${problems.map((p) => html`<span class="pb-block">${t(PROBLEM_WORDS[p])}</span>`)}`, 'warning', 'settings-problems')
      : nothing}
    <div class="pb-actions-bar pb-sticky" id="settings-actions">
      ${changed ? html`<span class="pb-hint">${t('unsaved')}</span>` : nothing}
      <span class="pb-grow"></span>
      ${button(t('cancel'), cancelSettings, { kind: 'text', id: 'settings-cancel' })}
      ${button(t('save'), () => void saveSettings(), { kind: 'primary', id: 'settings-save', busy: state.busy.settings === true, disabled: !changed })}
    </div>
  </div>`;
}

