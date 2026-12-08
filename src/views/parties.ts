// The parties that pay in, a building's flats or a club's members: what each
// is expected to pay in the period, what it paid, and who still owes.

import { html, nothing } from 'lit-html';
import { liveParties } from '../model/config';
import { monthsOfPeriod } from '../model/period';
import { partyRows } from '../model/summary';
import { newTx, openSettings, showList } from '../store/actions';
import { canWrite, isEditor, state } from '../store/state';
import { meter, statTiles } from './charts';
import { button, card, empty, label, money, ui } from './common';
import { periodSummary } from './overview';

export function partiesView() {
  const t = ui.t;
  const { settings, periodKey } = state;

  if (liveParties(settings).length === 0) {
    return html`<div class="pb-column">
      ${empty(
        'people',
        label('parties'),
        t('noParties'),
        'parties-empty',
        isEditor() ? html`<div>${button(t('addParties'), () => openSettings('parties'), { kind: 'primary', icon: 'plus', id: 'parties-add' })}</div>` : nothing,
      )}
    </div>`;
  }

  const months = monthsOfPeriod(settings.period, periodKey, state.today).length;
  const rows = partyRows(settings, periodSummary(), months).sort((a, b) => b.owes - a.owes || a.party.name.localeCompare(b.party.name, undefined, { numeric: true }));
  const expected = rows.reduce((sum, r) => sum + r.expected, 0);
  const paid = rows.reduce((sum, r) => sum + r.paid, 0);
  const owing = rows.filter((r) => r.owes > 0);
  const writer = canWrite();

  return html`<div class="pb-column" id="parties-screen">
    ${statTiles([
      { id: 'parties-expected', label: t('expected'), value: money(expected) },
      { id: 'parties-paid', label: t('paid'), value: money(paid) },
      { id: 'parties-owing', label: t('owing'), value: money(Math.max(0, expected - paid)), sub: t.plural('partiesOwing', owing.length), tone: owing.length > 0 ? 'over' : undefined },
    ])}
    ${card(
      html`<ul class="pb-rows" role="list" id="parties-list">
        ${rows.map(
          (r) => html`<li class="pb-party" id="party-${r.party.id}">
            <button type="button" class="pb-party-main" @click=${() => showList({ party: r.party.id })}>
              <span class="pb-party-top">
                <strong>${r.party.name}</strong>
                <span class="pb-party-figure">${r.expected > 0 ? `${money(r.paid)} / ${money(r.expected)}` : money(r.paid)}</span>
              </span>
              ${r.expected > 0 ? meter(r.paid, r.expected, r.party.name) : nothing}
              <span class="pb-hint ${r.owes > 0 ? 'pb-warn-text' : ''}">
                ${r.expected === 0 ? t('noExpected') : r.owes > 0 ? t('owes', { amount: money(r.owes) }) : t('paidUp')}
              </span>
            </button>
            ${writer && r.owes > 0
              ? button(t('recordPayment'), () => newTx('income', { party: r.party.id, amount: r.owes }), { kind: 'soft', small: true, id: `party-pay-${r.party.id}` })
              : nothing}
          </li>`,
        )}
      </ul>`,
      { id: 'parties-card' },
    )}
  </div>`;
}
