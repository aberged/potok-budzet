// The budget's figures, drawn with HTML so they follow the frame's width and
// theme. A category is a row, not a colour: there are more of them than
// colours a reader can tell apart, so the plan against what was spent is a
// list of meters in one hue, and going over the plan shows in the error
// colour with an icon and its words. Only the months' income and expense are
// two series, in the first two slots of a palette checked for colour
// blindness, with a legend, a tip on each month and the same numbers as a
// table, as the lighter colour is faint on a white page.

import { html, nothing, type TemplateResult } from 'lit-html';
import { compact, monthName } from '../model/format';
import type { TrendPoint } from '../model/summary';
import { label, money, ui } from './common';
import { icon } from './icons';

export type Tile = { label: string; value: string; id: string; sub?: string; tone?: 'over' };

/** "165.046 din." as the number and, smaller, the currency, so a tile keeps the number on one line. */
function amountParts(value: string) {
  const at = value.lastIndexOf(' ');
  if (at < 0 || /\d/.test(value.slice(at + 1))) return value;
  return html`${value.slice(0, at)}<span class="pb-stat-unit"> ${value.slice(at + 1)}</span>`;
}

/** A row of headline numbers. */
export function statTiles(tiles: Tile[]) {
  return html`<div class="pb-tiles" role="list">
    ${tiles.map(
      (tile) => html`<div class="pb-stat" role="listitem" id=${tile.id}>
        <span class="pb-stat-label">${tile.label}</span>
        <span class="pb-stat-value ${tile.tone === 'over' ? 'pb-stat-over' : ''}">${amountParts(tile.value)}</span>
        ${tile.sub ? html`<span class="pb-stat-sub">${tile.sub}</span>` : nothing}
      </div>`,
    )}
  </div>`;
}

export type Meter = {
  id: string;
  label: string;
  actual: number;
  /** The plan or the target; 0 for none, when the bar reads against `scale`. */
  plan: number;
  /** What a full bar is when there is no plan: the biggest in the list. */
  scale: number;
  /** The figure under the name: "12.300 / 15.000 din.". */
  figure: string;
  /** Going over the plan is bad (spending); for income it is good and shows no warning. */
  overIsBad: boolean;
  onClick?: () => void;
};

/** One row: the name and the figure, and a bar of what was spent against the plan. */
export function meterRow(m: Meter) {
  const t = ui.t;
  const whole = Math.max(m.plan, m.actual, m.plan > 0 ? 0 : m.scale, 1);
  const within = m.plan > 0 ? Math.min(m.actual, m.plan) : m.actual;
  const over = m.plan > 0 ? Math.max(0, m.actual - m.plan) : 0;
  const warn = m.overIsBad && over > 0;
  const body = html`<span class="pb-meter-top">
      <span class="pb-meter-label">${m.label}</span>
      <span class="pb-meter-figure">${m.figure}</span>
    </span>
    <span class="pb-meter-track" aria-hidden="true">
      <span class="pb-meter-fill" style="width:${(within / whole) * 100}%"></span>
      ${over > 0 ? html`<span class="pb-meter-fill ${warn ? 'pb-meter-over' : ''}" style="width:${(over / whole) * 100}%"></span>` : nothing}
      ${m.plan > 0 && over > 0 ? html`<span class="pb-meter-mark" style="left:${(m.plan / whole) * 100}%"></span>` : nothing}
    </span>
    ${warn
      ? html`<span class="pb-meter-warn">${icon('warning', 'size-4')}<span>${t('overPlan', { amount: money(over) })}</span></span>`
      : m.plan > 0 && m.overIsBad && m.actual < m.plan
        ? html`<span class="pb-meter-left">${t('leftOfPlan', { amount: money(m.plan - m.actual) })}</span>`
        : nothing}`;

  return m.onClick
    ? html`<li><button type="button" class="pb-meter pb-meter-button" id=${m.id} @click=${m.onClick}>${body}</button></li>`
    : html`<li class="pb-meter" id=${m.id}>${body}</li>`;
}

