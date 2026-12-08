// Cálculos financeiros. Funções puras: recebem os dados e devolvem números, sem DOM.
import { LIMIT_WARN, MOOD_THRESHOLDS } from '../config.js';
import { monthParts, toCents } from './format.js';

/** Soma valores em centavos para não acumular erro de ponto flutuante. */
export const sumAmounts = (list) => list.reduce((acc, t) => acc + toCents(t.amount), 0) / 100;

export const inMonth = (transactions, month) => transactions.filter((t) => t.date.startsWith(month));

export function totals(txs) {
  const of = (type) => sumAmounts(txs.filter((t) => t.type === type));
  const income = of('receita');
  const expense = of('despesa');
  const invest = of('investimento');
  return { income, expense, invest, balance: (toCents(income) - toCents(expense) - toCents(invest)) / 100 };
}

/** Valores por categoria de um tipo, do maior para o menor: [[categoria, valor], ...] */
export function byCategory(txs, type = 'despesa') {
  const cents = {};
  for (const t of txs) if (t.type === type) cents[t.category] = (cents[t.category] || 0) + toCents(t.amount);
  return Object.entries(cents).map(([cat, c]) => [cat, c / 100]).sort((a, b) => b[1] - a[1]);
}

/** Linhas dos limites por categoria, as mais usadas primeiro. */
export function limitRows(limits, spentEntries) {
  const spent = Object.fromEntries(spentEntries);
  return Object.entries(limits)
    .filter(([, lim]) => lim > 0)
    .map(([cat, lim]) => {
      const val = spent[cat] || 0;
      const ratio = val / lim;
      const status = toCents(val) > toCents(lim) ? 'over' : ratio >= LIMIT_WARN ? 'warn' : 'ok';
      return { cat, lim, val, ratio, status };
    })
    .sort((a, b) => b.ratio - a.ratio);
}

/** Humor do mascote a partir da fração gasta. */
export function moodFor({ count, expense, ratio, hasOverLimit }) {
  let mood;
  if (!count) mood = 'neutro';
  else if (ratio === null) mood = expense > 0 ? 'atencao' : 'otimo';
  else if (ratio > MOOD_THRESHOLDS.critico) mood = 'critico';
  else if (ratio > MOOD_THRESHOLDS.estourou) mood = 'estourou';
  else if (ratio >= MOOD_THRESHOLDS.atencao) mood = 'atencao';
  else if (ratio >= MOOD_THRESHOLDS.ok) mood = 'ok';
  else mood = 'otimo';
  if (hasOverLimit && (mood === 'otimo' || mood === 'ok')) mood = 'atencao';
  return mood;
}

/**
 * Situação do mês: totais, referência (orçamento ou renda), quanto sobra, ritmo diário,
 * categorias acima do limite e humor do mascote.
 * @param {{transactions: object[], budget: number, limits: object, month: string, today: string}} input
 */
export function analyzeMonth({ transactions, budget, limits, month, today }) {
  const txs = inMonth(transactions, month);
  const sums = totals(txs);
  const { days } = monthParts(month);
  const isCurrent = today.slice(0, 7) === month;
  const daysLeft = isCurrent ? days - Number(today.slice(8, 10)) + 1 : 0;

  const hasBudget = budget > 0;
  const ref = hasBudget ? budget : sums.income;
  const ratio = ref > 0 ? sums.expense / ref : null;
  const free = (toCents(ref) - toCents(sums.expense)) / 100;
  const perDay = daysLeft > 0 && free > 0 ? free / daysLeft : 0;

  const spent = byCategory(txs, 'despesa');
  const overCats = limitRows(limits, spent)
    .filter((r) => r.status === 'over')
    .sort((a, b) => (b.val - b.lim) - (a.val - a.lim));

  const mood = moodFor({ count: txs.length, expense: sums.expense, ratio, hasOverLimit: overCats.length > 0 });
  return { txs, ...sums, spent, hasBudget, ref, ratio, free, daysLeft, perDay, overCats, mood };
}

