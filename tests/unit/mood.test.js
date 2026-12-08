import { describe, expect, it } from 'vitest';
import { analyzeMonth } from '../../src/lib/finance.js';
import { MOODS, meterFor, phrasesFor } from '../../src/lib/mood.js';

const tx = (type, amount, category, date = '2026-12-06') => ({ id: `${type}${amount}${category}`, type, amount, category, date, desc: '' });
const analyze = (transactions, extra = {}) =>
  analyzeMonth({ transactions, budget: 0, limits: {}, month: '2026-12', today: '2026-12-08', ...extra });
const text = (html) => html.replace(/<[^>]+>/g, '').replace(/\u00A0/g, ' ');

describe('frases do mascote', () => {
  it('todo humor tem configuração e ao menos uma frase', () => {
    const cases = {
      neutro: analyze([]),
      otimo: analyze([tx('receita', 5000, 'Salário'), tx('despesa', 100, 'Uber')]),
      ok: analyze([tx('receita', 1000, 'Salário'), tx('despesa', 700, 'Uber')]),
      atencao: analyze([tx('receita', 1000, 'Salário'), tx('despesa', 900, 'Uber')]),
      estourou: analyze([tx('receita', 1000, 'Salário'), tx('despesa', 1100, 'Uber')]),
      critico: analyze([tx('receita', 1000, 'Salário'), tx('despesa', 1500, 'Uber')]),
    };
    for (const [mood, a] of Object.entries(cases)) {
      expect(a.mood).toBe(mood);
      expect(MOODS[mood]).toBeDefined();
      expect(phrasesFor(a).length).toBeGreaterThan(0);
    }
  });
  it('estourou cita o valor excedente', () => {
    const a = analyze([tx('despesa', 1100, 'Uber')], { budget: 1000 });
    expect(text(phrasesFor(a)[0])).toBe('Sério?! Você estourou o orçamento em R$ 100,00.');
  });
  it('crítico cita o percentual', () => {
    const a = analyze([tx('despesa', 1590, 'Uber')], { budget: 1000 });
    expect(text(phrasesFor(a)[0])).toBe('ALERTA! Você já gastou 159% do orçamento!');
  });
  it('gasto sem nenhuma receita pede o salário', () => {
    const a = analyze([tx('despesa', 50, 'Uber')]);
    expect(phrasesFor(a)).toContain('Tem gasto, mas nenhuma receita lançada este mês. Cadê o salário?');
  });
  it('escapa nomes de categoria nas frases', () => {
    const a = analyze([tx('despesa', 50, '<img src=x onerror=alert(1)>')], { budget: 1000, limits: { '<img src=x onerror=alert(1)>': 10 } });
    const html = phrasesFor(a).join(' ');
    expect(html).toContain('&lt;img');
    expect(html).not.toContain('<img');
  });
});

describe('medidor', () => {
  it('não aparece sem referência ou sem lançamentos', () => {
    expect(meterFor(analyze([]))).toBeNull();
    expect(meterFor(analyze([tx('despesa', 50, 'Uber')]))).toBeNull();
  });
  it('mostra dias restantes no mês atual e sugere orçamento quando não há', () => {
    const m = meterFor(analyze([tx('receita', 1000, 'Salário'), tx('despesa', 250, 'Uber')]));
    expect(m.label).toBe('Gasto x renda');
    expect(m.pct).toBe('25%');
    expect(m.fill).toBe(25);
    expect(text(m.hint)).toBe('Restam R$ 750,00 · 24 dias até o fim do mês');
    expect(m.suggestBudget).toBe(true);
  });
  it('barra limitada a 100% quando estoura', () => {
    const m = meterFor(analyze([tx('despesa', 3000, 'Uber')], { budget: 1000 }));
    expect(m.fill).toBe(100);
    expect(m.pct).toBe('300%');
    expect(text(m.hint)).toBe('Você excedeu o teto mensal em R$ 2.000,00');
    expect(m.suggestBudget).toBe(false);
  });
  it('mês encerrado mostra o que sobrou', () => {
    const a = analyzeMonth({ transactions: [tx('despesa', 100, 'Uber', '2026-11-03')], budget: 1000, limits: {}, month: '2026-11', today: '2026-12-08' });
    expect(text(meterFor(a).hint)).toBe('Sobraram R$ 900,00 do orçamento');
  });
});
