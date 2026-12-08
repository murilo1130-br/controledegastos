import { expect, test as base } from '@playwright/test';

/** "Hoje" para todos os testes: terça, 8 de dezembro de 2026, 10h em São Paulo. */
export const TODAY = '2026-12-08';
export const MONTH = '2026-12';
const NOW = new Date('2026-12-08T10:00:00-03:00');

let seq = 0;
export const tx = (type, amount, category, date = `${MONTH}-06`, desc = '') => ({ id: `t${++seq}`, type, amount, category, date, desc });

/** Moeda como o Intl formata (com espaço não separável) para comparar textos. */
export const brl = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * Página com relógio fixo, erros do console coletados e dados opcionais já gravados.
 * Uso: test('...', async ({ app }) => { await app.open({ transactions: [...], budget: 3000 }) })
 */
export const test = base.extend({
  /** Abertura animada: desligada por padrão (os testes começam com a tela pronta); intro.spec.js a liga. */
  intro: [false, { option: true }],
  app: async ({ page, intro }, use) => {
    if (!intro) {
      await page.addInitScript(() => {
        new MutationObserver((_, obs) => {
          const el = document.getElementById('intro');
          if (el) { el.remove(); obs.disconnect(); }
        }).observe(document, { childList: true, subtree: true });
      });
    }
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.clock.install({ time: NOW });
    const app = {
      page,
      errors,
      async seed({ transactions, categories, budget, limits } = {}) {
        await page.addInitScript((d) => {
          if (sessionStorage.getItem('__seeded')) return; // só na primeira carga: recarregar mantém o que o app gravou
          sessionStorage.setItem('__seeded', '1');
          if (d.transactions) localStorage.setItem('fin_transactions', JSON.stringify(d.transactions));
          if (d.categories) localStorage.setItem('fin_categories', JSON.stringify(d.categories));
          if (d.budget != null) localStorage.setItem('fin_budget', String(d.budget));
          if (d.limits) localStorage.setItem('fin_limits', JSON.stringify(d.limits));
        }, { transactions, categories, budget, limits });
      },
      async open(data, path = '/') {
        if (data) await app.seed(data);
        await page.goto(path);
        await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
      },
      stored: (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key),
      mood: () => page.locator('#mascotCard').getAttribute('data-mood'),
      bubble: () => page.locator('#bubbleText'),
      toast: () => page.locator('#toastText'),
      async addTx({ type = 'despesa', amount, category, date, desc }) {
        await page.getByRole('button', { name: 'Novo lançamento' }).click();
        const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });
        await dialog.getByRole('button', { name: { despesa: 'Despesa', receita: 'Receita', investimento: 'Investimento' }[type], exact: true }).click();
        await dialog.getByLabel('Valor (R$)').fill(String(amount));
        if (category) await dialog.getByLabel('Categoria', { exact: true }).selectOption(category);
        if (date) await dialog.getByLabel('Data').fill(date);
        if (desc) await dialog.getByLabel('Observação').fill(desc);
        await dialog.getByRole('button', { name: 'Salvar lançamento' }).click();
      },
      async openSettings() {
        await page.getByRole('button', { name: 'Configurações' }).click();
        return page.getByRole('dialog', { name: 'Configurações' });
      },
    };
    await use(app);
    expect(errors, 'erros no console do navegador').toEqual([]);
  },
});

export { expect };
