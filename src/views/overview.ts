// The overview of the period: the headline numbers, the recurring items that
// wait to be confirmed, the plan against what was spent and earned, the
// accounts and the goals, and the months of the year side by side.

import { html, nothing } from 'lit-html';
import { goals, liveCategories, moneyAccounts, type Account, type AccountKind, type Kind } from '../model/config';
import { day, shortDate } from '../model/format';
import { monthsOfPeriod } from '../model/period';
import { confirmedTimes, dueItems } from '../model/recurring';
import { goalProgress, planRows, planTotal, summarize, type PeriodSummary } from '../model/summary';
import { confirmDue, newTx, openPlan, saveIntoGoal, showList } from '../store/actions';
import { canWrite, isEditor, readsAll, state } from '../store/state';
import { meter, meterList, statTiles, trendChart, type Meter } from './charts';
import { button, card, cardHead, empty, kindLabel, label, money, notice, ui } from './common';
import { icon, type IconName } from './icons';

export const ACCOUNT_ICONS: Record<AccountKind, IconName> = { cash: 'cash', bank: 'bank', card: 'card', savings: 'scale', goal: 'goal' };

export function periodSummary(): PeriodSummary {
  return summarize(
    state.txs.map((v) => v.tx),
    state.settings,
  );
}

function tiles(summary: PeriodSummary) {
  const t = ui.t;
  const { settings, periodKey } = state;
  const planned = planTotal(settings, periodKey, 'expense');
  const plannedIncome = planTotal(settings, periodKey, 'income');

  return statTiles([
    {
      id: 'tile-income',
      label: label('income'),
      value: money(summary.income),
      sub: plannedIncome > 0 ? t('ofPlan', { amount: money(plannedIncome) }) : undefined,
    },
    {
      id: 'tile-expense',
      label: label('expense'),
      value: money(summary.expense),
      sub: planned > 0 ? t('ofPlan', { amount: money(planned) }) : undefined,
      tone: planned > 0 && summary.expense > planned ? 'over' : undefined,
    },
    { id: 'tile-balance', label: t('balance'), value: money(summary.balance, { sign: true }) },
    ...(goals(settings).length > 0 ? [{ id: 'tile-saved', label: t('saved'), value: money(summary.saved, { sign: true }) }] : []),
  ]);
}

function dueCard() {
  const t = ui.t;
  const { settings, period } = state;
  if (!settings.features.recurring) return nothing;
  const months = monthsOfPeriod(period, state.today);
  const due = dueItems(settings, months, confirmedTimes(state.txs.map((v) => v.tx)), state.today, period.kind === 'month');
  if (due.length === 0) return nothing;
  const writer = canWrite();

  return card(
    html`${cardHead(t('dueTitle'), 'repeat', html`<span class="pb-count">${due.length}</span>`)}
      <ul class="pb-rows" role="list" id="due-list">
        ${due.slice(0, 12).map(
          (item) => html`<li class="pb-row" id="due-${item.rec.id}-${item.month}">
            <span class="pb-row-icon" aria-hidden="true">${icon(item.rec.kind === 'income' ? 'income' : 'expense', 'size-4')}</span>
            <span class="pb-row-main">
              <span class="pb-row-title">${item.rec.title}</span>
              <span class="pb-row-sub ${item.overdue ? 'pb-warn-text' : ''}">
                ${item.overdue ? html`${icon('warning', 'size-4 pb-inline-icon')} ` : nothing}${day(item.date, ui.t.lang)}
              </span>
            </span>
            <span class="pb-row-amount">${money(item.rec.amount)}</span>
            ${writer ? button(t('confirmDue'), () => confirmDue(item), { kind: 'soft', small: true, id: `confirm-${item.rec.id}-${item.month}` }) : nothing}
          </li>`,
        )}
      </ul>
      ${due.length > 12 ? html`<p class="pb-hint">${t('dueMore', { n: due.length - 12 })}</p>` : nothing}`,
    { id: 'due-card' },
  );
}

