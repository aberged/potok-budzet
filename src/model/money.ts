// Amounts as people type them, into para (the currency's smallest unit), and
// back into the text of an amount field.

import type { Lang } from './format';

/** The largest amount anything holds: a billion in the currency. */
export const MAX_AMOUNT = 100_000_000_000;

/**
 * Para from what someone typed: "1.234,50", "1234,5", "1,234.50", "1 234",
 * "1234", with a minus in front where `negative` allows it. The last
 * separator is the decimal one when both kinds appear; a lone one is decimal
 * before 1–2 digits and groups thousands before 3 digits ("1.234" is 1234).
 * Null when it is not an amount; zero only where `zero` allows it.
 */
export function parseAmount(input: string, options: { negative?: boolean; zero?: boolean } = {}): number | null {
  let compact = input.replace(/[\s '’]/g, '');
  let sign = 1;
  if (/^[-−]/.test(compact)) {
    if (!options.negative) return null;
    sign = -1;
    compact = compact.slice(1);
  }
  if (!/^\d[\d.,]*$/.test(compact)) return null;

  const at = Math.max(compact.lastIndexOf('.'), compact.lastIndexOf(','));
  let whole = compact;
  let fraction = '';
  if (at >= 0) {
    const separator = compact[at];
    const both = compact.includes('.') && compact.includes(',');
    const tail = compact.slice(at + 1);
    const lone = compact.split(separator).length === 2;
    if (both || (lone && tail.length >= 1 && tail.length <= 2)) {
      whole = compact.slice(0, at);
      fraction = tail;
    }
  }

  // Thousand groups: 1–3 digits, then groups of exactly three.
  const groups = whole.split(/[.,]/);
  if (fraction.length > 2 || !/^\d*$/.test(fraction)) return null;
  if (!/^\d{1,3}$/.test(groups[0]) && groups.length > 1) return null;
  if (groups.slice(1).some((group) => !/^\d{3}$/.test(group))) return null;

  const digits = groups.join('');
  if (digits === '' || digits.length > 12) return null;

  const total = Number(digits) * 100 + Number(fraction.padEnd(2, '0'));
  if (total > MAX_AMOUNT) return null;
  if (total === 0 && !options.zero) return null;
  return sign * total;
}

/**
 * An amount in a bank's export: "1.234,50", "-1234.5", "1 234,50-". The
 * decimal mark is given, as a column of a statement always uses one. Null
 * when the text holds no amount.
 */
export function parseStatementAmount(input: string, decimal: ',' | '.'): number | null {
  let text = input.replace(/[\s '’]/g, '').replace(/[A-Za-z]{3}$/, '');
  if (text === '') return null;
  let sign = 1;
  if (/^[-−]/.test(text)) {
    sign = -1;
    text = text.slice(1);
  } else if (/[-−]$/.test(text)) {
    sign = -1;
    text = text.slice(0, -1);
  } else if (/^\(.*\)$/.test(text)) {
    sign = -1;
    text = text.slice(1, -1);
  }
  const group = decimal === ',' ? '.' : ',';
  text = text.split(group).join('');
  if (!new RegExp(`^\\d+(\\${decimal}\\d{1,4})?$`).test(text)) return null;
  const [whole, fraction = ''] = text.split(decimal);
  const para = Number(whole) * 100 + Math.round(Number(`0.${fraction || '0'}`) * 100);
  if (!Number.isFinite(para) || para > MAX_AMOUNT) return null;
  return sign * para;
}

/** For an amount field when editing: "1234,5" style, no thousand groups. */
export function amountInput(para: number, lang: Lang): string {
  const sign = para < 0 ? '-' : '';
  const abs = Math.abs(para);
  const cents = abs % 100;
  const whole = Math.floor(abs / 100);
  if (cents === 0) return `${sign}${whole}`;
  return `${sign}${whole}${lang === 'en' ? '.' : ','}${String(cents).padStart(2, '0')}`;
}
