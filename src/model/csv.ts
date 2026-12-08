// CSV both ways. Out: the transactions of a period for a spreadsheet, with
// `;` and a decimal comma in Serbian, as Excel there expects them. In: a
// bank's statement, whose columns the viewer maps once (the app remembers
// the mapping), each row becoming an expense or an income. A row carries a
// key made from its day, amount and text, so the same statement brought in
// twice adds nothing the second time.

import type { Lang } from './format';
import { isDay } from './format';
import { parseStatementAmount } from './money';

// --- Out ---

export function csvCell(value: string, separator: string): string {
  return /["\n\r]/.test(value) || value.includes(separator) ? `"${value.replace(/"/g, '""')}"` : value;
}

const BOM = String.fromCharCode(0xfeff);

/** Lines as a CSV file, with a BOM so Excel reads the letters right. */
export function toCsv(lines: string[][], separator: string): string {
  return BOM + lines.map((line) => line.map((cell) => csvCell(cell, separator)).join(separator)).join('\r\n') + '\r\n';
}

export const separatorFor = (lang: Lang) => (lang === 'en' ? ',' : ';');

/** An amount for a spreadsheet cell: no thousand groups, the language's decimal mark. */
export function csvAmount(para: number, lang: Lang): string {
  const text = (para / 100).toFixed(para % 100 === 0 ? 0 : 2);
  return lang === 'en' ? text : text.replace('.', ',');
}

// --- In ---

/** Bytes as text: UTF-8 when they are, else Windows-1250, which Serbian banks still use. */
export function decode(bytes: Uint8Array): string {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return text.startsWith(BOM) ? text.slice(1) : text;
  } catch {
    return new TextDecoder('windows-1250').decode(bytes);
  }
}

/** The separator a file uses: the one that splits its first lines most evenly. */
export function detectSeparator(text: string): string {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '').slice(0, 10);
  let best = ';';
  let bestScore = -1;
  for (const separator of [';', ',', '\t']) {
    const counts = lines.map((line) => parseCsv(line, separator)[0]?.length ?? 0);
    const min = Math.min(...counts);
    const score = min > 1 ? min * 10 - (Math.max(...counts) - min) : 0;
    if (score > bestScore) {
      best = separator;
      bestScore = score;
    }
  }
  return best;
}

/** Rows of cells; quotes may hold separators, quotes and line breaks. */
export function parseCsv(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === separator) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

export type DateFormat = 'dmy' | 'ymd' | 'mdy';

/**
 * Which column is what. Amounts come either in one column, + for what came in
 * and − for what went out, or in two: what went out and what came in.
 */
export type Mapping = {
  header: boolean;
  date: number;
  amount: number | null;
  out: number | null;
  in: number | null;
  text: number;
  dateFormat: DateFormat;
  decimal: ',' | '.';
};

const HEADS = {
  date: /datum|date|valuta|dan/i,
  amount: /^(iznos|amount|suma|vrednost)/i,
  out: /dugu|zadu[zž]|isplat|rashod|debit|odliv|withdraw|paid out/i,
  in: /potra[zž]|odobr|uplat|prihod|credit|priliv|deposit|paid in/i,
  text: /opis|svrha|primalac|naziv|description|details|payee|memo|tekst/i,
};

/** A first mapping from the header and the first rows; the viewer checks it. */
export function guessMapping(rows: string[][]): Mapping {
  const first = rows[0] ?? [];
  const header = first.some((cell) => /[a-zA-Zčćšđž]{3}/.test(cell)) && !first.some((cell) => readDate(cell, 'dmy') || readDate(cell, 'ymd'));
  const find = (pattern: RegExp, skip: number[] = []) =>
    header ? first.findIndex((cell, i) => !skip.includes(i) && pattern.test(cell)) : -1;

  const date = find(HEADS.date);
  const out = find(HEADS.out, [date]);
  const inn = find(HEADS.in, [date, out]);
  const amount = out >= 0 && inn >= 0 ? -1 : find(HEADS.amount, [date]);
  const text = find(HEADS.text, [date, out, inn, amount]);
  const sample = rows.slice(header ? 1 : 0, 20);
  const dateColumn = date >= 0 ? date : Math.max(0, first.findIndex((_, i) => sample.some((r) => readDate(r[i] ?? '', 'dmy') || readDate(r[i] ?? '', 'ymd'))));

  const dates = sample.map((r) => r[dateColumn] ?? '');
  const dateFormat: DateFormat = dates.some((d) => /^\d{4}/.test(d)) ? 'ymd' : 'dmy';
  const amounts = sample.flatMap((r) => [amount, out, inn].filter((i): i is number => i !== null && i >= 0).map((i) => r[i] ?? ''));
  const decimal: ',' | '.' = amounts.some((a) => /,\d{1,2}$/.test(a)) ? ',' : amounts.some((a) => /\.\d{1,2}$/.test(a)) ? '.' : ',';

  return {
    header,
    date: dateColumn,
    amount: amount >= 0 ? amount : out >= 0 && inn >= 0 ? null : 1,
    out: out >= 0 && inn >= 0 ? out : null,
    in: out >= 0 && inn >= 0 ? inn : null,
    text: text >= 0 ? text : Math.max(0, first.length - 1),
    dateFormat,
    decimal,
  };
}

/** A day from a statement's date: "08.12.2026", "8.12.2026.", "2026-12-08", "12/08/2026". */
export function readDate(text: string, format: DateFormat): string | null {
  const parts = text.trim().replace(/\.$/, '').split(/[.\-/ ]+/).filter(Boolean);
  if (parts.length < 3) return null;
  let [a, b, c] = parts.slice(0, 3).map((p) => p.replace(/\D.*$/, ''));
  let y: string, m: string, d: string;
  if (format === 'ymd') [y, m, d] = [a, b, c];
  else if (format === 'mdy') [m, d, y] = [a, b, c];
  else [d, m, y] = [a, b, c];
  if (y.length === 2) y = `20${y}`;
  const day = `${y.padStart(4, '0')}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return isDay(day) ? day : null;
}

export type StatementRow = { line: number; date: string; amount: number; text: string };
export type BadRow = { line: number; reason: 'date' | 'amount' };

/** The rows of a statement as days and signed amounts; rows of zero are left out. */
export function readStatement(rows: string[][], mapping: Mapping): { rows: StatementRow[]; bad: BadRow[] } {
  const good: StatementRow[] = [];
  const bad: BadRow[] = [];
  rows.forEach((row, index) => {
    if (mapping.header && index === 0) return;
    const line = index + 1;
    const date = readDate(row[mapping.date] ?? '', mapping.dateFormat);
    if (!date) return bad.push({ line, reason: 'date' });

    let amount: number | null;
    if (mapping.amount !== null) amount = parseStatementAmount(row[mapping.amount] ?? '', mapping.decimal);
    else {
      const out = parseStatementAmount(row[mapping.out ?? -1] ?? '', mapping.decimal) ?? 0;
      const inn = parseStatementAmount(row[mapping.in ?? -1] ?? '', mapping.decimal) ?? 0;
      amount = Math.abs(inn) - Math.abs(out);
    }
    if (amount === null) return bad.push({ line, reason: 'amount' });
    if (amount === 0) return;
    good.push({ line, date, amount, text: (row[mapping.text] ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) });
  });
  return { rows: good, bad };
}

/** FNV-1a over a string, as 8 hex digits. */
function fnv(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * The key of each row: its day, amount and text, and how many such rows came
 * before it in the file, so two identical rows of one statement stay two.
 */
export function importKeys(rows: StatementRow[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    const base = `${row.date}|${row.amount}|${row.text.toLowerCase()}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return `b:${fnv(base)}${n > 1 ? `#${n}` : ''}`;
  });
}