/**
 * Calendário de gastos: valor por dia, nível de cor (0–4), dias futuros e destaques.
 */
export function heatmap({ transactions, month, today }) {
  const { year, month: m, days } = monthParts(month);
  const daily = new Array(days + 1).fill(0);
  for (const t of transactions) {
    if (t.type === 'despesa' && t.date.startsWith(month)) daily[Number(t.date.slice(8, 10))] += toCents(t.amount);
  }
  const max = Math.max(...daily);
  const cells = [];
  let elapsed = 0; // dias do mês que já passaram (até hoje): 0 num mês futuro, todos num mês passado
  for (let d = 1; d <= days; d++) {
    const v = daily[d];
    const date = `${month}-${String(d).padStart(2, '0')}`;
    if (date <= today) elapsed++;
    // raiz quadrada: um único gasto grande não apaga os pequenos
    const level = v > 0 && max > 0 ? Math.min(4, 1 + Math.floor(Math.sqrt(v / max) * 3.999)) : 0;
    cells.push({ day: d, value: v / 100, level, future: date > today, isToday: date === today });
  }
  let topDay = 0;
  for (let d = 1; d <= days; d++) if (daily[d] > (daily[topDay] || 0)) topDay = d;
  let zeroDays = 0;
  for (let d = 1; d <= elapsed; d++) if (!daily[d]) zeroDays++;
  return {
    cells,
    firstWeekday: new Date(year, m - 1, 1).getDay(),
    topDay,
    topValue: topDay ? daily[topDay] / 100 : 0,
    total: daily.reduce((a, b) => a + b, 0) / 100,
    zeroDays,
    elapsed,
  };
}

/**
 * Períodos do comparativo: últimos 6 meses até `month` ('meses'), as semanas de `month`
 * (1–7, 8–14, ...: 'semanas') ou os dias da semana de `month`, de domingo a sábado ('dias').
 * Cada período tem as datas inicial e final (inclusive).
 */
export function barPeriods(mode, month, count = 6) {
  const { year, month: m, days } = monthParts(month);
  const pad = (n) => String(n).padStart(2, '0');
  const periods = [];
  if (mode === 'meses') {
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(year, m - 1 - i, 1);
      const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
      periods.push({ kind: 'month', key, from: `${key}-01`, to: `${key}-31` });
    }
  } else if (mode === 'dias') {
    // Domingo a sábado do mês selecionado; `days` = quantas vezes aquele dia aparece no mês
    const first = new Date(year, m - 1, 1).getDay();
    for (let dow = 0; dow < 7; dow++) {
      const firstDay = ((dow - first + 7) % 7) + 1;
      periods.push({ kind: 'weekday', dow, days: Math.floor((days - firstDay) / 7) + 1, from: `${month}-01`, to: `${month}-${pad(days)}` });
    }
  } else {
    for (let start = 1, w = 1; start <= days; start += 7, w++) {
      const end = Math.min(start + 6, days);
      periods.push({ kind: 'week', week: w, start, end, from: `${month}-${pad(start)}`, to: `${month}-${pad(end)}` });
    }
  }
  return periods;
}

/** Dia da semana de uma data AAAA-MM-DD (0 = domingo), sem depender do fuso. */
export function weekdayOf(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Soma por tipo em cada período: { receita: [...], despesa: [...], investimento: [...] } */
export function sumByPeriod(transactions, periods) {
  const out = { receita: periods.map(() => 0), despesa: periods.map(() => 0), investimento: periods.map(() => 0) };
  const byWeekday = periods[0]?.kind === 'weekday';
  for (const t of transactions) {
    const i = byWeekday
      ? (t.date >= periods[0].from && t.date <= periods[0].to ? weekdayOf(t.date) : -1)
      : periods.findIndex((p) => t.date >= p.from && t.date <= p.to);
    if (i >= 0 && out[t.type]) out[t.type][i] += toCents(t.amount);
  }
  for (const k of Object.keys(out)) out[k] = out[k].map((c) => c / 100);
  return out;
}
