// Navegação: meses, abas, janelas, teclado e foco.
import { expect, test, tx } from './helpers.js';

test.describe('navegação', () => {
  test('anda entre meses, inclusive virando o ano', async ({ app, page }) => {
    await app.open({ transactions: [tx('despesa', 10, 'Uber', '2027-01-03')] });
    const label = page.locator('#currentMonthLabel');
    await page.getByRole('button', { name: 'Próximo mês' }).click();
    await expect(label).toHaveText(/janeiro · 2027/i);
    await expect(page.locator('.tx')).toHaveCount(1);
    await page.getByRole('button', { name: 'Mês anterior' }).click();
    await page.getByRole('button', { name: 'Mês anterior' }).click();
    await expect(label).toHaveText(/novembro · 2026/i);
    await expect(page.locator('.tx')).toHaveCount(0);
  });

  test('troca de abas marca a aba atual', async ({ app, page }) => {
    await app.open();
    const resumo = page.getByRole('button', { name: 'Resumo' });
    const graficos = page.getByRole('button', { name: 'Gráficos' });
    await expect(resumo).toHaveAttribute('aria-current', 'page');
    await graficos.click();
    await expect(graficos).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('#tab-resumo')).toBeHidden();
    await expect(page.locator('#tab-graficos')).toBeVisible();
    await resumo.click();
    await expect(page.locator('#tab-resumo')).toBeVisible();
  });

  test('janela fecha com Esc, com o X e tocando fora; o foco volta ao botão', async ({ app, page }) => {
    await app.open();
    const fab = page.getByRole('button', { name: 'Novo lançamento' });
    const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });

    await fab.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(fab).toBeFocused();

    await fab.click();
    await dialog.getByRole('button', { name: 'Fechar' }).click();
    await expect(dialog).toBeHidden();

    await fab.click();
    await page.locator('#addModal').click({ position: { x: 10, y: 10 } });
    await expect(dialog).toBeHidden();
    await expect(page.locator('body')).not.toHaveClass(/no-scroll/);
  });

  test('Tab fica preso dentro da janela aberta', async ({ app, page }) => {
    await app.open();
    await page.getByRole('button', { name: 'Novo lançamento' }).click();
    const dialog = page.locator('#addModal');
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    }
  });

  test('dá para lançar só com o teclado', async ({ app, page }) => {
    await app.open();
    await page.getByRole('button', { name: 'Novo lançamento' }).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.type('25');
    await page.getByLabel('Valor (R$)').press('Enter');
    await expect(app.toast()).toHaveText('Lançamento salvo');
    await expect(page.locator('.tx')).toHaveCount(1);
  });
});
