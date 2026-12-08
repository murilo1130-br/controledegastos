// Aba Gráficos: comparativo por meses e semanas, rosca por tipo e ranking.
import { brl, expect, MONTH, test, tx } from './helpers.js';

const data = {
  transactions: [
    tx('receita', 5000, 'Salário', `${MONTH}-05`),
    tx('despesa', 1000, 'Supermercado', `${MONTH}-03`),
    tx('despesa', 250, 'Uber', `${MONTH}-10`),
    tx('investimento', 300, 'Caixinha', `${MONTH}-05`),
    tx('despesa', 777, 'Luz', '2026-11-12'),
    tx('despesa', 1, 'Antigo', '2026-06-01'), // 7 meses atrás: fora do comparativo
  ],
};

test.describe('gráficos', () => {
  test.beforeEach(async ({ app, page }) => {
    await app.open(data);
    await page.getByRole('button', { name: 'Gráficos' }).click();
  });

  test('comparativo mostra os 6 meses com nome e ano', async ({ page }) => {
    const chart = page.locator('#monthlyBarChart');
    await expect(chart).toHaveAttribute('aria-label', /Julho de 2026.*Dezembro de 2026/);
    const label = await chart.getAttribute('aria-label');
    expect(label).not.toContain('Junho');
    expect(label).toContain(`Novembro de 2026: receitas ${brl(0)}, despesas ${brl(777)}`);
    expect(label).toContain(`Dezembro de 2026: receitas ${brl(5000)}, despesas ${brl(1250)}, investimentos ${brl(300)}`);
    await expect(page.locator('#barSubtitle')).toHaveText(/Últimos 6 meses, até dezembro/);
    const box = await chart.boundingBox();
    expect(box.height).toBeGreaterThan(200);
  });

  test('modo semanas divide o mês selecionado', async ({ page }) => {
    const semanas = page.getByRole('button', { name: 'Semanas' });
    await semanas.click();
    await expect(semanas).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#barSubtitle')).toHaveText('Dezembro de 2026, semana a semana');
    const label = page.locator('#monthlyBarChart');
    await expect(label).toHaveAttribute('aria-label', /Semana 1 · 1 a 7 de dez: receitas R\$\s5\.000,00, despesas R\$\s1\.000,00/);
    await expect(label).toHaveAttribute('aria-label', /Semana 2 · 8 a 14 de dez: receitas R\$\s0,00, despesas R\$\s250,00/);
    await expect(label).toHaveAttribute('aria-label', /Semana 5 · 29 a 31 de dez/);
  });

  test('modo dias da semana soma o mês de domingo a sábado', async ({ page }) => {
    const dias = page.getByRole('button', { name: 'Dias da semana' });
    await dias.click();
    await expect(dias).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Meses' })).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#barSubtitle')).toHaveText('Dezembro de 2026, somado por dia da semana');
    const chart = page.locator('#monthlyBarChart');
    // 03/12 é quinta, 05/12 é sábado e 10/12 é quinta
    await expect(chart).toHaveAttribute('aria-label', /Quinta \(5 vezes no mês\): receitas R\$\s0,00, despesas R\$\s1\.250,00/);
    await expect(chart).toHaveAttribute('aria-label', /Sábado \(4 vezes no mês\): receitas R\$\s5\.000,00, despesas R\$\s0,00, investimentos R\$\s300,00/);
    await expect(chart).toHaveAttribute('aria-label', /^Comparativo\. Domingo.*Sábado/);
    // novembro (777 de luz) fica de fora
    expect(await chart.getAttribute('aria-label')).not.toContain('777');
    // troca de mês mantém o modo
    await page.getByRole('button', { name: 'Mês anterior' }).click();
    await expect(page.locator('#barSubtitle')).toHaveText('Novembro de 2026, somado por dia da semana');
    await expect(chart).toHaveAttribute('aria-label', /Quinta \(4 vezes no mês\): receitas R\$\s0,00, despesas R\$\s777,00/);
  });

  test('rosca troca entre despesas, receitas e investimentos', async ({ page }) => {
    await expect(page.locator('#donutTotalValue')).toHaveText(brl(1250));
    await expect(page.locator('.rank-row')).toHaveCount(2);
    await expect(page.locator('.rank-row').first()).toContainText('80,0%');
    await page.getByRole('button', { name: 'Receitas' }).click();
    await expect(page.locator('#donutTotalValue')).toHaveText(brl(5000));
    await page.getByRole('button', { name: 'Invest.' }).click();
    await expect(page.locator('#donutTotalValue')).toHaveText(brl(300));
    await expect(page.locator('#categoryDonutChart')).toHaveAttribute('aria-label', /Caixinha/);
  });

  test('mês sem dados mostra estados vazios', async ({ page }) => {
    await page.getByRole('button', { name: 'Próximo mês' }).click();
    await expect(page.locator('#donutTotalValue')).toHaveText(brl(0));
    await expect(page.locator('#categoryRankingList')).toHaveText('Nenhum dado neste mês');
    await expect(page.locator('#categoryDonutChart')).toHaveAttribute('aria-label', 'Por categoria: sem dados neste mês');
    await expect(page.locator('#limitsList')).toContainText('Nenhum limite definido ainda.');
  });

  test('mais de 7 categorias agrupam o resto em "Outros"', async ({ app, page }) => {
    const many = Array.from({ length: 10 }, (_, i) => tx('despesa', 100 - i, `Cat ${i + 1}`, `${MONTH}-02`));
    await page.evaluate((list) => localStorage.setItem('fin_transactions', JSON.stringify(list)), many);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
    await page.getByRole('button', { name: 'Gráficos' }).click();
    await expect(page.locator('#categoryDonutChart')).toHaveAttribute('aria-label', /Outros/);
    await expect(page.locator('.rank-row')).toHaveCount(10);
    void app;
  });
});
