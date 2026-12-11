import { describe, expect, it } from 'vitest';
import { toCyrillic } from '../i18n';
import { fromConfigData, rulesFor, settingsProblems, TEMPLATE_IDS, toConfigData, TX, type TemplateId } from './config';
import { keyOf } from './period';
import { templateFacts, templateSettings } from './templates';

const make = (id: TemplateId, lang: 'sr' | 'en' | 'sr-Cyrl' = 'sr') =>
  templateSettings(id, { lang, name: 'Naš budžet', currency: 'RSD', month: '2026-12', cyrillic: toCyrillic });

describe('templates', () => {
  it.each(TEMPLATE_IDS)('%s has unique ids, a category of spending and someone who writes', (id) => {
    const s = make(id);
    const ids = [...s.categories, ...s.accounts, ...s.recurring].map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(s.categories.some((c) => c.kind === 'expense' && !c.archived)).toBe(true);
    expect(s.write.length).toBeGreaterThan(0);
    expect(s.template).toBe(id);
    expect(settingsProblems(s)).toEqual([]);
  });

  it('starts recurring items without amounts, archived, so none waits for a confirmation', () => {
    const s = make('household');
    expect(s.recurring.length).toBeGreaterThan(0);
    expect(s.recurring.every((r) => r.archived && r.amount === 0 && r.from === '2026-12')).toBe(true);
    for (const r of s.recurring) expect(s.categories.some((c) => c.id === r.category && c.kind === r.kind)).toBe(true);
  });

  it('writes the names in the editor’s language', () => {
    expect(make('household', 'sr').categories[0].name).toBe('Hrana i namirnice');
    expect(make('household', 'en').categories[0].name).toBe('Food and groceries');
    expect(make('household', 'sr-Cyrl').categories[0].name).toBe('Храна и намирнице');
  });

  it('sets each kind up as planned', () => {
    expect(templateFacts('household')).toMatchObject({ period: 'month' });
    expect(make('association').period.kind).toBe('year');
    expect(make('association').features.parties).toBe(true);
    expect(make('project').period.kind).toBe('project');
    expect(make('project').features.recurring).toBe(false);
    expect(make('building').features.parties).toBe(true);
    expect(make('business').read).toEqual(['admin']);
    expect(make('household').write).toEqual(['everyone']);
  });
});

describe('config', () => {
  it.each(TEMPLATE_IDS)('%s comes back the same from its config', (id) => {
    const s = make(id);
    s.plans = { [keyOf(s.period.kind, '2026-12-08')]: { [s.categories[0].id]: 1_500_000 } };
    expect(fromConfigData(JSON.parse(JSON.stringify(toConfigData(s))))).toEqual(s);
  });

  it('keeps the rules of the collection in step with the roles', () => {
    const s = make('association');
    expect(rulesFor(s)).toEqual({ [TX]: { write: ['admin'], read: ['everyone'], edit_own: true } });
    expect(toConfigData(s).rules).toEqual(rulesFor(s));
    s.read = [];
    expect(fromConfigData(toConfigData(s)).read).toEqual([]);
  });

  it('drops plans of deleted categories and of zero', () => {
    const s = make('household');
    const [first, second] = s.categories;
    s.plans = { '2026-12': { [first.id]: 0, [second.id]: 500, gone: 900 }, '2026-11': { [first.id]: 0 } };
    expect(toConfigData(s).plans).toEqual({ '2026-12': { [second.id]: 500 } });
  });

  it('keeps plans of every period the header may show', () => {
    const s = make('household');
    const id = s.categories[0].id;
    const plans = { '2026-12': { [id]: 100 }, '2026': { [id]: 200 }, project: { [id]: 300 }, '2026-01-15..2026-03-20': { [id]: 400 } };
    expect(fromConfigData({ ...toConfigData(s), plans }).plans).toEqual(plans);
  });

  it('takes nothing on trust', () => {
    const s = fromConfigData({
      template: 'casino',
      currency: '',
      categories: [{ id: 'ok', kind: 'expense', name: 'Hrana' }, { id: 'bad id!', kind: 'expense', name: 'X' }, 'junk'],
      roles: { write: 'everyone', read: ['everyone', 42] },
      plans: { nonsense: { ok: 100 }, '2026-12': { ok: -5 } },
    });
    expect(s.template).toBe('household');
    expect(s.currency).toBe('RSD');
    expect(s.categories.map((c) => c.id)).toEqual(['ok']);
    expect(s.write.length).toBeGreaterThan(0);
    expect(s.plans.nonsense).toBeUndefined();
  });

  it('names what keeps the settings from being saved', () => {
    const s = make('household');
    s.categories = s.categories.filter((c) => c.kind === 'income');
    s.recurring[0] = { ...s.recurring[0], archived: false, amount: 0 };
    s.write = [];
    expect(settingsProblems(s)).toEqual(['noExpenseCategory', 'recurringAmount', 'noWriters']);

    const p = make('project');
    p.period = { kind: 'project', start: '2027-01-01', end: '2026-12-01' };
    expect(settingsProblems(p)).toEqual(['projectDates']);
  });
});
