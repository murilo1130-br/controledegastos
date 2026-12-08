// Estado do app e todas as alterações de dados. Cada alteração grava e avisa quem estiver ouvindo.
import { DEFAULT_CATEGORIES, MAX_AMOUNT, MAX_CATEGORY, TX_TYPES } from './config.js';
import { sanitizeTransaction } from './lib/backup.js';
import { roundMoney, uid } from './lib/format.js';

/**
 * @param {{ save?: (data: object) => unknown, today?: () => string }} deps
 */
export function createStore({ save = () => {}, today }) {
  const data = { transactions: [], categories: structuredClone(DEFAULT_CATEGORIES), budget: 0, limits: {} };
  const ui = { month: today().slice(0, 7), listFilter: 'todos', chartType: 'despesa', barMode: 'meses' };
  const listeners = new Set();

  const emit = (reason) => listeners.forEach((fn) => fn(reason));
  const commit = (reason) => {
    save(data);
    emit(reason);
  };

  return {
    data,
    ui,
    today,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** Troca todos os dados (carregamento inicial ou backup importado, já validados). */
    replace(next, { persist = true } = {}) {
      Object.assign(data, structuredClone(next));
      if (persist) commit('replace');
      else emit('replace');
    },
    setUi(patch) {
      Object.assign(ui, patch);
      emit('ui');
    },

    addTransaction({ type, amount, category, date, desc = '' }) {
      const tx = sanitizeTransaction({ id: uid(), type, amount, category, date, desc });
      if (!tx) throw new Error('Lançamento inválido');
      data.transactions.push(tx);
      ui.month = tx.date.slice(0, 7);
      commit('tx-add');
      return tx;
    },
    /** Altera um lançamento existente (mesmo id). Lança erro se os dados forem inválidos. */
    updateTransaction(id, { type, amount, category, date, desc = '' }) {
      const idx = data.transactions.findIndex((t) => t.id === id);
      if (idx < 0) throw new Error('Lançamento não encontrado');
      const tx = sanitizeTransaction({ id, type, amount, category, date, desc });
      if (!tx) throw new Error('Lançamento inválido');
      data.transactions[idx] = tx;
      ui.month = tx.date.slice(0, 7);
      commit('tx-edit');
      return tx;
    },
    /** Remove e devolve o lançamento (para o "desfazer"). */
    deleteTransaction(id) {
      const idx = data.transactions.findIndex((t) => t.id === id);
      if (idx < 0) return null;
      const [removed] = data.transactions.splice(idx, 1);
      commit('tx-delete');
      return { tx: removed, idx };
    },
    restoreTransaction({ tx, idx }) {
      data.transactions.splice(Math.min(idx, data.transactions.length), 0, tx);
      commit('tx-restore');
    },

    setBudget(value) {
      const n = Number(value);
      data.budget = Number.isFinite(n) && n > 0 ? roundMoney(Math.min(n, MAX_AMOUNT)) : 0;
      commit('budget');
      return data.budget;
    },
    setLimit(category, value) {
      const n = Number(value);
      if (!category || !Number.isFinite(n) || n <= 0 || n > MAX_AMOUNT) return false;
      data.limits[category] = roundMoney(n);
      commit('limits');
      return true;
    },
    removeLimit(category) {
      if (!(category in data.limits)) return false;
      delete data.limits[category];
      commit('limits');
      return true;
    },

    /** Devolve 'added', 'exists' ou 'invalid'. */
    addCategory(type, name) {
      const clean = String(name ?? '').trim().slice(0, MAX_CATEGORY);
      if (!TX_TYPES.includes(type) || !clean) return 'invalid';
      const list = (data.categories[type] ||= []);
      if (list.some((c) => c.toLocaleLowerCase('pt-BR') === clean.toLocaleLowerCase('pt-BR'))) return 'exists';
      list.push(clean);
      commit('categories');
      return 'added';
    },
    removeCategory(type, name) {
      const list = data.categories[type] || [];
      if (!list.includes(name)) return false;
      data.categories[type] = list.filter((c) => c !== name);
      commit('categories');
      return true;
    },
  };
}
