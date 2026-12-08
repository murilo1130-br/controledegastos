// Layout em vários tamanhos de tela: nada vaza para os lados e nada importante fica escondido.
import { expect, test, tx } from './helpers.js';

const SIZES = [
  ['celular pequeno', 320, 640],
  ['celular', 390, 844],
  ['celular grande', 430, 932],
  ['tablet em pé', 820, 1180],
  ['notebook', 1280, 800],
  ['monitor', 1920, 1080],
];

const data = {
  transactions: [
    tx('receita', 12345.67, 'Salário'),
    tx('despesa', 9876.54, 'Socio e Ingresso Corinthians', '2026-12-03', 'Uma observação bem comprida para ver se quebra o layout'),
    tx('despesa', 1234.56, 'Fatura do cartão de crédito'),
    tx('investimento', 999999.99, 'Previdência privada'),
  ],
  limits: { 'Socio e Ingresso Corinthians': 5000 },
  budget: 8000,
};

const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const [name, width, height] of SIZES) {
  test(`${name} (${width}px): sem rolagem lateral em nenhuma tela`, async ({ app, page }, info) => {
    await page.setViewportSize({ width, height });
    await app.open(data);
    expect(await overflowX(page)).toBe(0);
    await info.attach(`resumo-${width}`, { body: await page.screenshot(), contentType: 'image/png' });

    await page.getByRole('button', { name: 'Gráficos' }).click();
    await expect(page.locator('#donutTotalValue')).not.toHaveText(/R\$\s0,00/);
    expect(await overflowX(page)).toBe(0);
    await info.attach(`graficos-${width}`, { body: await page.screenshot(), contentType: 'image/png' });

    await app.openSettings();
    expect(await overflowX(page)).toBe(0);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Novo lançamento' }).click();
    const panel = page.locator('#addModal .sheet-panel');
    await expect(panel).toBeVisible();
    const box = await panel.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    await expect(page.getByRole('button', { name: 'Salvar lançamento' })).toBeInViewport();
  });
}

test('menu: barra inferior no celular, lateral a partir de 768px', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await app.open();
  let nav = await page.locator('.bottom-nav').boundingBox();
  expect(nav.y + nav.height).toBeCloseTo(844, 0);
  expect(nav.width).toBe(390);
  await page.setViewportSize({ width: 1024, height: 768 });
  nav = await page.locator('.bottom-nav').boundingBox();
  expect(nav.x).toBe(0);
  expect(nav.width).toBeLessThan(120);
});

test('o botão + não cobre o último lançamento depois de rolar até o fim', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await app.open({ transactions: Array.from({ length: 12 }, (_, i) => tx('despesa', 10 + i, `Item ${i}`, `2026-12-0${(i % 8) + 1}`)) });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const last = await page.locator('.tx').last().boundingBox();
  const fab = await page.locator('.fab').boundingBox();
  expect(last.y + last.height).toBeLessThanOrEqual(fab.y);
});
