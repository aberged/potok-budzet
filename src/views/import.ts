// Bringing a bank statement in, in four steps: the file, its columns, a look
// at every row with its category, and the writes.

import { html, nothing } from 'lit-html';
import { liveCategories, liveParties, moneyAccounts, type Kind } from '../model/config';
import { shortDate } from '../model/format';
import { backToMapping, closeImport, editItem, editMapping, readFile, readRows, setImportAccount, stopImport, writeRows } from '../store/importer';
import { state } from '../store/state';
import { button, card, cardHead, check, label, money, notice, select, toggle, ui, type Option } from './common';
import { icon } from './icons';

function fileStep() {
  const t = ui.t;
  return card(
    html`${cardHead(t('importTitle'), 'upload')}
      <p class="pb-muted">${t('importIntro')}</p>
      <label class="pb-file" for="import-file">
        ${icon('upload', 'size-6')}
        <span>${t('importPick')}</span>
        <input
          type="file"
          id="import-file"
          class="pb-sr-only"
          accept=".csv,text/csv,text/plain"
          @change=${(event: Event) => {
            const file = (event.target as HTMLInputElement).files?.[0];
            if (file) void readFile(file);
          }}
        />
      </label>
      <p class="pb-hint">${t('importPrivacy')}</p>`,
    { id: 'import-file-card' },
  );
}

function mapStep() {
  const t = ui.t;
  const importer = state.importer!;
  const mapping = importer.mapping!;
  const width = Math.max(...importer.rows.slice(0, 20).map((r) => r.length));
  const head = mapping.header ? importer.rows[0] : null;
  const columns: Option<string>[] = Array.from({ length: width }, (_, i) => ({
    value: String(i),
    label: head?.[i] ? `${i + 1}: ${head[i]}` : t('column', { n: i + 1 }),
  }));
  const none: Option<string> = { value: '', label: t('none') };
  const sample = importer.rows.slice(mapping.header ? 1 : 0, mapping.header ? 6 : 5);
  const two = mapping.amount === null;

  return html`${card(
      html`${cardHead(t('importColumns'), 'list')}
        <p class="pb-hint">${t('importColumnsHint', { file: importer.fileName })}</p>
        <div class="pb-form">
          ${toggle(mapping.header, t('importHeader'), (value) => editMapping((m) => (m.header = value)), { id: 'import-header' })}
          <div class="pb-form-row pb-edit-row-wrap">
            ${select(String(mapping.date), columns, (value) => editMapping((m) => (m.date = Number(value))), { id: 'import-date', label: t('date'), className: 'pb-grow' })}
            ${select(mapping.dateFormat, [
              { value: 'dmy', label: t('dateDmy') },
              { value: 'ymd', label: t('dateYmd') },
              { value: 'mdy', label: t('dateMdy') },
            ], (value) => editMapping((m) => (m.dateFormat = value)), { id: 'import-date-format', label: t('dateFormat') })}
          </div>
          ${toggle(two, t('importTwoColumns'), (value) =>
            editMapping((m) => {
              if (value) {
                m.out = m.amount ?? 0;
                m.in = Math.min(width - 1, (m.amount ?? 0) + 1);
                m.amount = null;
              } else {
                m.amount = m.out ?? 0;
                m.out = null;
                m.in = null;
              }
            }), { id: 'import-two-columns', hint: t('importTwoColumnsHint') })}
          <div class="pb-form-row pb-edit-row-wrap">
            ${two
              ? html`${select(String(mapping.out ?? ''), [none, ...columns], (value) => editMapping((m) => (m.out = value === '' ? null : Number(value))), {
                  id: 'import-out',
                  label: t('importOut'),
                  className: 'pb-grow',
                })}
                ${select(String(mapping.in ?? ''), [none, ...columns], (value) => editMapping((m) => (m.in = value === '' ? null : Number(value))), {
                  id: 'import-in',
                  label: t('importIn'),
                  className: 'pb-grow',
                })}`
              : select(String(mapping.amount ?? 0), columns, (value) => editMapping((m) => (m.amount = Number(value))), {
                  id: 'import-amount',
                  label: t('importAmount'),
                  className: 'pb-grow',
                })}
            ${select(mapping.decimal, [
              { value: ',', label: t('decimalComma') },
              { value: '.', label: t('decimalPoint') },
            ], (value) => editMapping((m) => (m.decimal = value)), { id: 'import-decimal', label: t('decimalMark') })}
          </div>
          ${select(String(mapping.text), columns, (value) => editMapping((m) => (m.text = Number(value))), { id: 'import-text', label: t('importText') })}
        </div>`,
      { id: 'import-map-card' },
    )}
    ${card(
      html`${cardHead(t('importSample'), 'eye')}
        <div class="pb-table-wrap">
          <table class="pb-table" id="import-sample">
            ${head ? html`<thead><tr>${head.map((cell) => html`<th scope="col">${cell}</th>`)}</tr></thead>` : nothing}
            <tbody>
              ${sample.map((row) => html`<tr>${row.map((cell) => html`<td>${cell}</td>`)}</tr>`)}
            </tbody>
          </table>
        </div>`,
      { id: 'import-sample-card' },
    )}
    <div class="pb-actions-bar">
      ${button(t('cancel'), closeImport, { kind: 'text', id: 'import-cancel' })}
      <span class="pb-grow"></span>
      ${button(t('next'), () => void readRows(), { kind: 'primary', id: 'import-next', busy: importer.checking })}
    </div>`;
}

