// Pieces every screen uses: buttons, fields, a switch, menus, dialogs, notices
// and the role picker, each in the shape Potok's page gives it.

import { html, nothing, type TemplateResult } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { translator, type Translate } from '../i18n';
import type { Kind, Labels } from '../model/config';
import { money as formatMoney } from '../model/format';
import { amountInput, parseAmount } from '../model/money';
import { state, update } from '../store/state';
import { icon, type IconName } from './icons';

export const ui: { t: Translate } = { t: translator('sr') };

export function setUi(lang: string) {
  ui.t = translator(lang);
}

/** An amount in the budget's currency. */
export const money = (para: number, options: { sign?: boolean } = {}) => formatMoney(para, state.settings.currency, ui.t.lang, options);

/** The budget's own word, or the app's when it has none. */
export function label(key: keyof Labels): string {
  const own = state.settings.labels[key].trim();
  if (own) return own;
  const t = ui.t;
  switch (key) {
    case 'income':
      return t('income');
    case 'expense':
      return t('expense');
    case 'parties':
      return t('parties');
    case 'party':
      return t('party');
    case 'payee':
      return t('payee');
  }
}

export const kindLabel = (kind: Kind) => label(kind);

export type ButtonKind = 'primary' | 'secondary' | 'soft' | 'text' | 'danger';

export function button(
  text: string,
  onClick: () => void,
  options: { kind?: ButtonKind; id?: string; disabled?: boolean; icon?: IconName; title?: string; busy?: boolean; small?: boolean } = {},
) {
  return html`<button
    type="button"
    id=${options.id ?? nothing}
    class="pb-button pb-button-${options.kind ?? 'text'} ${options.small ? 'pb-button-small' : ''}"
    title=${options.title ?? nothing}
    ?disabled=${options.disabled || options.busy}
    aria-busy=${options.busy ? 'true' : nothing}
    @click=${onClick}
  >
    ${options.busy ? html`<span class="pb-spinner" aria-hidden="true"></span>` : options.icon ? icon(options.icon, 'size-4') : nothing}<span
      >${text}</span
    >
  </button>`;
}

export function iconButton(
  name: IconName,
  text: string,
  onClick: (event: Event) => void,
  options: { id?: string; active?: boolean; disabled?: boolean; className?: string } = {},
) {
  return html`<button
    type="button"
    id=${options.id ?? nothing}
    class="pb-icon-button ${options.active ? 'pb-icon-button-active' : ''} ${options.className ?? ''}"
    title=${text}
    aria-label=${text}
    ?disabled=${options.disabled}
    @click=${onClick}
  >
    ${icon(name)}
  </button>`;
}

export function toggle(
  checked: boolean,
  text: string,
  onChange: (checked: boolean) => void,
  options: { id?: string; disabled?: boolean; hint?: string } = {},
) {
  return html`<label class="pb-switch ${options.disabled ? 'pb-switch-disabled' : ''}">
    <input
      type="checkbox"
      role="switch"
      id=${options.id ?? nothing}
      .checked=${live(checked)}
      ?disabled=${options.disabled}
      @change=${(event: Event) => onChange((event.target as HTMLInputElement).checked)}
    />
    <span class="pb-switch-track" aria-hidden="true"><span class="pb-switch-thumb"></span></span>
    <span class="pb-switch-text"
      ><span>${text}</span>${options.hint ? html`<span class="pb-hint">${options.hint}</span>` : nothing}</span
    >
  </label>`;
}

export function check(checked: boolean, text: string, onChange: (checked: boolean) => void, options: { id?: string; disabled?: boolean } = {}) {
  return html`<label class="pb-check ${options.disabled ? 'pb-check-disabled' : ''}">
    <input
      type="checkbox"
      id=${options.id ?? nothing}
      .checked=${live(checked)}
      ?disabled=${options.disabled}
      @change=${(event: Event) => onChange((event.target as HTMLInputElement).checked)}
    />
    <span>${text}</span>
  </label>`;
}

type FieldOptions = {
  id: string;
  label?: string;
  placeholder?: string;
  type?: 'text' | 'date' | 'month' | 'search';
  inputmode?: 'decimal' | 'numeric' | 'text';
  maxlength?: number;
  suffix?: string;
  multiline?: boolean;
  className?: string;
  error?: boolean;
  hint?: string;
  disabled?: boolean;
  onEnter?: () => void;
};

