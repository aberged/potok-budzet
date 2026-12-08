// The plan of the period: how much each category is meant to take or bring.
// Editors write it, from scratch or from the period before; the recurring
// items of a category show what is already known to come.

import { html, nothing } from 'lit-html';
import { liveCategories, planKey, planOf, type Kind } from '../model/config';
import { parseAmount } from '../model/money';
import { monthsOfPeriod } from '../model/period';
import { recurringTotal } from '../model/recurring';
import { copyPreviousPlan, planErrors, savePlan, setPlanText, startPlanDraft } from '../store/actions';
import { isEditor, state } from '../store/state';
import { periodLabel } from './app';
import { statTiles } from './charts';
import { button, card, cardHead, field, kindLabel, money, notice, ui } from './common';
import { periodSummary } from './overview';

function planned(kind: Kind): number {
  const { settings, periodKey, planDraft } = state;
  return liveCategories(settings, kind).reduce((sum, c) => {
    const text = planDraft?.[c.id];
    const amount = text !== undefined ? (text.trim() === '' ? 0 : (parseAmount(text) ?? 0)) : planOf(settings, planKey(settings, periodKey), c.id);
    return sum + amount;
  }, 0);
}

function section(kind: Kind, editing: boolean, errors: string[]) {
  const t = ui.t;
  const { settings, periodKey, planDraft } = state;
  const categories = liveCategories(settings, kind);
  if (categories.length === 0) return nothing;
  const summary = periodSummary();
  const totals = kind === 'income' ? summary.income_by : summary.expense_by;
  const months = monthsOfPeriod(settings.period, periodKey, state.today);

  return card(
    html`${cardHead(kindLabel(kind), kind === 'income' ? 'income' : 'expense', html`<span class="pb-card-figure">${money(planned(kind))}</span>`)}
      <ul class="pb-plan-rows" role="list" id="plan-${kind}">
        ${categories.map((c) => {
          const actual = totals.get(c.id)?.amount ?? 0;
          const known = recurringTotal(settings, months, kind, c.id);
          const amount = planOf(settings, planKey(settings, periodKey), c.id);
          return html`<li class="pb-plan-row" id="plan-row-${c.id}">
            <span class="pb-plan-name">
              <span>${c.name || t('unnamed')}</span>
              <span class="pb-hint">
                ${t('actualSoFar', { amount: money(actual) })}${known > 0 ? html` · ${t('recurringKnown', { amount: money(known) })}` : nothing}
              </span>
            </span>
            ${editing
              ? field(planDraft?.[c.id] ?? '', (value) => setPlanText(c.id, value), {
                  id: `plan-input-${c.id}`,
                  inputmode: 'decimal',
                  placeholder: known > 0 ? String(Math.round(known / 100)) : '0',
                  maxlength: 20,
                  className: 'pb-plan-input',
                  error: errors.includes(c.id),
                })
              : html`<span class="pb-plan-amount">${amount > 0 ? money(amount) : html`<span class="pb-muted">—</span>`}</span>`}
          </li>`;
        })}
      </ul>`,
    { id: `plan-card-${kind}` },
  );
}

export function planView() {
  const t = ui.t;
  const editing = isEditor() && state.planDraft !== null;
  const errors = editing ? planErrors() : [];
  const project = state.settings.period.kind === 'project';
  const income = planned('income');
  const expense = planned('expense');

  return html`<div class="pb-column" id="plan-screen">
    <p class="pb-muted pb-small">${t('planIntro', { period: periodLabel() })}</p>
    ${statTiles([
      { id: 'plan-income', label: kindLabel('income'), value: money(income) },
      { id: 'plan-expense', label: kindLabel('expense'), value: money(expense) },
      { id: 'plan-balance', label: t('plannedBalance'), value: money(income - expense, { sign: true }), tone: income - expense < 0 && income > 0 ? 'over' : undefined },
    ])}
    ${!isEditor() ? notice(t('planReadOnly'), 'info', 'plan-read-only') : nothing}
    ${section('expense', editing, errors)} ${section('income', editing, errors)}
    ${errors.length > 0 ? notice(t('planErrors'), 'warning', 'plan-errors') : nothing}
    ${editing
      ? html`<div class="pb-actions-bar" id="plan-actions">
          ${project ? nothing : button(t('copyPreviousPlan'), copyPreviousPlan, { kind: 'text', icon: 'copy', id: 'plan-copy' })}
          ${button(t('resetPlan'), () => startPlanDraft(), { kind: 'text', id: 'plan-reset' })}
          <span class="pb-grow"></span>
          ${button(t('savePlan'), () => void savePlan(), { kind: 'primary', id: 'plan-save', busy: state.busy.plan === true, disabled: errors.length > 0 })}
        </div>`
      : nothing}
  </div>`;
}
