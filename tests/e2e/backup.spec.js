// Backup: exportar e importar, com confirmação e validação do arquivo.
import { readFile } from 'node:fs/promises';
import { expect, test, tx } from './helpers.js';

const file = (name, content) => ({ name, mimeType: 'application/json', buffer: Buffer.from(content) });

test.describe('backup', () => {
  test('exporta um arquivo com todos os dados', async ({ app, page }) => {
    await app.open({ transactions: [tx('despesa', 10, 'Uber')], budget: 2000, limits: { Uber: 50 } });
    const dialog = await app.openSettings();
    const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Exportar' }).click()]);
    expect(download.suggestedFilename()).toBe('backup-financas-2026-12-08.json');
    const data = JSON.parse(await readFile(await download.path(), 'utf8'));
    expect(data).toMatchObject({ app: 'minhas-financas', version: 1, budget: 2000, limits: { Uber: 50 } });
    expect(data.transactions).toHaveLength(1);
    expect(data.categories.despesa).toContain('Uber');
  });

  test('importa depois de confirmar, substituindo os dados', async ({ app, page }) => {
    await app.open({ transactions: [tx('despesa', 10, 'Uber')] });
    const backup = { transactions: [tx('receita', 900, 'Salário'), tx('despesa', 100, 'Luz'), { lixo: true }], budget: 800, limits: { Luz: 90 } };
    const dialog = await app.openSettings();
    await dialog.locator('#importFile').setInputFiles(file('b.json', JSON.stringify(backup)));
    const confirm = page.getByRole('alertdialog', { name: 'Restaurar backup?' });
    await expect(confirm).toContainText('2 lançamentos');
    await confirm.getByRole('button', { name: 'Restaurar' }).click();
    await expect(app.toast()).toHaveText('Backup restaurado (1 item inválido ignorado)');
    expect(await app.stored('fin_transactions')).toHaveLength(2);
    expect(await app.stored('fin_budget')).toBe(800);
    await expect(dialog.getByLabel('Orçamento mensal')).toHaveValue('800');
    await page.keyboard.press('Escape');
    await expect(page.locator('.tx')).toHaveCount(2);
  });

  test('cancelar a importação não muda nada', async ({ app, page }) => {
    await app.open({ transactions: [tx('despesa', 10, 'Uber')] });
    const dialog = await app.openSettings();
    await dialog.locator('#importFile').setInputFiles(file('b.json', JSON.stringify({ transactions: [] })));
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('alertdialog')).toBeHidden();
    expect(await app.stored('fin_transactions')).toHaveLength(1);
  });

  for (const [name, content, message] of [
    ['texto qualquer', 'não sou json', 'O arquivo não é um backup válido'],
    ['json de outra coisa', '{"nome":"x"}', 'O arquivo não é um backup do app'],
  ]) {
    test(`recusa arquivo inválido: ${name}`, async ({ app }) => {
      await app.open({ transactions: [tx('despesa', 10, 'Uber')] });
      const dialog = await app.openSettings();
      await dialog.locator('#importFile').setInputFiles(file('x.json', content));
      await expect(app.toast()).toHaveText(message);
      expect(await app.stored('fin_transactions')).toHaveLength(1);
    });
  }
});
