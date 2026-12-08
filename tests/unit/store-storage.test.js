import { describe, expect, it, vi } from 'vitest';
import { createStore } from '../../src/store.js';
import { createStorage } from '../../src/lib/storage.js';

/** localStorage em memória (com opção de simular cota cheia) */
function memoryStorage(initial = {}, { full = false } = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      if (full) throw new DOMException('quota', 'QuotaExceededError');
      map.set(k, String(v));
    },
    dump: () => Object.fromEntries(map),
  };
}

/** Preferences nativo simulado */
function nativePrefs(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get: vi.fn(async ({ key }) => ({ value: map.has(key) ? map.get(key) : null })),
    set: vi.fn(async ({ key, value }) => { map.set(key, value); }),
  };
}

const newStore = (save = vi.fn()) => ({ save, store: createStore({ save, today: () => '2026-12-08' }) });

describe('store: lançamentos', () => {
  it('adiciona, valida, vai para o mês do lançamento e grava', () => {
    const { store, save } = newStore();
    const listener = vi.fn();
    store.subscribe(listener);
    const t = store.addTransaction({ type: 'despesa', amount: '19.999', category: 'Uber', date: '2026-10-02', desc: ' ida ' });
    expect(t).toMatchObject({ amount: 20, category: 'Uber', desc: 'ida' });
    expect(store.ui.month).toBe('2026-10');
    expect(save).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith('tx-add');
  });
  it('recusa lançamento inválido sem gravar', () => {
    const { store, save } = newStore();
    expect(() => store.addTransaction({ type: 'despesa', amount: 0, category: 'Uber', date: '2026-12-01' })).toThrow();
    expect(() => store.addTransaction({ type: 'despesa', amount: 10, category: 'Uber', date: '2026-02-30' })).toThrow();
    expect(store.data.transactions).toHaveLength(0);
    expect(save).not.toHaveBeenCalled();
  });
  it('exclui e desfaz na mesma posição', () => {
    const { store } = newStore();
    const a = store.addTransaction({ type: 'despesa', amount: 1, category: 'A', date: '2026-12-01' });
    const b = store.addTransaction({ type: 'despesa', amount: 2, category: 'B', date: '2026-12-01' });
    const c = store.addTransaction({ type: 'despesa', amount: 3, category: 'C', date: '2026-12-01' });
    const removed = store.deleteTransaction(b.id);
    expect(store.data.transactions.map((t) => t.id)).toEqual([a.id, c.id]);
    store.restoreTransaction(removed);
    expect(store.data.transactions.map((t) => t.id)).toEqual([a.id, b.id, c.id]);
    expect(store.deleteTransaction('nao-existe')).toBeNull();
  });
});