function planCard(summary: PeriodSummary, kind: Kind) {
  const t = ui.t;
  const { settings, periodKey } = state;
  const rows = planRows(settings, periodKey, summary, kind);
  const total = kind === 'income' ? summary.income : summary.expense;
  const planned = planTotal(settings, periodKey, kind);
  if (rows.every((r) => r.actual === 0 && r.plan === 0) && kind === 'income' && total === 0) return nothing;

  const scale = Math.max(1, ...rows.map((r) => r.actual));
  const meters: Meter[] = rows
    .filter((r) => r.actual > 0 || r.plan > 0)
    .map((r) => ({
      id: `${kind}-row-${r.category?.id ?? 'none'}`,
      label: r.category ? r.category.name || t('unnamed') : t('noCategory'),
      actual: r.actual,
      plan: r.plan,
      scale,
      figure: r.plan > 0 ? `${money(r.actual)} / ${money(r.plan)}` : money(r.actual),
      overIsBad: kind === 'expense',
      onClick: () => showList({ kind, category: r.category?.id ?? '' }),
    }));

  const head = cardHead(
    kindLabel(kind),
    kind === 'income' ? 'income' : 'expense',
    html`<span class="pb-card-figure">${planned > 0 ? `${money(total)} / ${money(planned)}` : money(total)}</span>`,
    `${kind}-title`,
  );

  if (meters.length === 0) {
    return card(
      html`${head}
        <p class="pb-muted pb-small">${kind === 'expense' ? t('noExpenseYet') : t('noIncomeYet')}</p>
        ${isEditor() && planned === 0 && liveCategories(settings, kind).length > 0
          ? html`<div>${button(t('makePlan'), openPlan, { kind: 'soft', small: true, icon: 'plan', id: `${kind}-make-plan` })}</div>`
          : nothing}`,
      { id: `${kind}-card` },
    );
  }

  return card(
    html`${head} ${meterList(meters, `${kind}-meters`)}
    ${isEditor() && planned === 0 && kind === 'expense'
      ? html`<p class="pb-hint">${t('planHint')} ${button(t('makePlan'), openPlan, { kind: 'text', small: true, id: 'expense-make-plan' })}</p>`
      : nothing}`,
    { id: `${kind}-card` },
  );
}

function balanceOf(account: Account): number | null {
  return state.totals.status === 'ready' ? (state.totals.balances.get(account.id) ?? account.opening) : null;
}

function accountsCard(summary: PeriodSummary) {
  const t = ui.t;
  const accounts = moneyAccounts(state.settings);
  if (accounts.length === 0 || !readsAll()) return nothing;
  const known = accounts.map(balanceOf);
  const total = known.every((b) => b !== null) ? known.reduce<number>((sum, b) => sum + (b ?? 0), 0) : null;

  return card(
    html`${cardHead(t('accountsTitle'), 'bank', total !== null ? html`<span class="pb-card-figure">${money(total)}</span>` : nothing)}
      <ul class="pb-rows" role="list" id="accounts-list">
        ${accounts.map((account, index) => {
          const balance = known[index];
          const net = summary.net.get(account.id) ?? 0;
          return html`<li>
            <button type="button" class="pb-row pb-row-button" id="account-${account.id}" @click=${() => showList({ account: account.id })}>
              <span class="pb-row-icon" aria-hidden="true">${icon(ACCOUNT_ICONS[account.kind], 'size-4')}</span>
              <span class="pb-row-main">
                <span class="pb-row-title">${account.name}</span>
                ${net !== 0 ? html`<span class="pb-row-sub">${t('inPeriod', { amount: money(net, { sign: true }) })}</span>` : nothing}
              </span>
              <span class="pb-row-amount ${balance !== null && balance < 0 ? 'pb-negative' : ''}"
                >${balance === null ? html`<span class="pb-muted">…</span>` : money(balance)}</span
              >
            </button>
          </li>`;
        })}
      </ul>
      ${state.totals.status === 'failed' ? html`<p class="pb-hint">${t('totalsFailed')}</p>` : nothing}`,
    { id: 'accounts-card' },
  );
}

