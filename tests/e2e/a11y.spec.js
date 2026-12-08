// Acessibilidade automática (axe-core, regras WCAG 2.1 A e AA) nas telas principais.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, tx } from './helpers.js';

const data = { transactions: [tx('receita', 5000, 'Salário'), tx('despesa', 4600, 'Supermercado', '2026-12-03', 'Compra')], limits: { Supermercado: 4000 } };
const scan = (page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
const summary = (r) => r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}x — ${v.help}`);

test.describe('acessibilidade', () => {
  test('Resumo', async ({ app, page }) => {
    await app.open(data);
    await page.waitForTimeout(1500); // espera as animações de entrada terminarem
    expect(summary(await scan(page))).toEqual([]);
  });

  test('Gráficos', async ({ app, page }) => {
    await app.open(data);
    await page.getByRole('button', { name: 'Gráficos' }).click();
    await expect(page.locator('#donutTotalValue')).not.toHaveText(/^R\$\s0,00$/);
    await page.waitForTimeout(600);
    expect(summary(await scan(page))).toEqual([]);
  });

  test('Janela de lançamento', async ({ app, page }) => {
    await app.open(data);
    await page.getByRole('button', { name: 'Novo lançamento' }).click();
    await page.waitForTimeout(400);
    expect(summary(await scan(page))).toEqual([]);
  });

  test('Configurações', async ({ app, page }) => {
    await app.open(data);
    await app.openSettings();
    await page.waitForTimeout(400);
    expect(summary(await scan(page))).toEqual([]);
  });

  test('zoom não é bloqueado', async ({ app, page }) => {
    await app.open();
    const viewport = await page.locator('meta[name="viewport"]').getAttribute('content');
    expect(viewport).not.toMatch(/user-scalable=no|maximum-scale=1/);
  });
});
