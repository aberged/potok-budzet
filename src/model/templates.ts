// The five kinds of budget an editor starts from. A template sets the period,
// what the budget uses, its own words, its categories, accounts and examples
// of recurring items, and who writes and reads. Its names go into the config
// in the editor's language when the budget is set up; from then on they are
// the group's own and change in the settings.

import type { PotokRoleKey } from '../potok';
import {
  emptySettings,
  type Account,
  type AccountKind,
  type Every,
  type Features,
  type Kind,
  type Labels,
  type Recurring,
  type Settings,
  type TemplateId,
} from './config';
import type { Lang } from './format';
import { newId } from './ids';
import type { PeriodKind } from './period';

/** A word in Serbian and English; Cyrillic comes from the Serbian. */
export type Word = { sr: string; en: string };

type RecurringSeed = { title: Word; kind: Kind; category: number; day: number; every?: Every; account?: number };

type Template = {
  period: PeriodKind;
  features: Features;
  labels: Record<keyof Labels, Word | null>;
  expense: Word[];
  income: Word[];
  accounts: { name: Word; kind: AccountKind }[];
  /** Goals: accounts of their own. */
  goals: Word[];
  recurring: RecurringSeed[];
  /** Who writes and reads: everyone, or the group's admins until the editor picks a role. */
  write: PotokRoleKey[];
  read: PotokRoleKey[];
};

const w = (sr: string, en: string): Word => ({ sr, en });

const none = { income: null, expense: null, parties: null, party: null, payee: null };

const TEMPLATES: Record<TemplateId, Template> = {
  household: {
    period: 'month',
    features: { accounts: true, recurring: true, goals: true, parties: false, payee: false },
    labels: { ...none, expense: w('Troškovi', 'Spending') },
    expense: [
      w('Hrana i namirnice', 'Food and groceries'),
      w('Stanovanje', 'Housing'),
      w('Režije', 'Utilities'),
      w('Prevoz', 'Transport'),
      w('Zdravlje', 'Health'),
      w('Deca', 'Children'),
      w('Odeća i obuća', 'Clothing'),
      w('Obrazovanje', 'Education'),
      w('Zabava i izlasci', 'Going out'),
      w('Pokloni', 'Gifts'),
      w('Ostalo', 'Other'),
    ],
    income: [w('Plata', 'Salary'), w('Dodatni prihod', 'Extra income'), w('Pokloni', 'Gifts received'), w('Ostalo', 'Other')],
    accounts: [
      { name: w('Gotovina', 'Cash'), kind: 'cash' },
      { name: w('Tekući račun', 'Current account'), kind: 'bank' },
      { name: w('Kartica', 'Card'), kind: 'card' },
      { name: w('Štednja', 'Savings'), kind: 'savings' },
    ],
    goals: [w('Letovanje', 'Summer holiday')],
    recurring: [
      { title: w('Kirija ili rata kredita', 'Rent or mortgage'), kind: 'expense', category: 1, day: 1, account: 1 },
      { title: w('Struja', 'Electricity'), kind: 'expense', category: 2, day: 15, account: 1 },
      { title: w('Infostan', 'Water and heating'), kind: 'expense', category: 2, day: 15, account: 1 },
      { title: w('Internet i telefon', 'Internet and phone'), kind: 'expense', category: 2, day: 20, account: 1 },
      { title: w('Plata', 'Salary'), kind: 'income', category: 0, day: 10, account: 1 },
    ],
    write: ['everyone'],
    read: ['everyone'],
  },
  association: {
    period: 'year',
    features: { accounts: true, recurring: false, goals: false, parties: true, payee: true },
    labels: { ...none, expense: w('Rashodi', 'Expenses'), parties: w('Članovi', 'Members'), party: w('Član', 'Member'), payee: w('Kome je plaćeno', 'Paid to') },
    expense: [
      w('Zakup prostora', 'Rent of premises'),
      w('Materijal i oprema', 'Supplies and equipment'),
      w('Putni troškovi', 'Travel'),
      w('Događaji', 'Events'),
      w('Bankarski troškovi', 'Bank fees'),
      w('Administracija', 'Administration'),
      w('Ostalo', 'Other'),
    ],
    income: [w('Članarine', 'Membership fees'), w('Donacije', 'Donations'), w('Grantovi', 'Grants'), w('Prihod od događaja', 'Event income')],
    accounts: [
      { name: w('Tekući račun udruženja', 'The club’s account'), kind: 'bank' },
      { name: w('Blagajna', 'Cash box'), kind: 'cash' },
    ],
    goals: [],
    recurring: [],
    write: ['admin'],
    read: ['everyone'],
  },
  project: {
    period: 'project',
    features: { accounts: false, recurring: false, goals: false, parties: false, payee: true },
    labels: { ...none, income: w('Izvori', 'Funding'), expense: w('Budžetske linije', 'Budget lines'), payee: w('Dobavljač', 'Supplier') },
    expense: [
      w('Honorari', 'Fees'),
      w('Prostor', 'Venue'),
      w('Oprema', 'Equipment'),
      w('Putovanja i smeštaj', 'Travel and lodging'),
      w('Promocija', 'Promotion'),
      w('Nepredviđeno', 'Contingency'),
    ],
    income: [w('Grant', 'Grant'), w('Sponzorstva', 'Sponsorship'), w('Kotizacije i ulaznice', 'Fees and tickets'), w('Sopstveno učešće', 'Own contribution')],
    accounts: [],
    goals: [],
    recurring: [],
    write: ['admin'],
    read: ['everyone'],
  },
  building: {
    period: 'month',
    features: { accounts: true, recurring: true, goals: true, parties: true, payee: true },
    labels: {
      income: w('Uplate', 'Payments in'),
      expense: w('Troškovi zgrade', 'Building costs'),
      parties: w('Stanovi', 'Flats'),
      party: w('Stan', 'Flat'),
      payee: w('Izvođač', 'Contractor'),
    },
    expense: [
      w('Čišćenje', 'Cleaning'),
      w('Struja zajedničkih prostorija', 'Common areas electricity'),
      w('Lift', 'Lift'),
      w('Popravke', 'Repairs'),
      w('Upravnik', 'Building manager'),
      w('Osiguranje', 'Insurance'),
      w('Ostalo', 'Other'),
    ],
    income: [w('Uplate stanara', 'Residents’ payments'), w('Zakup zajedničkih prostorija', 'Rent of common rooms'), w('Ostalo', 'Other')],
    accounts: [{ name: w('Tekući račun zgrade', 'The building’s account'), kind: 'bank' }],
    goals: [w('Rezervni fond', 'Reserve fund')],
    recurring: [
      { title: w('Čišćenje ulaza', 'Cleaning of the entrance'), kind: 'expense', category: 0, day: 5, account: 0 },
      { title: w('Upravnik', 'Building manager'), kind: 'expense', category: 4, day: 10, account: 0 },
      { title: w('Servis lifta', 'Lift service'), kind: 'expense', category: 2, day: 20, every: 'quarter', account: 0 },
    ],
    write: ['admin'],
    read: ['everyone'],
  },
  business: {
    period: 'month',
    features: { accounts: true, recurring: true, goals: false, parties: true, payee: true },
    labels: {
      income: w('Prihodi', 'Revenue'),
      expense: w('Rashodi', 'Expenses'),
      parties: w('Kupci i dobavljači', 'Customers and suppliers'),
      party: w('Kupac', 'Customer'),
      payee: w('Dobavljač', 'Supplier'),
    },
    expense: [
      w('Nabavka robe i materijala', 'Goods and materials'),
      w('Plate', 'Wages'),
      w('Zakup', 'Rent'),
      w('Porezi i doprinosi', 'Taxes and contributions'),
      w('Knjigovodstvo', 'Accounting'),
      w('Marketing', 'Marketing'),
      w('Režije', 'Utilities'),
      w('Ostalo', 'Other'),
    ],
    income: [w('Prodaja', 'Sales'), w('Usluge', 'Services'), w('Ostalo', 'Other')],
    accounts: [
      { name: w('Poslovni račun', 'Business account'), kind: 'bank' },
      { name: w('Blagajna', 'Cash box'), kind: 'cash' },
    ],
    goals: [],
    recurring: [
      { title: w('Zakup', 'Rent'), kind: 'expense', category: 2, day: 1, account: 0 },
      { title: w('Knjigovodstvo', 'Accounting'), kind: 'expense', category: 4, day: 10, account: 0 },
      { title: w('Porezi i doprinosi', 'Taxes and contributions'), kind: 'expense', category: 3, day: 15, account: 0 },
    ],
    write: ['admin'],
    read: ['admin'],
  },
};

