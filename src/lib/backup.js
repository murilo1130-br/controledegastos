// Validação dos dados: tudo que vem do armazenamento ou de um arquivo de backup passa por aqui.
// Um arquivo alterado ou corrompido não pode quebrar o app nem injetar código.
import { DEFAULT_CATEGORIES, MAX_AMOUNT, MAX_CATEGORY, MAX_DESC, TX_TYPES } from '../config.js';
import { roundMoney, uid } from './format.js';

const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** Data AAAA-MM-DD que existe no calendário (rejeita 2026-02-31). */
export function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d).getDate() === d;
}
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// troca caracteres de controle (quebras de linha, tabulação etc.) por espaço
// eslint-disable-next-line no-control-regex
const cleanText = (v, max) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, max);
// Identificadores só com caracteres seguros (nada de aspas, sinais ou espaços)
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** Devolve um lançamento válido ou null. */
export function sanitizeTransaction(t) {
  if (!isObj(t)) return null;
  const amount = typeof t.amount === 'string' ? Number(t.amount.replace(',', '.')) : Number(t.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) return null;
  if (!TX_TYPES.includes(t.type)) return null;
  if (!isValidDate(t.date)) return null;
  const category = cleanText(t.category, MAX_CATEGORY);
  if (!category) return null;
  const id = typeof t.id === 'string' && ID_RE.test(t.id) ? t.id : uid();
  return { id, type: t.type, amount: roundMoney(amount), category, date: t.date, desc: cleanText(t.desc, MAX_DESC) };
}

export function sanitizeTransactions(list) {
  if (!Array.isArray(list)) return { items: [], dropped: 0 };
  const seen = new Set();
  const items = [];
  for (const raw of list) {
    const t = sanitizeTransaction(raw);
    if (!t) continue;
    if (seen.has(t.id)) t.id = uid();
    seen.add(t.id);
    items.push(t);
  }
  return { items, dropped: list.length - items.length };
}

export function sanitizeCategories(value) {
  if (!isObj(value)) return structuredClone(DEFAULT_CATEGORIES);
  const out = {};
  for (const type of TX_TYPES) {
    const list = Array.isArray(value[type]) ? value[type] : DEFAULT_CATEGORIES[type];
    out[type] = [...new Set(list.map((c) => cleanText(c, MAX_CATEGORY)).filter(Boolean))];
  }
  return out;
}

export function sanitizeLimits(value) {
  if (!isObj(value)) return {};
  const out = {};
  for (const [cat, lim] of Object.entries(value)) {
    const name = cleanText(cat, MAX_CATEGORY);
    const n = Number(lim);
    if (name && Number.isFinite(n) && n > 0 && n <= MAX_AMOUNT) out[name] = roundMoney(n);
  }
  return out;
}

export function sanitizeBudget(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n <= MAX_AMOUNT ? roundMoney(n) : 0;
}

/** Estado completo e válido a partir de dados quaisquer. */
export function sanitizeState(raw = {}) {
  const { items, dropped } = sanitizeTransactions(raw.transactions);
  return {
    state: {
      transactions: items,
      categories: sanitizeCategories(raw.categories),
      budget: sanitizeBudget(raw.budget),
      limits: sanitizeLimits(raw.limits),
    },
    dropped,
  };
}

/** Lê o texto de um arquivo de backup. Lança erro com mensagem amigável se não for um backup. */
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('O arquivo não é um backup válido');
  }
  if (!isObj(data) || !Array.isArray(data.transactions)) throw new Error('O arquivo não é um backup do app');
  return sanitizeState(data);
}

export const BACKUP_VERSION = 1;

export function serializeBackup(state, now = new Date()) {
  const { transactions, categories, budget, limits } = state;
  return JSON.stringify({ app: 'minhas-financas', version: BACKUP_VERSION, exportedAt: now.toISOString(), transactions, categories, budget, limits }, null, 2);
}