export function meterList(rows: Meter[], id: string) {
  return html`<ul class="pb-meters" role="list" id=${id}>
    ${rows.map(meterRow)}
  </ul>`;
}

/** A single ratio against its whole: a goal against its target. */
export function meter(part: number, whole: number, text: string) {
  const share = whole > 0 ? Math.min(1, Math.max(0, part / whole)) : 0;
  return html`<div class="pb-meter-single" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(share * 100)} aria-label=${text}>
    <span class="pb-meter-track"><span class="pb-meter-fill" style="width:${share * 100}%"></span></span>
  </div>`;
}

/** Round steps for the axis: 1, 2 or 5 times a power of ten. */
function niceMax(max: number): number {
  if (max <= 0) return 100;
  const power = 10 ** Math.floor(Math.log10(max));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * power >= max) return step * power;
  return 10 * power;
}

/**
 * The months as pairs of columns, income and expense, on one axis from zero.
 * Each month is a target for the pointer and for the keyboard, with its tip.
 */
export function trendChart(points: TrendPoint[], id: string): TemplateResult {
  const t = ui.t;
  const lang = t.lang;
  const top = niceMax(Math.max(0, ...points.map((p) => Math.max(p.income, p.expense))));
  const ticks = [top, top / 2, 0];
  const short = points.length > 12;

  return html`<figure class="pb-trend" id=${id}>
    <div class="pb-legend" aria-hidden="true">
      <span class="pb-legend-item"><span class="pb-swatch pb-series-1"></span>${label('income')}</span>
      <span class="pb-legend-item"><span class="pb-swatch pb-series-2"></span>${label('expense')}</span>
    </div>
    <div class="pb-trend-plot">
      <div class="pb-trend-axis" aria-hidden="true">${ticks.map((tick) => html`<span>${compact(tick, lang)}</span>`)}</div>
      <div class="pb-trend-area">
        <div class="pb-trend-grid" aria-hidden="true">${ticks.map(() => html`<span></span>`)}</div>
        <div class="pb-trend-months">
          ${points.map(
            (p) => html`<div
              class="pb-trend-month"
              tabindex="0"
              role="img"
              aria-label=${`${monthName(p.month, lang)}: ${label('income')} ${money(p.income)}, ${label('expense')} ${money(p.expense)}`}
            >
              <div class="pb-trend-bars">
                <span class="pb-trend-bar pb-series-1" style="height:${(p.income / top) * 100}%"></span>
                <span class="pb-trend-bar pb-series-2" style="height:${(p.expense / top) * 100}%"></span>
              </div>
              <span class="pb-trend-label">${short ? monthName(p.month, lang, 'short').slice(0, 1) : monthName(p.month, lang, 'short')}</span>
              <span class="pb-tip" role="tooltip">
                <strong>${monthName(p.month, lang)}</strong>
                <span><span class="pb-swatch pb-series-1"></span>${label('income')}: ${money(p.income)}</span>
                <span><span class="pb-swatch pb-series-2"></span>${label('expense')}: ${money(p.expense)}</span>
                <span>${t('balance')}: ${money(p.income - p.expense, { sign: true })}</span>
              </span>
            </div>`,
          )}
        </div>
      </div>
    </div>
    <details class="pb-trend-table">
      <summary>${t('showTable')}</summary>
      <table class="pb-table">
      <thead>
        <tr>
          <th scope="col">${t('month')}</th>
          <th scope="col">${label('income')}</th>
          <th scope="col">${label('expense')}</th>
        </tr>
      </thead>
      <tbody>
        ${points.map(
          (p) => html`<tr>
            <th scope="row">${monthName(p.month, lang)}</th>
            <td>${money(p.income)}</td>
            <td>${money(p.expense)}</td>
          </tr>`,
        )}
      </tbody>
      </table>
    </details>
  </figure>`;
}
