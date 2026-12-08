import { describe, expect, it } from 'vitest';
import { money } from './format';
import { amountInput, MAX_AMOUNT, parseAmount, parseStatementAmount } from './money';

describe('parseAmount', () => {
  it('reads amounts as people type them', () => {
    expect(parseAmount('1234')).toBe(123_400);
    expect(parseAmount('1.234')).toBe(123_400);
    expect(parseAmount('1.234,50')).toBe(123_450);
    expect(parseAmount('1,234.50')).toBe(123_450);
    expect(parseAmount('1234,5')).toBe(123_450);
    expect(parseAmount('12.5')).toBe(1_250);
    expect(parseAmount('1 234 567')).toBe(123_456_700);
  });

  it('turns away what is not an amount', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('12.34.56')).toBeNull();
    expect(parseAmount('1,2345')).toBeNull();
    expect(parseAmount('0')).toBeNull();
    expect(parseAmount('-5')).toBeNull();
  });

  it('takes zero and a minus only where they are allowed', () => {
    expect(parseAmount('0', { zero: true })).toBe(0);
    expect(parseAmount('-1.500', { negative: true })).toBe(-150_000);
    expect(parseAmount('−20', { negative: true })).toBe(-2_000);
  });

  it('stops at a billion', () => {
    expect(parseAmount('1.000.000.000')).toBe(MAX_AMOUNT);
    expect(parseAmount('1.000.000.001')).toBeNull();
  });
});

describe('parseStatementAmount', () => {
  it('reads a bank’s ways of writing a minus', () => {
    expect(parseStatementAmount('-1.234,50', ',')).toBe(-123_450);
    expect(parseStatementAmount('1.234,50-', ',')).toBe(-123_450);
    expect(parseStatementAmount('(99.90)', '.')).toBe(-9_990);
    expect(parseStatementAmount('2,500.00 RSD', '.')).toBe(250_000);
    expect(parseStatementAmount('15000', ',')).toBe(1_500_000);
  });

  it('gives null for an empty or broken cell', () => {
    expect(parseStatementAmount('', ',')).toBeNull();
    expect(parseStatementAmount('n/a', ',')).toBeNull();
  });
});

describe('amountInput and money', () => {
  it('writes an amount back for its field', () => {
    expect(amountInput(123_450, 'sr')).toBe('1234,50');
    expect(amountInput(123_450, 'en')).toBe('1234.50');
    expect(amountInput(-50_000, 'sr')).toBe('-500');
  });

  it('shows dinars in Serbian with decimals only when there are para', () => {
    expect(money(123_400, 'RSD', 'sr')).toBe('1.234 din.');
    expect(money(123_450, 'RSD', 'sr')).toBe('1.234,50 din.');
    expect(money(123_400, 'RSD', 'sr-Cyrl')).toBe('1.234 дин.');
    expect(money(150_000, 'EUR', 'en', { sign: true })).toBe('+1,500 EUR');
  });
});
