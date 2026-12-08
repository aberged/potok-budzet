// The budget's settings, kept in Potok's config (one value that only editors
// save): what kind of budget it is, its period, the categories and their
// plans, the accounts and savings goals, the parties that pay in, the
// recurring items, and who may write and read. The rule of the collection
// of transactions comes from the roles chosen here, so Potok checks every
// write against it.

import type { PotokConfigData, PotokRoleKey, PotokRule } from '../potok';
import { isDay, isMonth } from './format';
import { isId } from './ids';
import { MAX_AMOUNT } from './money';
import { PERIOD_KINDS, PROJECT_KEY, validKey, type Period, type PeriodKind } from './period';

/** The collection of transactions. */
export const TX = 'tx';

export type TemplateId = 'household' | 'association' | 'project' | 'building' | 'business';
export const TEMPLATE_IDS: TemplateId[] = ['household', 'association', 'project', 'building', 'business'];

export type Kind = 'income' | 'expense';

export type Category = { id: string; kind: Kind; name: string; archived: boolean };

/** A goal is an account of its own: saving is a transfer into it, and its balance is how far it got. */
export type AccountKind = 'cash' | 'bank' | 'card' | 'savings' | 'goal';
export const ACCOUNT_KINDS: AccountKind[] = ['cash', 'bank', 'card', 'savings', 'goal'];

export type Account = {
  id: string;
  name: string;
  kind: AccountKind;
  /** What it held before the first transaction, in para; a card may owe. */
  opening: number;
  /** A goal's amount to reach, 0 for none. */
  target: number;
  /** A goal's day to reach it by. */
  due: string | null;
  archived: boolean;
};

/** Who pays in, as a building's flats or a club's members, and what each is expected to pay. */
export type Party = { id: string; name: string; expected: number; every: 'month' | 'year'; archived: boolean };

export type Every = 'month' | 'quarter' | 'year';
export const EVERY: Every[] = ['month', 'quarter', 'year'];

/** Something that comes back: rent, a bill, a salary. Confirming it writes the transaction. */
export type Recurring = {
  id: string;
  title: string;
  kind: Kind;
  amount: number;
  category: string | null;
  account: string | null;
  party: string | null;
  /** Day of the month, 1–31; a shorter month takes its last day. */
  day: number;
  every: Every;
  /** The month of the first time, "YYYY-MM". */
  from: string;
  /** The month of the last time, or open. */
  until: string | null;
  /** Put the next time in the group's calendar, with a reminder the day before. */
  remind: boolean;
  archived: boolean;
};

export type Features = { accounts: boolean; recurring: boolean; goals: boolean; parties: boolean; payee: boolean };
export const FEATURES: (keyof Features)[] = ['accounts', 'goals', 'recurring', 'parties', 'payee'];

/** The budget's own words; an empty one takes the app's. */
export type Labels = { income: string; expense: string; parties: string; party: string; payee: string };
export const LABELS: (keyof Labels)[] = ['income', 'expense', 'parties', 'party', 'payee'];

/** Plans by period key ("2026-12", "2026", "project"), then by category, in para. */
export type Plans = Record<string, Record<string, number>>;

export type Settings = {
  template: TemplateId;
  name: string;
  /** A code such as RSD or EUR, or any short label. One currency for the whole budget. */
  currency: string;
  period: Period;
  features: Features;
  labels: Labels;
  categories: Category[];
  plans: Plans;
  accounts: Account[];
  parties: Party[];
  recurring: Recurring[];
  /** Who may write transactions. */
  write: PotokRoleKey[];
  /** Who reads every transaction; the rest read only their own. Editors always read all. */
  read: PotokRoleKey[];
};

export const MAX_CATEGORIES = 80;
export const MAX_ACCOUNTS = 30;
export const MAX_PARTIES = 500;
export const MAX_RECURRING = 100;
export const MAX_PLAN_PERIODS = 240;
export const CURRENCIES = ['RSD', 'EUR', 'USD', 'CHF', 'BAM', 'MKD', 'HUF', 'GBP'];

export function emptySettings(): Settings {
  return {
    template: 'household',
    name: '',
    currency: 'RSD',
    period: { kind: 'month', start: null, end: null },
    features: { accounts: false, recurring: false, goals: false, parties: false, payee: false },
    labels: { income: '', expense: '', parties: '', party: '', payee: '' },
    categories: [],
    plans: {},
    accounts: [],
    parties: [],
    recurring: [],
    write: ['everyone'],
    read: ['everyone'],
  };
}

// --- Reading what the config holds: nothing taken on trust ---

const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const text = (value: unknown, max = 200) => (typeof value === 'string' ? value.slice(0, max) : '');

/** Whole para in [min, MAX_AMOUNT], or `fallback`. */
export function para(value: unknown, fallback = 0, min = 0): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= MAX_AMOUNT ? value : fallback;
}

