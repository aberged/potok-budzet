// The first visit of an editor: what kind of budget this is, its name and
// currency, and who writes and reads. Saving writes the config, and with it
// the rule Potok checks every transaction against.

import { html, nothing } from 'lit-html';
import { CURRENCIES, TEMPLATE_IDS, type TemplateId } from '../model/config';
import { templateFacts } from '../model/templates';
import { chooseTemplate, saveSetup } from '../store/actions';
import { state, update } from '../store/state';
import { button, card, field, rolePicker, select, ui } from './common';
import { icon, type IconName } from './icons';

export const TEMPLATE_ICONS: Record<TemplateId, IconName> = {
  household: 'home',
  association: 'people',
  project: 'project',
  building: 'building',
  business: 'briefcase',
};

function templateCards(chosen: TemplateId | null) {
  const t = ui.t;
  return html`<div class="pb-templates" role="radiogroup" aria-label=${t('setupKind')} id="setup-templates">
    ${TEMPLATE_IDS.map((id) => {
      const on = chosen === id;
      return html`<button
        type="button"
        role="radio"
        aria-checked=${String(on)}
        class="pb-template ${on ? 'pb-template-on' : ''}"
        id="setup-template-${id}"
        @click=${() => chooseTemplate(id)}
      >
        <span class="pb-tile pb-tile-small" aria-hidden="true">${icon(TEMPLATE_ICONS[id])}</span>
        <span class="pb-template-text">
          <strong>${t(`template_${id}`)}</strong>
          <span class="pb-hint">${t(`templateHint_${id}`)}</span>
        </span>
        ${on ? html`<span class="pb-template-check" aria-hidden="true">${icon('checkCircle')}</span>` : nothing}
      </button>`;
    })}
  </div>`;
}

export function setupView() {
  const t = ui.t;
  const setup = state.setup;

  return html`<div class="pb-column" id="setup">
    <div class="pb-setup-head">
      <span class="pb-tile" aria-hidden="true">${icon('wallet', 'size-6')}</span>
      <div>
        <h1 class="pb-setup-title">${t('setupTitle')}</h1>
        <p class="pb-muted">${t('setupIntro')}</p>
      </div>
    </div>
    ${card(html`<h2 class="pb-section-title">${t('setupKind')}</h2>${templateCards(setup?.template ?? null)}`, { id: 'setup-kind' })}
    ${setup
      ? card(
          html`<div class="pb-form">
            <p class="pb-hint">${t(`templateDetails_${setup.template}`)}</p>
            ${field(setup.name, (value) => update((s) => s.setup && (s.setup.name = value)), {
              id: 'setup-name',
              label: t('budgetName'),
              placeholder: state.groupName || t('appName'),
              maxlength: 80,
            })}
            ${select(
              CURRENCIES.includes(setup.currency) ? setup.currency : 'RSD',
              CURRENCIES.map((code) => ({ value: code, label: code })),
              (value) => update((s) => s.setup && (s.setup.currency = value)),
              { id: 'setup-currency', label: t('currency') },
            )}
            <div class="pb-labelled">
              <span class="pb-label">${t('whoWrites')}</span>
              ${rolePicker('setup-write', setup.write, (keys) => update((s) => s.setup && (s.setup.write = keys)))}
            </div>
            <div class="pb-labelled">
              <span class="pb-label">${t('whoReads')}</span>
              ${rolePicker('setup-read', setup.read, (keys) => update((s) => s.setup && (s.setup.read = keys)), { empty: true })}
              ${setup.read.includes('everyone') ? nothing : html`<span class="pb-hint">${setup.read.length === 0 ? t('readsOwnOnly') : t('readsHint')}</span>`}
            </div>
            ${templateFacts(setup.template).period === 'project' ? html`<p class="pb-hint">${t('setupProjectHint')}</p>` : nothing}
            <div class="pb-actions-bar">
              <span class="pb-grow"></span>
              ${button(t('setupSave'), () => void saveSetup(), { kind: 'primary', icon: 'check', id: 'setup-save', busy: state.busy.setup === true })}
            </div>
          </div>`,
          { id: 'setup-details' },
        )
      : nothing}
  </div>`;
}
