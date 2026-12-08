import { describe, expect, it } from 'vitest';
import { csvAmount, csvCell, decode, detectSeparator, guessMapping, importKeys, parseCsv, readDate, readStatement, toCsv } from './csv';

describe('CSV out', () => {
  it('quotes what would break a cell and starts with a BOM', () => {
    expect(csvCell('Hrana', ';')).toBe('Hrana');
    expect(csvCell('a;b', ';')).toBe('"a;b"');
    expect(csvCell('rekao je "da"', ',')).toBe('"rekao je ""da"""');
    const file = toCsv([['Datum', 'Iznos'], ['2026-12-08', '1,5']], ';');
    expect(file.charCodeAt(0)).toBe(0xfeff);
    expect(file.slice(1)).toBe('Datum;Iznos\r\n2026-12-08;1,5\r\n');
  });

  it('writes amounts with the language’s decimal mark and no groups', () => {
    expect(csvAmount(123_450, 'sr')).toBe('1234,50');
    expect(csvAmount(-123_400, 'en')).toBe('-1234');
  });
});

describe('CSV in', () => {
  it('reads quotes, separators and line breaks inside them', () => {
    expect(parseCsv('a;"b;c";"d ""e"""\r\n\r\n1;"two\nlines";3', ';')).toEqual([
      ['a', 'b;c', 'd "e"'],
      ['1', 'two\nlines', '3'],
    ]);
  });

  it('finds the separator', () => {
    expect(detectSeparator('Datum;Opis;Iznos\n08.12.2026;Maxi;-1.234,50')).toBe(';');
    expect(detectSeparator('Date,Description,Amount\n2026-12-08,Shop,-12.50')).toBe(',');
    expect(detectSeparator('Date\tAmount\n2026-12-08\t5')).toBe('\t');
  });

  it('reads UTF-8 and falls back to Windows-1250', () => {
    const utf8 = new TextEncoder().encode('﻿Čačak');
    expect(decode(utf8)).toBe('Čačak');
    expect(decode(new Uint8Array([0xc8, 0x61, 0xe8, 0x61, 0x6b]))).toBe('Čačak');
  });

  it('reads the dates banks write', () => {
    expect(readDate('08.12.2026', 'dmy')).toBe('2026-12-08');
    expect(readDate('8.12.2026.', 'dmy')).toBe('2026-12-08');
    expect(readDate('08.12.26 14:33', 'dmy')).toBe('2026-12-08');
    expect(readDate('2026-12-08', 'ymd')).toBe('2026-12-08');
    expect(readDate('12/08/2026', 'mdy')).toBe('2026-12-08');
    expect(readDate('31.02.2026', 'dmy')).toBeNull();
    expect(readDate('juče', 'dmy')).toBeNull();
  });

  it('guesses a statement with one amount column', () => {
    const rows = parseCsv('Datum;Opis;Iznos\n08.12.2026;Maxi;-1.234,50\n09.12.2026;Plata;150.000,00', ';');
    const mapping = guessMapping(rows);
    expect(mapping).toMatchObject({ header: true, date: 0, text: 1, amount: 2, out: null, in: null, dateFormat: 'dmy', decimal: ',' });
    expect(readStatement(rows, mapping).rows).toEqual([
      { line: 2, date: '2026-12-08', amount: -123_450, text: 'Maxi' },
      { line: 3, date: '2026-12-09', amount: 15_000_000, text: 'Plata' },
    ]);
  });

  it('guesses debit and credit columns, and leaves out rows it cannot read', () => {
    const rows = parseCsv(
      'Datum valute;Svrha;Duguje;Potražuje\n2026-12-08;EPS;4800.00;\n2026-12-09;Uplata;;1500.50\nzbir;;;\n2026-12-10;Nula;0;0',
      ';',
    );
    const mapping = guessMapping(rows);
    expect(mapping).toMatchObject({ amount: null, out: 2, in: 3, text: 1, dateFormat: 'ymd', decimal: '.' });
    const { rows: good, bad } = readStatement(rows, mapping);
    expect(good.map((r) => r.amount)).toEqual([-480_000, 150_050]);
    expect(bad).toEqual([{ line: 4, reason: 'date' }]);
  });

  it('keys rows so the same statement adds nothing twice, and twin rows stay two', () => {
    const rows = [
      { line: 2, date: '2026-12-08', amount: -50_000, text: 'Kafa' },
      { line: 3, date: '2026-12-08', amount: -50_000, text: 'KAFA' },
      { line: 4, date: '2026-12-08', amount: -60_000, text: 'Kafa' },
    ];
    const keys = importKeys(rows);
    expect(keys[1]).toBe(`${keys[0]}#2`);
    expect(keys[2]).not.toBe(keys[0]);
    expect(importKeys(rows)).toEqual(keys);
    for (const key of keys) expect(key).toMatch(/^[a-z0-9:#-]{1,40}$/);
  });
});
