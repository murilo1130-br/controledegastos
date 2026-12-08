import { describe, expect, it } from 'vitest';
import {
  analyzeMonth, barPeriods, byCategory, heatmap, inMonth, limitRows, moodFor, sumAmounts, sumByPeriod, totals, weekdayOf,
} from '../../src/lib/finance.js';

let n = 0;
const tx = (type, amount, category, date) => ({ id: String(++n), type, amount, category, date, desc: '' });

const base = [
  tx('receita', 5000, 'Salário', '2026-12-05'),
  tx('despesa', 1000, 'Supermercado', '2026-12-06'),
  tx('despesa', 500, 'Supermercado', '2026-12-10'),
  tx('despesa', 300, 'Uber', '2026-12-06'),
  tx('investimento', 700, 'Caixinha', '2026-12-05'),
  tx('despesa', 999, 'Supermercado', '2026-11-30'),
];

describe('totais', () => {
  it('filtra o mês e soma por tipo', () => {
    const t = totals(inMonth(base, '2026-12'));
    expect(t).toEqual({ income: 5000, expense: 1800, invest: 700, balance: 2500 });
  });
  it('soma em centavos (0,1 + 0,2 = 0,30)', () => {
    expect(sumAmounts([{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.3);
  });
  it('agrupa por categoria do maior para o menor', () => {
    expect(byCategory(inMonth(base, '2026-12'))).toEqual([['Supermercado', 1500], ['Uber', 300]]);
    expect(byCategory([], 'despesa')).toEqual([]);
  });
});

describe('limites por categoria', () => {
  const spent = [['Supermercado', 1500], ['Uber', 300], ['Luz', 80]];
  it('classifica ok, alerta (80%+) e estourado', () => {
    const rows = limitRows({ Supermercado: 1000, Uber: 350, Luz: 200, Zero: 0 }, spent);
    expect(rows.map((r) => [r.cat, r.status])).toEqual([['Supermercado', 'over'], ['Uber', 'warn'], ['Luz', 'ok']]);
  });
  it('exatamente no limite não é estouro', () => {
    expect(limitRows({ Uber: 300 }, spent)[0].status).toBe('warn');
    expect(limitRows({ Uber: 299.99 }, spent)[0].status).toBe('over');
  });
});

describe('humor do mascote', () => {
  const m = (ratio, extra = {}) => moodFor({ count: 1, expense: 1, ratio, hasOverLimit: false, ...extra });
  it('limites exatos de cada faixa', () => {
    expect(m(0)).toBe('otimo');
    expect(m(0.5999)).toBe('otimo');
    expect(m(0.6)).toBe('ok');
    expect(m(0.8499)).toBe('ok');
    expect(m(0.85)).toBe('atencao');
    expect(m(1)).toBe('atencao');
    expect(m(1.0001)).toBe('estourou');
    expect(m(1.2)).toBe('estourou');
    expect(m(1.2001)).toBe('critico');
  });
  it('sem lançamentos é neutro; sem referência depende de haver gasto', () => {
    expect(moodFor({ count: 0, expense: 0, ratio: null })).toBe('neutro');
    expect(moodFor({ count: 2, expense: 10, ratio: null })).toBe('atencao');
    expect(moodFor({ count: 2, expense: 0, ratio: null })).toBe('otimo');
  });
  it('categoria acima do limite rebaixa ótimo/ok para atenção, sem aliviar os piores', () => {
    expect(m(0.1, { hasOverLimit: true })).toBe('atencao');
    expect(m(0.7, { hasOverLimit: true })).toBe('atencao');
    expect(m(1.5, { hasOverLimit: true })).toBe('critico');
  });
});

describe('análise do mês', () => {
  const input = { transactions: base, budget: 0, limits: {}, month: '2026-12', today: '2026-12-08' };
  it('sem orçamento compara com a renda', () => {
    const a = analyzeMonth(input);
    expect(a.hasBudget).toBe(false);
    expect(a.ref).toBe(5000);
    expect(a.ratio).toBeCloseTo(0.36);
    expect(a.free).toBe(3200);
    expect(a.daysLeft).toBe(24);
    expect(a.perDay).toBeCloseTo(3200 / 24);
    expect(a.mood).toBe('otimo');
  });
  it('com orçamento estourado', () => {
    const a = analyzeMonth({ ...input, budget: 1600 });
    expect(a.ratio).toBeCloseTo(1.125);
    expect(a.free).toBe(-200);
    expect(a.perDay).toBe(0);
    expect(a.mood).toBe('estourou');
  });
  it('mês passado não tem dias restantes', () => {
    const a = analyzeMonth({ ...input, month: '2026-11' });
    expect(a.daysLeft).toBe(0);
    expect(a.ratio).toBeNull(); // sem receita em novembro
    expect(a.mood).toBe('atencao');
  });
  it('lista categorias acima do limite, a maior diferença primeiro', () => {
    const a = analyzeMonth({ ...input, limits: { Supermercado: 1000, Uber: 100 } });
    expect(a.overCats.map((r) => r.cat)).toEqual(['Supermercado', 'Uber']);
    expect(a.mood).toBe('atencao');
  });
});

describe('calendário de gastos', () => {
  it('soma por dia, marca futuro e hoje, e acha destaques', () => {
    const h = heatmap({ transactions: base, month: '2026-12', today: '2026-12-08' });
    expect(h.cells).toHaveLength(31);
    expect(h.firstWeekday).toBe(2); // 1/12/2026 é terça
    expect(h.cells[5]).toMatchObject({ day: 6, value: 1300, level: 4 });
    expect(h.cells[9]).toMatchObject({ day: 10, value: 500, future: true });
    expect(h.cells[7].isToday).toBe(true);
    expect(h.topDay).toBe(6);
    expect(h.topValue).toBe(1300);
    expect(h.elapsed).toBe(8);
    expect(h.zeroDays).toBe(7);
  });
  it('níveis crescem com o valor (escala raiz)', () => {
    const t = [tx('despesa', 100, 'A', '2026-01-01'), tx('despesa', 10, 'A', '2026-01-02'), tx('despesa', 1, 'A', '2026-01-03')];
    const h = heatmap({ transactions: t, month: '2026-01', today: '2026-12-08' });
    expect(h.cells.slice(0, 4).map((c) => c.level)).toEqual([4, 2, 1, 0]);
    expect(h.elapsed).toBe(31);
  });
  it('mês futuro: todos os dias são futuros e nenhum conta como "sem gastar"', () => {
    const t = [tx('despesa', 50, 'Aluguel', '2027-01-05')]; // gasto já agendado
    const h = heatmap({ transactions: t, month: '2027-01', today: '2026-12-08' });
    expect(h.cells.every((c) => c.future && !c.isToday)).toBe(true);
    expect(h.elapsed).toBe(0);
    expect(h.zeroDays).toBe(0);
    expect(h.total).toBe(50);
    expect(h.cells[4].level).toBe(4);
  });
  it('mês passado: nenhum dia futuro, total do mês', () => {
    const t = [tx('despesa', 0.1, 'A', '2026-11-03'), tx('despesa', 0.2, 'A', '2026-11-30'), tx('receita', 9, 'B', '2026-11-03')];
    const h = heatmap({ transactions: t, month: '2026-11', today: '2026-12-08' });
    expect(h.cells.some((c) => c.future || c.isToday)).toBe(false);
    expect(h.elapsed).toBe(30);
    expect(h.zeroDays).toBe(28);
    expect(h.total).toBe(0.3);
  });
  it('mês vazio', () => {
    const h = heatmap({ transactions: [], month: '2026-02', today: '2026-12-08' });
    expect(h.cells).toHaveLength(28);
    expect(h.topDay).toBe(0);
    expect(h.zeroDays).toBe(28);
  });
});

describe('comparativo', () => {
  it('6 meses terminando no mês escolhido, atravessando o ano', () => {
    const p = barPeriods('meses', '2026-02');
    expect(p.map((x) => x.key)).toEqual(['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
  });
  it('semanas cobrem o mês inteiro', () => {
    expect(barPeriods('semanas', '2026-02').map((x) => [x.start, x.end])).toEqual([[1, 7], [8, 14], [15, 21], [22, 28]]);
    const dec = barPeriods('semanas', '2026-12');
    expect(dec).toHaveLength(5);
    expect(dec[4]).toMatchObject({ start: 29, end: 31, from: '2026-12-29', to: '2026-12-31' });
  });
  it('soma cada tipo no período certo', () => {
    const s = sumByPeriod(base, barPeriods('meses', '2026-12'));
    expect(s.despesa.slice(-2)).toEqual([999, 1800]);
    expect(s.receita.slice(-1)).toEqual([5000]);
    const w = sumByPeriod(base, barPeriods('semanas', '2026-12'));
    expect(w.despesa).toEqual([1300, 500, 0, 0, 0]);
  });
});

describe('comparativo por dia da semana', () => {
  it('dezembro/2026 começa numa terça: ter, qua e qui aparecem 5 vezes', () => {
    const p = barPeriods('dias', '2026-12');
    expect(p.map((x) => x.dow)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(p.map((x) => x.days)).toEqual([4, 4, 5, 5, 5, 4, 4]);
    expect(p.reduce((s, x) => s + x.days, 0)).toBe(31);
  });

  it('fevereiro de 28 dias: todo dia da semana aparece 4 vezes', () => {
    expect(barPeriods('dias', '2026-02').map((x) => x.days)).toEqual([4, 4, 4, 4, 4, 4, 4]);
  });

  it('soma só o mês selecionado, por dia da semana', () => {
    const txs = [
      { type: 'despesa', amount: 10.1, date: '2026-12-01' }, // terça
      { type: 'despesa', amount: 0.2, date: '2026-12-08' }, // terça
      { type: 'receita', amount: 100, date: '2026-12-06' }, // domingo
      { type: 'despesa', amount: 999, date: '2026-11-03' }, // outro mês
      { type: 'investimento', amount: 5, date: '2026-12-31' }, // quinta
    ];
    const s = sumByPeriod(txs, barPeriods('dias', '2026-12'));
    expect(s.despesa).toEqual([0, 0, 10.3, 0, 0, 0, 0]);
    expect(s.receita[0]).toBe(100);
    expect(s.investimento[4]).toBe(5);
  });

  it('dia da semana não depende do fuso', () => {
    expect(weekdayOf('2026-12-08')).toBe(2);
    expect(weekdayOf('2027-01-03')).toBe(0);
  });
});