/** A labelled field; `onInput` gets the text as typed. */
export function field(value: string, onInput: (value: string) => void, options: FieldOptions) {
  const input = options.multiline
    ? html`<textarea
        id=${options.id}
        class="pb-field pb-textarea ${options.error ? 'pb-field-error' : ''}"
        rows="3"
        placeholder=${options.placeholder ?? nothing}
        maxlength=${options.maxlength ?? 1000}
        ?disabled=${options.disabled}
        .value=${live(value)}
        @input=${(event: Event) => onInput((event.target as HTMLTextAreaElement).value)}
      ></textarea>`
    : html`<input
        id=${options.id}
        type=${options.type ?? 'text'}
        inputmode=${options.inputmode ?? nothing}
        class="pb-field ${options.error ? 'pb-field-error' : ''}"
        placeholder=${options.placeholder ?? nothing}
        maxlength=${options.maxlength ?? 200}
        ?disabled=${options.disabled}
        aria-invalid=${options.error ? 'true' : nothing}
        .value=${live(value)}
        @input=${(event: Event) => onInput((event.target as HTMLInputElement).value)}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key === 'Enter' && options.onEnter) {
            event.preventDefault();
            options.onEnter();
          }
        }}
      />`;

  return html`<label class="pb-labelled ${options.className ?? ''}" for=${options.id}>
    ${options.label ? html`<span class="pb-label">${options.label}</span>` : nothing}
    ${options.suffix ? html`<span class="pb-with-suffix">${input}<span class="pb-suffix">${options.suffix}</span></span>` : input}
    ${options.hint ? html`<span class="pb-hint">${options.hint}</span>` : nothing}
  </label>`;
}

/**
 * An amount field that takes the amount as it is typed. Its text is written
 * back only when the amount changes, and not with `live`, so a comma typed on
 * the way to "1,5" stays. Empty is zero; what does not read as an amount goes
 * back to the last good one when the field is left.
 */
export function moneyField(value: number, onChange: (para: number) => void, options: Omit<FieldOptions, 'type' | 'multiline'> & { negative?: boolean }) {
  const lang = ui.t.lang;
  const text = (n: number) => (n === 0 ? '' : amountInput(n, lang));
  const read = (raw: string) => (raw.trim() === '' ? 0 : parseAmount(raw, { negative: options.negative, zero: true }));
  const input = html`<input
    id=${options.id}
    type="text"
    inputmode="decimal"
    class="pb-field ${options.error ? 'pb-field-error' : ''}"
    placeholder=${options.placeholder ?? '0'}
    maxlength="20"
    ?disabled=${options.disabled}
    .value=${text(value)}
    @input=${(event: Event) => {
      const n = read((event.target as HTMLInputElement).value);
      if (n !== null && n !== value) onChange(n);
    }}
    @change=${(event: Event) => {
      const el = event.target as HTMLInputElement;
      if (read(el.value) === null) el.value = text(value);
    }}
  />`;

  return html`<label class="pb-labelled ${options.className ?? ''}" for=${options.id}>
    ${options.label ? html`<span class="pb-label">${options.label}</span>` : nothing}
    ${options.suffix ? html`<span class="pb-with-suffix">${input}<span class="pb-suffix">${options.suffix}</span></span>` : input}
    ${options.hint ? html`<span class="pb-hint">${options.hint}</span>` : nothing}
  </label>`;
}

export type Option<T extends string> = { value: T; label: string };

export function select<T extends string>(
  value: T,
  options: Option<T>[],
  onChange: (value: T) => void,
  attrs: { id: string; label?: string; className?: string; disabled?: boolean },
) {
  return html`<label class="pb-labelled ${attrs.className ?? ''}" for=${attrs.id}>
    ${attrs.label ? html`<span class="pb-label">${attrs.label}</span>` : nothing}
    <select
      id=${attrs.id}
      class="pb-select"
      ?disabled=${attrs.disabled}
      @change=${(event: Event) => onChange((event.target as HTMLSelectElement).value as T)}
    >
      ${options.map((option) => html`<option value=${option.value} ?selected=${option.value === value}>${option.label}</option>`)}
    </select>
  </label>`;
}

/** A segmented choice, as Potok's tabs: one of a few, all in sight. */
export function segments<T extends string>(value: T, options: (Option<T> & { icon?: IconName })[], onChange: (value: T) => void, id: string, labelText: string) {
  return html`<div class="pb-segments" role="radiogroup" aria-label=${labelText} id=${id}>
    ${options.map(
      (option) => html`<button
        type="button"
        role="radio"
        aria-checked=${String(option.value === value)}
        class="pb-segment ${option.value === value ? 'pb-segment-on' : ''}"
        id="${id}-${option.value}"
        @click=${() => onChange(option.value)}
      >
        ${option.icon ? icon(option.icon, 'size-4') : nothing}<span>${option.label}</span>
      </button>`,
    )}
  </div>`;
}

/** A menu that opens under its button; one at a time in the whole app. */
export function menu(id: string, trigger: TemplateResult, items: TemplateResult | TemplateResult[], align: 'left' | 'right' = 'right') {
  const open = state.menu === id;

  return html`<div class="pb-menu-anchor">
    <div
      @click=${(event: Event) => {
        event.stopPropagation();
        update((s) => (s.menu = open ? null : id));
      }}
    >
      ${trigger}
    </div>
    ${open
      ? html`<div class="pb-menu pb-menu-${align}" role="menu" id="${id}-menu" @click=${(event: Event) => event.stopPropagation()}>
          ${items}
        </div>`
      : nothing}
  </div>`;
}

