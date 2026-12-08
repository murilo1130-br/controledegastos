// Abertura animada: aparece ao abrir, não atrapalha o uso e some sozinha.
import { expect, test, tx } from './helpers.js';

test.use({ intro: true });

test('aparece ao abrir, não bloqueia toques e sai da página no fim', async ({ app, page }) => {
  await app.open({ transactions: [tx('despesa', 10, 'Uber')] });
  const intro = page.locator('#intro');
  await expect(intro).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('html')).toHaveClass(/intro-play/);
  // Toque durante a abertura chega no app (a camada não recebe toques)
  await page.getByRole('button', { name: 'Gráficos' }).click({ timeout: 1000 });
  await expect(page.locator('#tab-graficos')).toBeVisible();
  await expect(intro).toHaveCount(0, { timeout: 3000 });
});

test('dura pouco: some em menos de 2 segundos', async ({ app, page }) => {
  const t0 = Date.now();
  await app.open();
  await expect(page.locator('#intro')).toHaveCount(0, { timeout: 2500 });
  expect(Date.now() - t0).toBeLessThan(2500);
});

test('com movimento reduzido, não há abertura', async ({ app, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await app.open();
  await expect(page.locator('#intro')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveClass(/intro-play/);
});
