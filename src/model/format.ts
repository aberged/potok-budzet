// Numbers, money and days in the viewer's language. Amounts are integers in
// the currency's smallest unit (para, cents), so that sums never round
// differently on two devices; they show decimals only when there are any.

export type Lang = 'sr' | 'sr-Cyrl' | 'en';

const LOCALES: Record<Lang, string> = { sr: 'sr-Latn-RS', 'sr-Cyrl': 'sr-Cyrl-RS', en: 'en-GB' };

/** How a currency code reads in a sentence; any other label shows as it is. */
const CURRENCY_WORDS: Record<string, Record<Lang, string>> = {
  RSD: { sr: 'din.', 'sr-Cyrl': 'дин.', en: 'RSD' },
};

export const locale = (lang: Lang) => LOCALES[lang];

export function currencyLabel(currency: string, lang: Lang): string {
  return CURRENCY_WORDS[currency]?.[lang] ?? currency;
}

export function number(n: number, lang: Lang, maxDigits = 2): string {
  return new Intl.NumberFormat(LOCALES[lang], { maximumFractionDigits: maxDigits }).format(n);
}

/** "1.234 din.", "−1.234,50 din.": decimals only when there are para. */
export function money(para: number, currency: string, lang: Lang, options: { sign?: boolean } = {}): string {
  const whole = para % 100 === 0;
  const text = new Intl.NumberFormat(LOCALES[lang], {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
    signDisplay: options.sign ? 'exceptZero' : 'auto',
  }).format(para / 100);
  const label = currencyLabel(currency, lang);
  return label ? `${text} ${label}` : text;
}

/** A short amount for the axis of a chart: "12k", "1,2M". */
export function compact(para: number, lang: Lang): string {
  return new Intl.NumberFormat(LOCALES[lang], { notation: 'compact', maximumFractionDigits: 1 }).format(para / 100);
}

/** Percent of `part` in `whole`, whole numbers only: "84 %". */
export function percent(part: number, whole: number, lang: Lang): string {
  if (whole <= 0) return '';
  return new Intl.NumberFormat(LOCALES[lang], { style: 'percent', maximumFractionDigits: 0 }).format(part / whole);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Today in the viewer's own zone, as "YYYY-MM-DD". */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** A day "YYYY-MM-DD" as a Date at noon, so no zone moves it to another day. */
export function dayDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

/** "sub, 14. nov." */
export function day(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(LOCALES[lang], { weekday: 'short', day: 'numeric', month: 'short' }).format(dayDate(iso));
}

/** "14. 11. 2026." */
export function shortDate(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(LOCALES[lang], { day: 'numeric', month: 'numeric', year: 'numeric' }).format(dayDate(iso));
}

/** "decembar 2026." */
export function monthName(month: string, lang: Lang, style: 'long' | 'short' = 'long'): string {
  const [y, m] = month.split('-').map(Number);
  const options: Intl.DateTimeFormatOptions = style === 'long' ? { month: 'long', year: 'numeric' } : { month: 'short' };
  return new Intl.DateTimeFormat(LOCALES[lang], options).format(new Date(y, m - 1, 15));
}

/** A valid day "YYYY-MM-DD", or null. */
export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

/** A valid month "YYYY-MM". */
export function isMonth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}
