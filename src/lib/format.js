// Formatação e datas. Funções puras: não tocam no DOM.

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });

export const formatCurrency = (value) => currency.format(value || 0);
export const formatCompact = (value) => compact.format(value || 0);

/** Percentual no padrão brasileiro: 42,7% */
export const formatPct = (fraction, digits = 0) =>
  `${(fraction * 100).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;

/** Arredonda para centavos, evitando resíduos de ponto flutuante (0,1 + 0,2). */
export const toCents = (value) => Math.round(value * 100);
export const roundMoney = (value) => toCents(value) / 100;

const pad = (n) => String(n).padStart(2, '0');

/** Data local no formato AAAA-MM-DD (toISOString usaria UTC e erraria o dia à noite no Brasil). */
export const isoDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

/** Ano, mês (1–12) e número de dias de um mês "AAAA-MM". */
export function monthParts(key) {
  const [year, month] = key.split('-').map(Number);
  return { year, month, days: new Date(year, month, 0).getDate() };
}

/** Soma (ou subtrai) meses a um "AAAA-MM". */
export function addMonths(key, delta) {
  const { year, month } = monthParts(key);
  return monthKey(new Date(year, month - 1 + delta, 1));
}

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function monthName(key, style = 'long') {
  const { year, month } = monthParts(key);
  return new Date(year, month - 1, 1).toLocaleDateString('pt-BR', { month: style }).replace('.', '');
}

/** "dezembro · 2026" (o CSS deixa em maiúsculas) */
export const monthLabel = (key) => `${monthName(key)} · ${monthParts(key).year}`;
export const monthTitle = (key) => capitalize(`${monthName(key)} de ${monthParts(key).year}`);
export const shortMonth = (key) => capitalize(monthName(key, 'short'));

export function weekdayShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
}

/** Escapa texto para uso seguro dentro de HTML. */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Iniciais de uma categoria, para o selo ("Plano de saúde" → "PD"). */
export function initials(name) {
  return name.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '•';
}

/** Identificador único para lançamentos. */
export function uid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