/** What a template sets, for the setup screen. */
export function templateFacts(id: TemplateId) {
  const t = TEMPLATES[id];
  return { period: t.period, features: t.features, write: t.write, read: t.read };
}

/** The template's words in one language; Cyrillic is made from the Serbian later, with the app's words. */
export function word(value: Word, lang: Lang, cyrillic: (text: string) => string): string {
  if (lang === 'en') return value.en;
  return lang === 'sr-Cyrl' ? cyrillic(value.sr) : value.sr;
}

/**
 * The settings a new budget starts with: the template's in the editor's
 * language, under the name given, with this month as the first time of each
 * recurring item.
 */
export function templateSettings(
  id: TemplateId,
  options: { lang: Lang; name: string; currency: string; month: string; cyrillic: (text: string) => string },
): Settings {
  const t = TEMPLATES[id];
  const say = (value: Word) => word(value, options.lang, options.cyrillic);
  const expense = t.expense.map((name) => ({ id: newId(), kind: 'expense' as const, name: say(name), archived: false }));
  const income = t.income.map((name) => ({ id: newId(), kind: 'income' as const, name: say(name), archived: false }));
  const accounts: Account[] = t.accounts.map((a) => ({ id: newId(), name: say(a.name), kind: a.kind, opening: 0, target: 0, due: null, archived: false }));
  const goalAccounts: Account[] = t.goals.map((name) => ({ id: newId(), name: say(name), kind: 'goal', opening: 0, target: 0, due: null, archived: false }));

  const recurring: Recurring[] = t.recurring.map((seed) => ({
    id: newId(),
    title: say(seed.title),
    kind: seed.kind,
    amount: 0,
    category: (seed.kind === 'income' ? income : expense)[seed.category]?.id ?? null,
    account: seed.account !== undefined ? (accounts[seed.account]?.id ?? null) : null,
    party: null,
    day: seed.day,
    every: seed.every ?? 'month',
    from: options.month,
    until: null,
    remind: false,
    // Amounts are the household's own: each waits, archived, until it gets one.
    archived: true,
  }));

  const labels = Object.fromEntries(
    (Object.keys(t.labels) as (keyof Labels)[]).map((key) => [key, t.labels[key] ? say(t.labels[key]!) : '']),
  ) as Labels;

  return {
    ...emptySettings(),
    template: id,
    name: options.name,
    currency: options.currency,
    period: { kind: t.period, start: null, end: null },
    features: { ...t.features },
    labels,
    categories: [...expense, ...income],
    accounts: [...accounts, ...goalAccounts],
    recurring,
    write: [...t.write],
    read: [...t.read],
  };
}