function goalsCard() {
  const t = ui.t;
  const list = goals(state.settings);
  if (list.length === 0 || !readsAll()) return nothing;
  const writer = canWrite();

  return card(
    html`${cardHead(t('goalsTitle'), 'goal')}
      <ul class="pb-goals" role="list" id="goals-list">
        ${list.map((goal) => {
          const balance = balanceOf(goal);
          if (balance === null) return html`<li class="pb-goal pb-muted">${goal.name} …</li>`;
          const p = goalProgress(goal, balance, state.today);
          return html`<li class="pb-goal" id="goal-${goal.id}">
            <div class="pb-goal-top">
              <strong>${goal.name}</strong>
              <span class="pb-goal-figure">${p.target > 0 ? `${money(p.saved)} / ${money(p.target)}` : money(p.saved)}</span>
            </div>
            ${p.target > 0 ? meter(p.saved, p.target, goal.name) : nothing}
            <div class="pb-goal-bottom">
              <span class="pb-hint">
                ${p.reached
                  ? html`${icon('checkCircle', 'size-4 pb-inline-icon')} ${t('goalReached')}`
                  : p.perMonth && goal.due
                    ? t('goalPerMonth', { amount: money(p.perMonth), day: shortDate(goal.due, ui.t.lang) })
                    : goal.due
                      ? t('goalDue', { day: shortDate(goal.due, ui.t.lang) })
                      : p.target > 0
                        ? t('goalLeft', { amount: money(p.left) })
                        : nothing}
              </span>
              ${writer ? button(t('saveIntoGoal'), () => saveIntoGoal(goal.id), { kind: 'soft', small: true, icon: 'plus', id: `goal-save-${goal.id}` }) : nothing}
            </div>
          </li>`;
        })}
      </ul>`,
    { id: 'goals-card' },
  );
}

function trendCard() {
  const t = ui.t;
  if (!readsAll()) return nothing;
  const totals = state.totals;
  if (totals.status !== 'ready') {
    return card(html`${cardHead(t('trendTitle'), 'chart')}<div class="pb-skeleton-chart" aria-hidden="true"></div>`, { id: 'trend-card' });
  }
  if (totals.trend.every((p) => p.income === 0 && p.expense === 0)) return nothing;
  const { period } = state;
  const title =
    period.kind === 'project'
      ? t('trendProject')
      : period.kind === 'range'
        ? t('trendRange')
        : t('trendYear', { year: period.kind === 'month' ? period.month.slice(0, 4) : period.year });
  return card(html`${cardHead(title, 'chart')} ${trendChart(totals.trend, 'trend')}`, { id: 'trend-card' });
}

export function overviewView() {
  const t = ui.t;

  if (state.txFailed && !state.txLoaded) {
    return html`<div class="pb-column">${notice(t('txFailed'), 'warning', 'tx-failed')}</div>`;
  }
  if (!state.txLoaded) {
    return html`<div class="pb-column">
      <div class="pb-skeleton" aria-hidden="true"></div>
      <div class="pb-skeleton" aria-hidden="true"></div>
    </div>`;
  }

  const summary = periodSummary();
  const nothingYet = summary.count === 0 && state.txs.length === 0;

  return html`<div class="pb-column" id="overview">
    ${tiles(summary)} ${dueCard()}
    ${nothingYet && canWrite()
      ? empty('wallet', t('emptyTitle'), t('emptyText'), 'overview-empty', html`<div class="pb-empty-actions">
          ${button(t('newExpense'), () => newTx('expense'), { kind: 'primary', icon: 'expense', id: 'empty-expense' })}
          ${button(t('newIncome'), () => newTx('income'), { kind: 'secondary', icon: 'income', id: 'empty-income' })}
        </div>`)
      : nothing}
    ${planCard(summary, 'expense')} ${planCard(summary, 'income')} ${accountsCard(summary)} ${goalsCard()} ${trendCard()}
  </div>`;
}