function reviewStep() {
  const t = ui.t;
  const importer = state.importer!;
  const { settings } = state;
  const accounts = moneyAccounts(settings);
  const parties = liveParties(settings);
  const chosen = importer.items.filter((item) => item.include);
  const duplicates = importer.items.filter((item) => item.duplicate).length;
  const categoryOptions = (kind: Kind): Option<string>[] => [
    ...liveCategories(settings, kind).map((c) => ({ value: c.id, label: c.name || t('unnamed') })),
    { value: '', label: t('noCategory') },
  ];

  return html`${duplicates > 0 ? notice(t.plural('importDuplicates', duplicates), 'info', 'import-duplicates') : nothing}
    ${importer.bad.length > 0 ? notice(t('importBad', { lines: importer.bad.slice(0, 8).map((b) => b.line).join(', ') }), 'warning', 'import-bad') : nothing}
    ${accounts.length > 0
      ? card(
          select(importer.account ?? '', [...accounts.map((a) => ({ value: a.id, label: a.name })), { value: '', label: t('noAccount') }], (value) => setImportAccount(value || null), {
            id: 'import-account',
            label: t('importAccount'),
          }),
          { id: 'import-account-card' },
        )
      : nothing}
    ${card(
      html`${cardHead(t('importReview'), 'list', html`<span class="pb-count">${chosen.length} / ${importer.items.length}</span>`)}
        <ul class="pb-import-rows" role="list" id="import-rows">
          ${importer.items.map((item, index) => {
            const kind: Kind = item.row.amount > 0 ? 'income' : 'expense';
            return html`<li class="pb-import-row ${item.include ? '' : 'pb-off'}" id="import-row-${index}">
              <div class="pb-import-top">
                ${check(item.include, '', (value) => editItem(index, (i) => (i.include = value)), { id: `import-include-${index}` })}
                <span class="pb-import-date">${shortDate(item.row.date, t.lang)}</span>
                <span class="pb-import-text">${item.row.text || t('noText')}</span>
                <strong class="pb-import-amount ${item.row.amount > 0 ? 'pb-positive' : ''}">${money(item.row.amount, { sign: true })}</strong>
              </div>
              <div class="pb-import-bottom">
                ${item.duplicate ? html`<span class="pb-badge">${t('importAlready')}</span>` : nothing}
                ${select(item.category ?? '', categoryOptions(kind), (value) => editItem(index, (i) => (i.category = value || null)), {
                  id: `import-category-${index}`,
                  className: 'pb-grow',
                })}
                ${kind === 'income' && parties.length > 0
                  ? select(item.party ?? '', [{ value: '', label: t('noParty') }, ...parties.map((p) => ({ value: p.id, label: p.name }))], (value) =>
                      editItem(index, (i) => (i.party = value || null)), { id: `import-party-${index}`, className: 'pb-grow' })
                  : nothing}
              </div>
            </li>`;
          })}
        </ul>`,
      { id: 'import-review-card' },
    )}
    <div class="pb-actions-bar pb-sticky">
      ${button(t('back'), backToMapping, { kind: 'text', id: 'import-back' })}
      <span class="pb-grow"></span>
      ${button(t.plural('importWrite', chosen.length), () => void writeRows(), { kind: 'primary', icon: 'upload', id: 'import-write', disabled: chosen.length === 0 })}
    </div>`;
}

function writingStep() {
  const t = ui.t;
  const importer = state.importer!;
  const total = importer.items.filter((item) => item.include).length;
  const done = importer.written + importer.failed;
  return card(
    html`${cardHead(t('importWriting'), 'upload')}
      <div class="pb-meter-single" role="progressbar" aria-valuemin="0" aria-valuemax=${total} aria-valuenow=${done} id="import-progress">
        <span class="pb-meter-track"><span class="pb-meter-fill" style="width:${total > 0 ? (done / total) * 100 : 0}%"></span></span>
      </div>
      <p class="pb-muted">${t('importProgress', { done, total })}</p>
      <p class="pb-hint">${t('importWait')}</p>
      <div>${button(t('stop'), stopImport, { kind: 'secondary', id: 'import-stop', disabled: importer.stop })}</div>`,
    { id: 'import-writing-card' },
  );
}

function doneStep() {
  const t = ui.t;
  const importer = state.importer!;
  return card(
    html`${cardHead(t('importDone'), 'checkCircle')}
      <p>${t.plural('importWritten', importer.written)}</p>
      ${importer.failed > 0 ? notice(t('importFailed', { n: importer.failed }), 'warning', 'import-failed') : nothing}
      <div>${button(t('importToList'), closeImport, { kind: 'primary', id: 'import-close' })}</div>`,
    { id: 'import-done-card' },
  );
}

export function importView() {
  const importer = state.importer;
  if (!importer) return nothing;
  const t = ui.t;
  const step = { file: fileStep, map: mapStep, review: reviewStep, writing: writingStep, done: doneStep }[importer.step];
  return html`<div class="pb-column" id="import">
    <h1 class="pb-screen-title">${t('importCsv')}</h1>
    ${importer.step === 'file' ? html`<p class="pb-hint">${t('importKind', { income: label('income'), expense: label('expense') })}</p>` : nothing}
    ${step()}
  </div>`;
}