const kind = (value: unknown): Kind => (value === 'income' ? 'income' : 'expense');
const day = (value: unknown) => (isDay(value) ? value : null);

function list<T>(value: unknown, read: (item: unknown) => T | null, max: number): T[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const items: T[] = [];
  for (const item of value) {
    const parsed = read(item);
    const id = (parsed as { id?: string } | null)?.id;
    if (!parsed || !id || seen.has(id)) continue;
    seen.add(id);
    items.push(parsed);
    if (items.length >= max) break;
  }
  return items;
}

export function category(value: unknown): Category | null {
  const raw = obj(value);
  if (!isId(raw.id)) return null;
  return { id: raw.id, kind: kind(raw.kind), name: text(raw.name, 60), archived: raw.archived === true };
}

export function account(value: unknown): Account | null {
  const raw = obj(value);
  if (!isId(raw.id)) return null;
  const k = ACCOUNT_KINDS.includes(raw.kind as AccountKind) ? (raw.kind as AccountKind) : 'cash';
  return {
    id: raw.id,
    name: text(raw.name, 60),
    kind: k,
    opening: para(raw.opening, 0, -MAX_AMOUNT),
    target: k === 'goal' ? para(raw.target) : 0,
    due: k === 'goal' ? day(raw.due) : null,
    archived: raw.archived === true,
  };
}

export function party(value: unknown): Party | null {
  const raw = obj(value);
  if (!isId(raw.id)) return null;
  return {
    id: raw.id,
    name: text(raw.name, 80),
    expected: para(raw.expected),
    every: raw.every === 'year' ? 'year' : 'month',
    archived: raw.archived === true,
  };
}

export function recurring(value: unknown): Recurring | null {
  const raw = obj(value);
  if (!isId(raw.id) || !isMonth(raw.from)) return null;
  const d = typeof raw.day === 'number' && Number.isInteger(raw.day) && raw.day >= 1 && raw.day <= 31 ? raw.day : 1;
  return {
    id: raw.id,
    title: text(raw.title, 80),
    kind: kind(raw.kind),
    amount: para(raw.amount),
    category: isId(raw.category) ? raw.category : null,
    account: isId(raw.account) ? raw.account : null,
    party: isId(raw.party) ? raw.party : null,
    day: d,
    every: EVERY.includes(raw.every as Every) ? (raw.every as Every) : 'month',
    from: raw.from,
    until: isMonth(raw.until) && raw.until >= raw.from ? raw.until : null,
    remind: raw.remind === true,
    archived: raw.archived === true,
  };
}

function period(value: unknown): Period {
  const raw = obj(value);
  const k = PERIOD_KINDS.includes(raw.kind as PeriodKind) ? (raw.kind as PeriodKind) : 'month';
  return k === 'project' ? { kind: k, start: day(raw.start), end: day(raw.end) } : { kind: k, start: null, end: null };
}

function plans(value: unknown, kindOf: PeriodKind): Plans {
  const raw = obj(value);
  const kept: Plans = {};
  // The newest periods stay when there are too many.
  const keys = Object.keys(raw)
    .filter((key) => validKey(kindOf, key))
    .sort()
    .slice(-MAX_PLAN_PERIODS);
  for (const key of keys) {
    const amounts: Record<string, number> = {};
    for (const [id, amount] of Object.entries(obj(raw[key]))) {
      if (isId(id) && para(amount) > 0) amounts[id] = para(amount);
    }
    if (Object.keys(amounts).length > 0) kept[key] = amounts;
  }
  return kept;
}

/** Role keys as kept: none at all only where `empty` allows it (reading: each their own). */
function roleKeys(value: unknown, fallback: PotokRoleKey[], empty = false): PotokRoleKey[] {
  if (!Array.isArray(value)) return fallback;
  const keys = [...new Set(value.filter((key): key is string => typeof key === 'string' && key.trim() !== ''))].slice(0, 50);
  return keys.length > 0 || empty ? keys : fallback;
}

/** What a config holds, made safe to use: anything missing or wrong takes its default. */
export function fromConfigData(data: unknown): Settings {
  const base = emptySettings();
  const raw = obj(data);
  if (Object.keys(raw).length === 0) return base;
  const features = obj(raw.features);
  const labels = obj(raw.labels);
  const roles = obj(raw.roles);
  const p = period(raw.period);

  return {
    template: TEMPLATE_IDS.includes(raw.template as TemplateId) ? (raw.template as TemplateId) : 'household',
    name: text(raw.name, 80),
    currency: text(raw.currency, 8).trim() || base.currency,
    period: p,
    features: {
      accounts: features.accounts === true,
      recurring: features.recurring === true,
      goals: features.goals === true,
      parties: features.parties === true,
      payee: features.payee === true,
    },
    labels: {
      income: text(labels.income, 40),
      expense: text(labels.expense, 40),
      parties: text(labels.parties, 40),
      party: text(labels.party, 40),
      payee: text(labels.payee, 40),
    },
    categories: list(raw.categories, category, MAX_CATEGORIES),
    plans: plans(raw.plans, p.kind),
    accounts: list(raw.accounts, account, MAX_ACCOUNTS),
    parties: list(raw.parties, party, MAX_PARTIES),
    recurring: list(raw.recurring, recurring, MAX_RECURRING),
    write: roleKeys(roles.write, base.write),
    read: roleKeys(roles.read, base.read, true),
  };
}

