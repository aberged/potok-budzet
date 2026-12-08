import { describe, expect, it } from 'vitest';
import { keys, toCyrillic, translator } from './i18n';

describe('i18n', () => {
  it('has every word in Serbian and in English', () => {
    expect([...keys.en].sort()).toEqual([...keys.sr].sort());
  });

  it('has a word for every key the code asks for', () => {
    const known = new Set(keys.sr);
    const files = import.meta.glob<string>(['./views/*.ts', './store/*.ts'], { query: '?raw', import: 'default', eager: true });
    const code = Object.values(files).join('\n');
    const asked = [...code.matchAll(/\bt\('([A-Za-z_]+)'/g)].map((m) => m[1]);
    expect(asked.length).toBeGreaterThan(100);
    expect(asked.filter((key) => !known.has(key))).toEqual([]);
  });

  it('fills in values and picks Serbian plurals by the last digits', () => {
    const t = translator('sr');
    expect(t('ofPlan', { amount: '5 din.' })).toBe('od plana 5 din.');
    expect(t('goalPerMonth', { amount: '5 din.', day: '30. 6. 2027.' })).toBe('Odvajaj 5 din. mesečno do 30. 6. 2027.');
    expect(t('goalLeft', { amount: '5 din.' })).toBe('Nedostaje još 5 din.');
    expect([1, 2, 5, 11, 12, 21, 22, 25, 101].map((n) => t.plural('transactions', n))).toEqual([
      '1 unos',
      '2 unosa',
      '5 unosa',
      '11 unosa',
      '12 unosa',
      '21 unos',
      '22 unosa',
      '25 unosa',
      '101 unos',
    ]);
    expect(translator('en').plural('transactions', 1)).toBe('1 entry');
    expect(translator('en').plural('transactions', 2)).toBe('2 entries');
  });

  it('writes Cyrillic from the Latin, keeping placeholders and names', () => {
    expect(toCyrillic('Ljubav, njiva, džep')).toBe('Љубав, њива, џеп');
    expect(toCyrillic('Uplati {amount} u Potok')).toBe('Уплати {amount} у Поток');
    expect(toCyrillic('Uvezi izvod (.csv)')).toBe('Увези извод (.csv)');
    expect(translator('sr-Cyrl')('tabPlan')).toBe('План');
    expect(translator('sr-Cyrl').lang).toBe('sr-Cyrl');
  });
});