describe('store: editar lançamento', () => {
  it('altera o mesmo item, mantém o id, leva a tela ao mês e salva', () => {
    const { store, save } = newStore();
    const a = store.addTransaction({ type: 'despesa', amount: 10, category: 'Uber', date: '2026-12-01' });
    const reasons = [];
    store.subscribe((r) => reasons.push(r));
    const b = store.updateTransaction(a.id, { type: 'receita', amount: 0.1 + 0.2, category: 'Salário', date: '2027-01-02', desc: '  bônus ' });
    expect(b).toMatchObject({ id: a.id, type: 'receita', amount: 0.3, category: 'Salário', date: '2027-01-02', desc: 'bônus' });
    expect(store.data.transactions).toHaveLength(1);
    expect(store.ui.month).toBe('2027-01');
    expect(reasons).toEqual(['tx-edit']);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('recusa dados inválidos ou id desconhecido sem mudar nada', () => {
    const { store } = newStore();
    const a = store.addTransaction({ type: 'despesa', amount: 10, category: 'Uber', date: '2026-12-01' });
    expect(() => store.updateTransaction(a.id, { type: 'despesa', amount: 0, category: 'Uber', date: '2026-12-01' })).toThrow();
    expect(() => store.updateTransaction(a.id, { type: 'despesa', amount: 5, category: 'Uber', date: '2026-02-31' })).toThrow();
    expect(() => store.updateTransaction('x', { type: 'despesa', amount: 5, category: 'Uber', date: '2026-12-01' })).toThrow();
    expect(store.data.transactions[0]).toEqual(a);
  });
});

describe('store: configurações', () => {
  it('orçamento: positivo, arredondado; vazio ou negativo remove', () => {
    const { store } = newStore();
    expect(store.setBudget('5000.456')).toBe(5000.46);
    expect(store.setBudget('')).toBe(0);
    expect(store.setBudget(-3)).toBe(0);
  });
  it('limites: define, recusa inválido, remove', () => {
    const { store } = newStore();
    expect(store.setLimit('Uber', '200')).toBe(true);
    expect(store.setLimit('Uber', 'abc')).toBe(false);
    expect(store.setLimit('', 10)).toBe(false);
    expect(store.data.limits).toEqual({ Uber: 200 });
    expect(store.removeLimit('Uber')).toBe(true);
    expect(store.removeLimit('Uber')).toBe(false);
  });
  it('categorias: sem duplicar (ignora maiúsculas), sem vazias', () => {
    const { store } = newStore();
    expect(store.addCategory('despesa', ' Pets ')).toBe('added');
    expect(store.addCategory('despesa', 'pets')).toBe('exists');
    expect(store.addCategory('despesa', '   ')).toBe('invalid');
    expect(store.addCategory('outro', 'X')).toBe('invalid');
    expect(store.data.categories.despesa).toContain('Pets');
    expect(store.removeCategory('despesa', 'Pets')).toBe(true);
    expect(store.removeCategory('despesa', 'Pets')).toBe(false);
  });
  it('setUi muda o estado da tela e avisa, sem gravar', () => {
    const { store, save } = newStore();
    const listener = vi.fn();
    const off = store.subscribe(listener);
    store.setUi({ month: '2026-01' });
    expect(store.ui.month).toBe('2026-01');
    expect(listener).toHaveBeenCalledWith('ui');
    off();
    store.setUi({ month: '2026-02' });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
  });
  it('replace troca tudo; persist:false não grava', () => {
    const { store, save } = newStore();
    store.replace({ transactions: [], categories: { despesa: ['X'], receita: [], investimento: [] }, budget: 1, limits: {} }, { persist: false });
    expect(store.data.categories.despesa).toEqual(['X']);
    expect(save).not.toHaveBeenCalled();
  });
});

describe('armazenamento', () => {
  const data = { transactions: [{ id: '1', type: 'despesa', amount: 1, category: 'A', date: '2026-12-01', desc: '' }], categories: { despesa: ['A'] }, budget: 100, limits: { A: 5 } };

  it('navegador: grava e lê do localStorage', async () => {
    const local = memoryStorage();
    const s = createStorage({ local });
    await s.save(data);
    expect(local.dump().fin_budget).toBe('100');
    expect(await s.load()).toEqual(data);
  });
  it('navegador: dados corrompidos viram padrão, sem quebrar', async () => {
    const local = memoryStorage({ fin_transactions: '{quebrado', fin_limits: 'null', fin_budget: 'abc' });
    expect(await createStorage({ local }).load()).toEqual({ transactions: [], categories: null, budget: 0, limits: {} });
  });
  it('navegador: avisa quando a cota está cheia', async () => {
    const onError = vi.fn();
    await createStorage({ local: memoryStorage({}, { full: true }), onError }).save(data);
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('armazenamento do navegador cheio'));
  });
  it('app: na primeira abertura copia o localStorage para o nativo', async () => {
    const local = memoryStorage({ fin_budget: '300', fin_transactions: JSON.stringify(data.transactions) });
    const native = nativePrefs();
    const loaded = await createStorage({ local, getNative: async () => native }).load();
    expect(loaded.budget).toBe(300);
    expect(native.map.get('fin_budget')).toBe('300');
    expect(native.map.has('fin_limits')).toBe(false);
  });
  it('app: o nativo tem prioridade sobre o localStorage', async () => {
    const local = memoryStorage({ fin_budget: '1' });
    const native = nativePrefs({ fin_budget: '999' });
    expect((await createStorage({ local, getNative: async () => native }).load()).budget).toBe(999);
    expect(native.set).not.toHaveBeenCalled();
  });
  it('app: grava no nativo em ordem (o último valor vence)', async () => {
    const native = nativePrefs();
    const s = createStorage({ local: memoryStorage(), getNative: async () => native });
    s.save({ ...data, budget: 1 });
    s.save({ ...data, budget: 2 });
    await s.save({ ...data, budget: 3 });
    expect(native.map.get('fin_budget')).toBe('3');
  });
  it('app: falha do nativo vira aviso, e a leitura cai para o local', async () => {
    const onError = vi.fn();
    const broken = { get: async () => { throw new Error('x'); }, set: async () => { throw new Error('x'); } };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = createStorage({ local: memoryStorage({ fin_budget: '7' }), getNative: async () => broken, onError });
    expect((await s.load()).budget).toBe(7);
    await s.save(data);
    expect(onError).toHaveBeenCalledWith('Não foi possível salvar no aparelho');
    warn.mockRestore();
  });
});