/** Everyone the roles pick writes; each changes only their own; editors delete. */
export function rulesFor(settings: Settings): Record<string, PotokRule> {
  return { [TX]: { write: settings.write, read: settings.read, edit_own: true } };
}

export function toConfigData(settings: Settings): PotokConfigData {
  const trimmed = <T extends { name: string }>(item: T): T => ({ ...item, name: item.name.trim() });

  return {
    v: 1,
    template: settings.template,
    name: settings.name.trim(),
    currency: settings.currency.trim() || 'RSD',
    period:
      settings.period.kind === 'project'
        ? { kind: 'project', start: settings.period.start, end: settings.period.end }
        : { kind: settings.period.kind },
    features: { ...settings.features },
    labels: Object.fromEntries(LABELS.map((key) => [key, settings.labels[key].trim()])),
    categories: settings.categories.map(trimmed),
    plans: cleanPlans(settings),
    accounts: settings.accounts.map((a) => ({
      ...trimmed(a),
      target: a.kind === 'goal' ? a.target : 0,
      due: a.kind === 'goal' ? a.due : null,
    })),
    parties: settings.parties.map(trimmed),
    recurring: settings.recurring.map((r) => ({ ...r, title: r.title.trim() })),
    roles: { write: settings.write, read: settings.read },
    rules: rulesFor(settings),
  };
}

/** Plans of categories that still exist, and only amounts above zero. */
function cleanPlans(settings: Settings): Plans {
  const ids = new Set(settings.categories.map((c) => c.id));
  const kept: Plans = {};
  for (const [key, amounts] of Object.entries(settings.plans)) {
    const clean = Object.fromEntries(Object.entries(amounts).filter(([id, amount]) => ids.has(id) && amount > 0));
    if (Object.keys(clean).length > 0) kept[key] = clean;
  }
  return kept;
}

// --- Questions about the settings ---

export type Problem =
  | 'categoryName'
  | 'noExpenseCategory'
  | 'accountName'
  | 'partyName'
  | 'recurringTitle'
  | 'recurringAmount'
  | 'projectDates'
  | 'noWriters';

/** What keeps the settings from being saved, as keys of the app's words. */
export function settingsProblems(settings: Settings): Problem[] {
  const problems: Problem[] = [];
  const live = <T extends { archived: boolean }>(items: T[]) => items.filter((item) => !item.archived);
  if (settings.categories.some((c) => c.name.trim() === '')) problems.push('categoryName');
  if (!live(settings.categories).some((c) => c.kind === 'expense')) problems.push('noExpenseCategory');
  if (settings.accounts.some((a) => a.name.trim() === '')) problems.push('accountName');
  if (settings.parties.some((p) => p.name.trim() === '')) problems.push('partyName');
  if (settings.recurring.some((r) => r.title.trim() === '')) problems.push('recurringTitle');
  if (live(settings.recurring).some((r) => r.amount <= 0)) problems.push('recurringAmount');
  const { kind, start, end } = settings.period;
  if (kind === 'project' && start && end && start > end) problems.push('projectDates');
  if (settings.write.length === 0) problems.push('noWriters');
  return problems;
}

export const liveCategories = (settings: Settings, k?: Kind) =>
  settings.categories.filter((c) => !c.archived && (k === undefined || c.kind === k));

/** Accounts money is kept on, without the goals. */
export const moneyAccounts = (settings: Settings) =>
  settings.features.accounts ? settings.accounts.filter((a) => !a.archived && a.kind !== 'goal') : [];

export const goals = (settings: Settings) =>
  settings.features.goals ? settings.accounts.filter((a) => !a.archived && a.kind === 'goal') : [];

export const liveParties = (settings: Settings) => (settings.features.parties ? settings.parties.filter((p) => !p.archived) : []);

export const liveRecurring = (settings: Settings) =>
  settings.features.recurring ? settings.recurring.filter((r) => !r.archived) : [];

/** The plan of a category for a period, 0 for none. */
export function planOf(settings: Settings, key: string, id: string): number {
  return settings.plans[key]?.[id] ?? 0;
}

/** The period key plans are kept under when the period is a project. */
export const planKey = (settings: Settings, key: string) => (settings.period.kind === 'project' ? PROJECT_KEY : key);
