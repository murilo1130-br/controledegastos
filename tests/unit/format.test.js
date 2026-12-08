import { describe, expect, it } from 'vitest';
import {
  addMonths, esc, formatCurrency, formatPct, initials, isoDate, monthKey, monthLabel, monthParts,
  monthTitle, plural, roundMoney, shortMonth, toCents, uid, weekdayShort,
} from '../../src/lib/format.js';

// Intl usa espaço não separável entre "R$" e o número
const norm = (s) => s.replace(/\u00A0/g, ' ');

describe('formatação de dinheiro', () => {
  it('formata em reais', () => {
    expect(norm(formatCurrency(1234.5))).toBe('R$ 1.234,50');
    expect(norm(formatCurrency(0))).toBe('R$ 0,00');
    expect(norm(formatCurrency(undefined))).toBe('R$ 0,00');
    expect(norm(formatCurrency(-10))).toBe('-R$ 10,00');
  });
  it('percentual com vírgula decimal', () => {
    expect(formatPct(0.427, 1)).toBe('42,7%');
    expect(formatPct(1.234)).toBe('123%');
  });
  it('centavos sem erro de ponto flutuante', () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(toCents(19.99)).toBe(1999);
  });
});

describe('datas', () => {
  it('usa o fuso local, não UTC', () => {
    expect(isoDate(new Date(2026, 11, 31, 23, 30))).toBe('2026-12-31');
    expect(monthKey(new Date(2026, 0, 1))).toBe('2026-01');
  });
  it('dias do mês, incluindo ano bissexto', () => {
    expect(monthParts('2024-02').days).toBe(29);
    expect(monthParts('2026-02').days).toBe(28);
    expect(monthParts('2026-12')).toEqual({ year: 2026, month: 12, days: 31 });
  });
  it('soma meses atravessando o ano', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-03', -14)).toBe('2025-01');
  });
  it('nomes em português', () => {
    expect(monthLabel('2026-12')).toBe('dezembro · 2026');
    expect(monthTitle('2026-03')).toBe('Março de 2026');
    expect(shortMonth('2026-08')).toBe('Ago');
    expect(weekdayShort('2026-12-08')).toBe('ter');
  });
});

describe('textos', () => {
  it('escapa HTML', () => {
    expect(esc('<img src=x onerror="a()">')).toBe('&lt;img src=x onerror=&quot;a()&quot;&gt;');
    expect(esc("it's & co")).toBe('it&#39;s &amp; co');
    expect(esc(null)).toBe('');
  });
  it('iniciais de categorias', () => {
    expect(initials('Plano de saúde')).toBe('PD');
    expect(initials('Cinema/teatro')).toBe('CT');
    expect(initials('!!!')).toBe('•');
  });
  it('plural', () => {
    expect(plural(1, 'dia', 'dias')).toBe('1 dia');
    expect(plural(3, 'dia', 'dias')).toBe('3 dias');
  });
  it('ids únicos e seguros', () => {
    const ids = new Set(Array.from({ length: 500 }, uid));
    expect(ids.size).toBe(500);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});
