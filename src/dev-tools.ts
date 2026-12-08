import './dev-theme.css';
import { language, toCyrillic } from './i18n';
import { TX, toConfigData, type Settings, type TemplateId } from './model/config';
import { today } from './model/format';
import { monthOf, shiftMonth } from './model/period';
import { templateSettings } from './model/templates';
import { emptyTx, toTxData, type Tx } from './model/tx';

// Dev only (main.ts imports it in its DEV block): a budget of one of the five
// kinds, with three months of entries and this month so far, in the dev store.
// `?seed=household` (the default), `association`, `project`, `building` or
// `business` picks the kind, `?seed=empty` starts with no config, so the setup
// shows. `?lang=en` or `?lang=sr-Cyrl` tries a language, `?viewer=member`
// (or `reader`, `outsider`, `guest`) another viewer (see potok-dev.ts). The
// editor is viewer 1, the member viewer 3. To start over:
// localStorage.clear() in this tab.

const CONFIG_KEY = 'potok-dev:config:default';
const VALUES_KEY = 'potok-dev:values';

const KINDS: TemplateId[] = ['household', 'association', 'project', 'building', 'business'];

/** The same numbers on every reload, so a picture of the app stays the same. */
function random(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let nextId = 7_000;

const PEOPLE: [number, string][] = [
  [1, 'dev-user'],
  [3, 'dev-member'],
  [10, 'ana'],
];

function row(tx: Tx, who: [number, string], when: string) {
  return {
    id: nextId++,
    content: 'data:',
    data: toTxData(tx),
    content_format: 'markdown',
    is_data: true,
    group_id: 1,
    parent_id: null,
    creator_id: who[0],
    creator_username: who[1],
    description_id: null,
    collection: TX,
    anonymous: false,
    revision: 0,
    managed: null,
    inserted_at: when,
    updated_at: when,
  };
}

/** A month's typical amounts, in whole units, by the order of the template's categories. */
const SPEND: Record<TemplateId, number[]> = {
  household: [38_000, 42_000, 14_000, 7_000, 4_000, 9_000, 6_000, 8_000, 3_000],
  association: [6_000, 4_000, 5_000, 2_000, 1_000],
  project: [90_000, 40_000, 35_000, 20_000, 15_000, 5_000],
  building: [12_000, 4_000, 6_000, 9_000, 5_000],
  business: [80_000, 160_000, 45_000, 30_000, 12_000, 6_000],
};

const EARN: Record<TemplateId, number[]> = {
  household: [145_000, 18_000],
  association: [0, 25_000, 60_000, 8_000],
  project: [400_000, 80_000, 30_000],
  building: [0],
  business: [260_000, 140_000],
};

const PAYEES = ['Maxi', 'Lidl', 'EPS', 'Infostan', 'SBB', 'Apoteka', 'Pijaca', 'NIS', 'DM'];

function budget(kind: TemplateId, lang: ReturnType<typeof language>, now: string): Settings {
  const month = monthOf(now);
  const settings = templateSettings(kind, {
    lang,
    name: '',
    currency: 'RSD',
    month: shiftMonth(month, -3),
    cyrillic: toCyrillic,
  });

  const expense = settings.categories.filter((c) => c.kind === 'expense');
  const income = settings.categories.filter((c) => c.kind === 'income');
  const plan: Record<string, number> = {};
  expense.forEach((c, i) => (plan[c.id] = (SPEND[kind][i] ?? 3_000) * 100));
  income.forEach((c, i) => {
    if (EARN[kind][i]) plan[c.id] = EARN[kind][i] * 100;
  });

  if (kind === 'project') {
    settings.period = { kind: 'project', start: `${shiftMonth(month, -3)}-01`, end: `${shiftMonth(month, 3)}-28` };
    for (const id of Object.keys(plan)) plan[id] *= 5;
    settings.plans = { project: plan };
  } else if (kind === 'association') {
    settings.plans = { [month.slice(0, 4)]: Object.fromEntries(Object.entries(plan).map(([id, v]) => [id, v * 12])) };
  } else {
    settings.plans = { [month]: plan, [shiftMonth(month, -1)]: plan };
  }

  // Opening balances, a goal with a target and a date, and the recurring
  // items the household has given amounts to.
  const opening = [24_000, 180_000, -12_000, 300_000];
  settings.accounts.forEach((a, i) => {
    a.opening = (opening[i] ?? 0) * 100;
    if (a.kind === 'goal') {
      a.opening = 60_000 * 100;
      a.target = 400_000 * 100;
      a.due = `${Number(month.slice(0, 4)) + 1}-06-30`;
    }
  });
  settings.recurring.forEach((r, i) => {
    const amount = [45_000, 6_500, 4_800, 3_200, 145_000][i];
    if (amount) Object.assign(r, { amount: amount * 100, archived: false, remind: i === 0 });
  });

  if (kind === 'association') {
    settings.parties = Array.from({ length: 12 }, (_, i) => ({
      id: `member${i + 1}`,
      name: ['Ana Petrović', 'Marko Ilić', 'Jelena Simić', 'Nikola Đorđević', 'Milica Kostić', 'Stefan Pavlović', 'Ivana Lukić', 'Luka Marković', 'Sara Nikolić', 'Petar Jovanović', 'Teodora Stanković', 'Vuk Popović'][i],
      expected: 3_000 * 100,
      every: 'year' as const,
      archived: false,
    }));
  }
  if (kind === 'building') {
    settings.parties = Array.from({ length: 16 }, (_, i) => ({
      id: `flat${i + 1}`,
      name: `${lang === 'en' ? 'Flat' : lang === 'sr-Cyrl' ? 'Стан' : 'Stan'} ${i + 1}`,
      expected: 2_500 * 100,
      every: 'month' as const,
      archived: false,
    }));
  }

  return settings;
}

function entries(kind: TemplateId, settings: Settings, now: string) {
  const next = random(KINDS.indexOf(kind) + 7);
  const month = monthOf(now);
  const day = Number(now.slice(8, 10));
  const expense = settings.categories.filter((c) => c.kind === 'expense');
  const income = settings.categories.filter((c) => c.kind === 'income');
  const spendFrom = settings.accounts.filter((a) => a.kind !== 'goal' && a.kind !== 'savings');
  const goal = settings.accounts.find((a) => a.kind === 'goal');
  const bank = settings.accounts.find((a) => a.kind === 'bank');
  const rows: object[] = [];
  const who = () => PEOPLE[Math.floor(next() * PEOPLE.length)];

  const add = (date: string, tx: Partial<Tx>, person = who()) => {
    rows.push(row({ ...emptyTx(tx.kind ?? 'expense', date), ...tx }, person, `${date}T${String(8 + Math.floor(next() * 12)).padStart(2, '0')}:15:00Z`));
  };

  for (let back = 3; back >= 0; back -= 1) {
    const m = shiftMonth(month, -back);
    const lastDay = back === 0 ? day : 28;
    const dayOf = () => `${m}-${String(1 + Math.floor(next() * lastDay)).padStart(2, '0')}`;

    expense.forEach((c, i) => {
      const whole = (SPEND[kind][i] ?? 3_000) * (back === 0 ? day / 30 : 0.8 + next() * 0.45);
      const count = 1 + Math.floor(next() * 4);
      for (let n = 0; n < count; n += 1) {
        const amount = Math.round((whole / count) * (0.7 + next() * 0.6)) * 100;
        if (amount <= 0) continue;
        add(dayOf(), {
          kind: 'expense',
          amount,
          category: c.id,
          account: spendFrom.length > 0 ? spendFrom[Math.floor(next() * spendFrom.length)].id : null,
          payee: settings.features.payee ? PAYEES[Math.floor(next() * PAYEES.length)] : '',
        });
      }
    });

    income.forEach((c, i) => {
      const whole = EARN[kind][i];
      if (!whole || (back === 0 && day < 5)) return;
      add(`${m}-05`, { kind: 'income', amount: Math.round(whole * (0.9 + next() * 0.2)) * 100, category: c.id, account: bank?.id ?? null }, PEOPLE[0]);
    });

    if (goal && bank && (back > 0 || day >= 10)) {
      add(`${m}-10`, { kind: 'transfer', amount: 20_000 * 100, account: bank.id, to: goal.id, note: '' }, PEOPLE[0]);
    }
  }

  // Who paid: most members this year, most flats this month.
  const fees = settings.categories.find((c) => c.kind === 'income');
  settings.parties.forEach((p, i) => {
    if (i % 4 === 3) return;
    const date = kind === 'building' ? `${month}-${String(Math.min(day, 2 + i)).padStart(2, '0')}` : `${shiftMonth(month, -(i % 3))}-12`;
    add(date, { kind: 'income', amount: p.expected, category: fees?.id ?? null, party: p.id, account: bank?.id ?? null }, PEOPLE[0]);
  });

  // The rent of last month, confirmed from the recurring item.
  const rent = settings.recurring.find((r) => !r.archived && r.kind === 'expense');
  if (rent) {
    const last = shiftMonth(month, -1);
    add(`${last}-${String(rent.day).padStart(2, '0')}`, {
      kind: 'expense',
      amount: rent.amount,
      category: rent.category,
      account: rent.account,
      rec: rent.id,
      due: last,
      note: rent.title,
    }, PEOPLE[0]);
  }

  return rows;
}

export function seedDev() {
  const params = new URLSearchParams(location.search);
  const lang = params.get('lang');
  if (lang) document.documentElement.lang = lang;

  const seed = params.get('seed');
  if (seed === 'empty' || localStorage.getItem(CONFIG_KEY)) return;

  const kind = KINDS.includes(seed as TemplateId) ? (seed as TemplateId) : 'household';
  const now = today();
  const settings = budget(kind, language(document.documentElement.lang), now);
  localStorage.setItem(CONFIG_KEY, JSON.stringify({ id: 900_000, revision: 0, data: toConfigData(settings), updated_at: new Date().toISOString() }));

  const others = JSON.parse(localStorage.getItem(VALUES_KEY) || '[]');
  localStorage.setItem(VALUES_KEY, JSON.stringify([...others, ...entries(kind, settings, now)]));
}
