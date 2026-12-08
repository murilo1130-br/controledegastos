import { describe, expect, it } from 'vitest';
import {
  isValidDate, parseBackup, sanitizeBudget, sanitizeCategories, sanitizeLimits, sanitizeState,
  sanitizeTransaction, sanitizeTransactions, serializeBackup,
} from '../../src/lib/backup.js';
import { DEFAULT_CATEGORIES } from '../../src/config.js';

const good = { id: '1702000000000', type: 'despesa', amount: 12.5, category: 'Uber', date: '2026-12-06', desc: 'Volta' };

describe('datas válidas', () => {
  it('aceita datas reais e rejeita impossíveis', () => {
    expect(isValidDate('2024-02-29')).toBe(true);
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidDate('2026-02-31')).toBe(false);
    expect(isValidDate('2026-13-01')).toBe(false);
    expect(isValidDate('06/12/2026')).toBe(false);
    expect(isValidDate(20261206)).toBe(false);
  });
});

describe('validação de lançamentos', () => {
  it('mantém um lançamento correto (inclusive ids antigos numéricos)', () => {
    expect(sanitizeTransaction(good)).toEqual(good);
  });
  it.each([
    ['sem valor', { amount: undefined }],
    ['valor zero', { amount: 0 }],
    ['valor negativo', { amount: -5 }],
    ['valor gigante', { amount: 1e12 }],
    ['valor não numérico', { amount: 'abc' }],
    ['NaN', { amount: NaN }],
    ['Infinity', { amount: Infinity }],
    ['tipo desconhecido', { type: 'transferencia' }],
    ['data inválida', { date: '2026-02-30' }],
    ['sem data', { date: undefined }],
    ['categoria vazia', { category: '   ' }],
  ])('descarta: %s', (_name, patch) => {
    expect(sanitizeTransaction({ ...good, ...patch })).toBeNull();
  });
  it('descarta o que não é objeto', () => {
    for (const v of [null, 1, 'x', [], true]) expect(sanitizeTransaction(v)).toBeNull();
  });
  it('aceita valor em texto com vírgula e arredonda para centavos', () => {
    expect(sanitizeTransaction({ ...good, amount: '10,555' }).amount).toBe(10.56);
  });
  it('troca ids perigosos por um id seguro (bloqueia injeção de código)', () => {
    const t = sanitizeTransaction({ ...good, id: "x');alert(1);//" });
    expect(t.id).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(t.id).not.toContain("'");
  });
  it('limpa caracteres de controle e corta textos longos', () => {
    const t = sanitizeTransaction({ ...good, category: 'Uber\n\t', desc: 'a\u0000b'.padEnd(200, 'c') });
    expect(t.category).toBe('Uber');
    expect(t.desc).toHaveLength(80);
    expect(t.desc.startsWith('a b')).toBe(true);
  });
  it('lista: descarta inválidos, conta e resolve ids repetidos', () => {
    const { items, dropped } = sanitizeTransactions([good, { ...good }, { bad: true }, null]);
    expect(items).toHaveLength(2);
    expect(dropped).toBe(2);
    expect(items[0].id).not.toBe(items[1].id);
    expect(sanitizeTransactions('nada')).toEqual({ items: [], dropped: 0 });
  });
});

describe('validação de configurações', () => {
  it('categorias: padrão quando ausentes, sem duplicadas nem vazias', () => {
    expect(sanitizeCategories(null)).toEqual(DEFAULT_CATEGORIES);
    const c = sanitizeCategories({ despesa: ['A', 'A', ' ', 'B'], receita: 'x' });
    expect(c.despesa).toEqual(['A', 'B']);
    expect(c.receita).toEqual(DEFAULT_CATEGORIES.receita);
    expect(c.investimento).toEqual(DEFAULT_CATEGORIES.investimento);
  });
  it('limites: só valores positivos e finitos', () => {
    expect(sanitizeLimits({ Uber: 100, Luz: '50.5', X: -1, Y: 'abc', '': 10 })).toEqual({ Uber: 100, Luz: 50.5 });
    expect(sanitizeLimits([1, 2])).toEqual({});
  });
  it('orçamento', () => {
    expect(sanitizeBudget('5000')).toBe(5000);
    expect(sanitizeBudget(-1)).toBe(0);
    expect(sanitizeBudget('abc')).toBe(0);
  });
  it('estado completo a partir de nada', () => {
    const { state, dropped } = sanitizeState();
    expect(state).toEqual({ transactions: [], categories: DEFAULT_CATEGORIES, budget: 0, limits: {} });
    expect(dropped).toBe(0);
  });
});

describe('arquivo de backup', () => {
  const data = { transactions: [good], categories: DEFAULT_CATEGORIES, budget: 3000, limits: { Uber: 200 } };
  it('ida e volta preserva os dados', () => {
    const text = serializeBackup(data, new Date('2026-12-08T12:00:00Z'));
    const parsed = JSON.parse(text);
    expect(parsed).toMatchObject({ app: 'minhas-financas', version: 1, exportedAt: '2026-12-08T12:00:00.000Z' });
    expect(parseBackup(text).state).toEqual(data);
  });
  it('aceita backups da primeira versão (sem campo de versão)', () => {
    expect(parseBackup(JSON.stringify({ transactions: [good] })).state.transactions).toEqual([good]);
  });
  it('rejeita arquivos que não são backup', () => {
    expect(() => parseBackup('isso não é json')).toThrow('não é um backup válido');
    expect(() => parseBackup('{"foo": 1}')).toThrow('não é um backup do app');
    expect(() => parseBackup('[1,2,3]')).toThrow('não é um backup do app');
  });
});
