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

/** Textos visíveis que se sobrepõem a outros textos (ignora pai/filho e o que está fora do fluxo, como a barra fixa). */
function findTextOverlaps() {
  const els = [...document.querySelectorAll('main *')].filter((el) => {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return false;
    if (el.closest('.sr-only, [hidden], canvas')) return false;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && Number(cs.opacity) > 0;
  });
  const boxes = els.map((el) => ({ el, r: el.getBoundingClientRect() }));
  const out = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 1 && h > 1) out.push(`"${a.el.textContent.trim().slice(0, 30)}" x "${b.el.textContent.trim().slice(0, 30)}"`);
    }
  }
  return out;
}

const busy = {
  transactions: [
    tx('receita', 12345.67, 'Salário'), tx('despesa', 1890.4, 'Supermercado', '2026-12-03', 'Compra do mês com descrição longa'),
    tx('despesa', 320.9, 'Socio e Ingresso Corinthians', '2026-12-06'), tx('investimento', 800, 'Caixinha', '2026-12-05'),
    tx('despesa', 777, 'Luz', '2026-11-12'),
  ],
  limits: { Supermercado: 1500, 'Socio e Ingresso Corinthians': 300 },
  budget: 2000,
};

for (const width of [320, 360, 412]) {
  test(`${width}px: nenhum texto sobreposto no Resumo e nos 3 modos do Comparativo`, async ({ app, page }) => {
    await page.setViewportSize({ width, height: 800 });
    await app.open(busy);
    await page.waitForTimeout(1200); // fim das animações de entrada
    expect(await page.evaluate(findTextOverlaps)).toEqual([]);
    await page.getByRole('button', { name: 'Gráficos' }).click();
    for (const mode of ['Meses', 'Semanas', 'Dias da semana']) {
      await page.getByRole('button', { name: mode, exact: true }).click();
      await page.waitForTimeout(300);
      expect(await page.evaluate(findTextOverlaps), mode).toEqual([]);
    }
  });
}

test('o botão + fica na barra inferior, sem cobrir o conteúdo', async ({ app, page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await app.open(busy);
  const fab = page.getByRole('button', { name: 'Novo lançamento' });
  expect(await fab.evaluate((el) => Boolean(el.closest('.bottom-nav')))).toBe(true);
  const nav = await page.locator('.bottom-nav').boundingBox();
  const box = await fab.boundingBox();
  expect(box.y).toBeGreaterThan(nav.y - 30); // só "sobe" um pouco sobre a borda da barra
});