export function menuItem(text: string, onClick: () => void, options: { danger?: boolean; icon?: IconName; id?: string; disabled?: boolean } = {}) {
  return html`<button
    type="button"
    role="menuitem"
    id=${options.id ?? nothing}
    class="pb-menu-item ${options.danger ? 'pb-menu-item-danger' : ''}"
    ?disabled=${options.disabled}
    @click=${() => {
      update((s) => (s.menu = null));
      onClick();
    }}
  >
    ${options.icon ? icon(options.icon, 'size-4') : nothing}<span>${text}</span>
  </button>`;
}

/** A dialog as Potok draws one: a sheet from the bottom on a phone, a card in the middle on a wide screen. */
export function dialog(title: string, body: TemplateResult, actions: TemplateResult, options: { id: string; symbol?: IconName; onClose: () => void }) {
  return html`<div class="pb-backdrop" @click=${options.onClose}>
    <div
      class="pb-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="${options.id}-title"
      id=${options.id}
      @click=${(event: Event) => event.stopPropagation()}
      @keydown=${(event: KeyboardEvent) => event.key === 'Escape' && options.onClose()}
    >
      <header class="pb-dialog-head">
        ${options.symbol ? html`<span class="pb-tile pb-tile-small" aria-hidden="true">${icon(options.symbol)}</span>` : nothing}
        <h2 id="${options.id}-title" class="pb-dialog-title">${title}</h2>
        <button type="button" class="pb-icon-button" aria-label=${ui.t('close')} @click=${options.onClose}>${icon('close')}</button>
      </header>
      ${body}
      <footer class="pb-dialog-actions">${actions}</footer>
    </div>
  </div>`;
}

const closeConfirm = () => update((s) => (s.dialog = null));

export function confirmDialog() {
  const d = state.dialog;
  if (!d) return nothing;
  const t = ui.t;

  return dialog(
    d.label ?? t('yes'),
    html`<div class="pb-dialog-body"><p>${d.text}</p></div>`,
    html`${button(t('back'), closeConfirm, { kind: 'text', id: 'confirm-no' })}
    ${button(d.label ?? t('yes'), () => {
      closeConfirm();
      d.action();
    }, { kind: d.danger ? 'danger' : 'primary', id: 'confirm-yes' })}`,
    { id: 'confirm-dialog', symbol: d.danger ? 'warning' : 'info', onClose: closeConfirm },
  );
}

export function notice(text: string | TemplateResult, kind: 'info' | 'warning' = 'info', id?: string) {
  return html`<div class="pb-notice pb-notice-${kind}" role="status" id=${id ?? nothing}>
    <span class="pb-notice-icon" aria-hidden="true">${icon(kind === 'warning' ? 'warning' : 'info', 'size-4')}</span><span>${text}</span>
  </div>`;
}

/** Roles as chips with checks; at least one stays chosen unless `empty` lets none be. */
export function rolePicker(id: string, chosen: string[], onChange: (keys: string[]) => void, options: { empty?: boolean } = {}) {
  const roles = state.roles;
  if (!roles) return html`<p class="pb-muted pb-small">${ui.t('rolesLoading')}</p>`;

  return html`<div class="pb-chips" id=${id} role="group">
    ${roles.map((role) => {
      const on = chosen.includes(role.key);
      return html`<button
        type="button"
        class="pb-chip ${on ? 'pb-chip-on' : ''}"
        aria-pressed=${String(on)}
        data-role=${role.key}
        ?disabled=${on && chosen.length === 1 && !options.empty}
        @click=${() => onChange(on ? chosen.filter((key) => key !== role.key) : [...chosen, role.key])}
      >
        ${on ? icon('check', 'size-4') : nothing}<span>${role.name}</span>
      </button>`;
    })}
  </div>`;
}

export function card(content: TemplateResult | (TemplateResult | typeof nothing)[], options: { id?: string; className?: string } = {}) {
  return html`<section class="pb-card ${options.className ?? ''}" id=${options.id ?? nothing}>${content}</section>`;
}

export function cardHead(title: string, symbol: IconName, extra: TemplateResult | typeof nothing = nothing, id?: string) {
  return html`<header class="pb-card-head">
    <span class="pb-tile pb-tile-small" aria-hidden="true">${icon(symbol)}</span>
    <h2 class="pb-card-title" id=${id ?? nothing}>${title}</h2>
    ${extra}
  </header>`;
}

export function empty(symbol: IconName, title: string, text: string, id: string, action: TemplateResult | typeof nothing = nothing) {
  return html`<div class="pb-empty" id=${id}>
    <span class="pb-tile" aria-hidden="true">${icon(symbol, 'size-6')}</span>
    <strong>${title}</strong>
    <span class="pb-muted">${text}</span>
    ${action}
  </div>`;
}
