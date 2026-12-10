// Bringing a bank statement in: the file, its columns, a look at every row
// with its category, then the writes one by one. Potok takes 30 writes in a
// row and gives them back over ten seconds, so a long statement waits its
// turn and the bar shows how far it got. A row already brought in (the same
// key in its month) is left out, and the column mapping is kept in the
// viewer's personal memory for the next statement of the same bank.

import { liveCategories, TX, type Kind } from '../model/config';
import { decode, detectSeparator, guessMapping, importKeys, parseCsv, readStatement, type Mapping } from '../model/csv';
import { monthOf } from '../model/period';
import { emptyTx, toTxData } from '../model/tx';
import type { Translate } from '../i18n';
import { asTx, loadTotals, putTx } from './data';
import { applyScreen, errorText, go, pause, writePage } from './actions';
import { readsAll, state, toast, update, type ImportItem, type ImportState } from './state';

let t: Translate;

export function setImporterTranslator(translate: Translate) {
  t = translate;
}

const MAPPING_KEY = 'csv-mapping';
const MAX_ROWS = 2_000;

type Remembered = { header: string; mapping: Mapping };

const signature = (rows: string[][]) => (rows[0] ?? []).join('|').toLowerCase().slice(0, 500);

export function openImport() {
  update((s) => {
    s.importer = {
      step: 'file',
      fileName: '',
      rows: [],
      mapping: null,
      items: [],
      bad: [],
      account: s.settings.accounts.find((a) => !a.archived && a.kind !== 'goal' && s.settings.features.accounts)?.id ?? null,
      written: 0,
      failed: 0,
      stop: false,
      checking: false,
    };
  });
  go({ kind: 'import' });
}

export function closeImport() {
  update((s) => (s.importer = null));
  // The import is done with: the list takes its place, so Back does not come to a screen without it.
  applyScreen({ kind: 'list' });
  writePage({ kind: 'list' }, false);
}

function change(edit: (importer: ImportState) => void) {
  update((s) => s.importer && edit(s.importer));
}

/** The file the viewer picked, read in the frame: it goes nowhere else. */
export async function readFile(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = decode(bytes);
  const rows = parseCsv(text, detectSeparator(text)).slice(0, MAX_ROWS + 1);
  if (rows.length === 0) {
    toast(t('importEmpty'));
    return;
  }

  let mapping = guessMapping(rows);
  const remembered = await window.potok.getPersonal<Remembered>(MAPPING_KEY).catch(() => null);
  if (remembered?.ok && remembered.value && remembered.value.header === signature(rows)) {
    const width = rows[0].length;
    const fits = (i: number | null) => i === null || (i >= 0 && i < width);
    const m = remembered.value.mapping;
    if (fits(m.date) && fits(m.amount) && fits(m.out) && fits(m.in) && fits(m.text)) mapping = m;
  }

  change((importer) => {
    importer.fileName = file.name;
    importer.rows = rows;
    importer.mapping = mapping;
    importer.step = 'map';
  });
}

export function editMapping(edit: (mapping: Mapping) => void) {
  change((importer) => importer.mapping && edit(importer.mapping));
}

/** The category a row starts with: the first of its kind, or the one used last for the same text. */
function startingCategory(kind: Kind, text: string): string | null {
  const known = state.txs.find((v) => v.tx.kind === kind && v.tx.payee && v.tx.payee.toLowerCase() === text.toLowerCase());
  if (known?.tx.category) return known.tx.category;
  return liveCategories(state.settings, kind)[0]?.id ?? null;
}

/** The keys already in the months the statement covers. */
async function knownKeys(months: string[]): Promise<Set<string>> {
  const keys = new Set<string>();
  const all = readsAll();
  for (const month of months) {
    let beforeId: number | undefined;
    for (let page = 0; page < 30; page++) {
      const reply = await window.potok.listValues({
        collection: TX,
        match: all ? { month } : undefined,
        mine: all ? undefined : true,
        orderDir: 'desc',
        limit: 100,
        beforeId,
      });
      if (!reply.ok) throw new Error(reply.error);
      for (const value of reply.values) {
        const parsed = asTx(value);
        if (parsed?.tx.ik && monthOf(parsed.tx.date) === month) keys.add(parsed.tx.ik);
      }
      if (!reply.has_more || reply.values.length === 0) break;
      beforeId = reply.values[reply.values.length - 1].id;
    }
    // The viewer's own come all at once, whatever the month.
    if (!all) break;
  }
  return keys;
}

/** The rows as transactions to look over, each marked when it was brought in before. */
export async function readRows() {
  const importer = state.importer;
  if (!importer?.mapping) return;
  const mapping = importer.mapping;
  const { rows, bad } = readStatement(importer.rows, mapping);
  if (rows.length === 0) {
    toast(t('importNoRows'));
    return;
  }

  change((i) => (i.checking = true));
  void window.potok.setPersonal(MAPPING_KEY, { header: signature(importer.rows), mapping } satisfies Remembered).catch(() => null);

  let known = new Set<string>();
  try {
    known = await knownKeys([...new Set(rows.map((r) => monthOf(r.date)))].sort());
  } catch {
    toast(t('importCheckFailed'));
  }

  const keys = importKeys(rows);
  const items: ImportItem[] = rows.map((row, index) => {
    const kind: Kind = row.amount > 0 ? 'income' : 'expense';
    const duplicate = known.has(keys[index]);
    return { row, ik: keys[index], include: !duplicate, duplicate, category: startingCategory(kind, row.text), party: null };
  });

  change((i) => {
    i.items = items;
    i.bad = bad;
    i.checking = false;
    i.step = 'review';
  });
}

export function editItem(index: number, edit: (item: ImportItem) => void) {
  change((importer) => {
    const item = importer.items[index];
    if (item) edit(item);
  });
}

export function setImportAccount(account: string | null) {
  change((importer) => (importer.account = account));
}

export function backToMapping() {
  change((importer) => (importer.step = 'map'));
}

export function stopImport() {
  change((importer) => (importer.stop = true));
}

/** Writes the chosen rows one by one, waiting out Potok's limit as it comes. */
export async function writeRows() {
  const importer = state.importer;
  if (!importer || importer.step !== 'review') return;
  const chosen = importer.items.filter((item) => item.include);
  if (chosen.length === 0) return;

  change((i) => {
    i.step = 'writing';
    i.written = 0;
    i.failed = 0;
    i.stop = false;
  });

  for (const item of chosen) {
    if (state.importer?.stop) break;
    const kind: Kind = item.row.amount > 0 ? 'income' : 'expense';
    const tx = {
      ...emptyTx(kind, item.row.date),
      amount: Math.abs(item.row.amount),
      category: item.category,
      account: importer.account,
      party: kind === 'income' ? item.party : null,
      payee: item.row.text,
      ik: item.ik,
    };

    let done = false;
    for (let attempt = 0; attempt < 20 && !done; attempt++) {
      const reply = await window.potok.insertValue(toTxData(tx), { collection: TX });
      if (reply.ok) {
        putTx(reply.value);
        done = true;
      } else if (reply.error === 'rate_limited') await pause(2_000);
      else {
        toast(errorText(reply));
        break;
      }
    }
    change((i) => (done ? i.written++ : i.failed++));
  }

  change((i) => (i.step = 'done'));
  void loadTotals();
}
