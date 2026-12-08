// Fluxo principal: lançar, listar, filtrar, excluir/desfazer e persistir.
import { brl, expect, MONTH, test, tx } from './helpers.js';

test.describe('lançamentos', () => {
  test('primeiro uso: estado vazio, mascote neutro', async ({ app, page }) => {
    await app.open();
    expect(await app.mood()).toBe('neutro');
    await expect(app.bubble()).toContainText('Toque no + e lance seu primeiro gasto');
    await expect(page.getByText('Nenhum lançamento neste período.')).toBeVisible();
    await expect(page.locator('#balanceStatus')).toHaveText('Sem dados');
    await expect(page.locator('#currentMonthLabel')).toHaveText(/dezembro · 2026/i);
  });

  test('lança receita, despesa e investimento e atualiza o saldo', async ({ app, page }) => {
    await app.open();
    await app.addTx({ type: 'receita', amount: '5000', category: 'Salário' });
    await expect(app.toast()).toHaveText('Lançamento salvo');
    await app.addTx({ type: 'despesa', amount: '1234.56', category: 'Supermercado', desc: 'Compra do mês' });
    await app.addTx({ type: 'investimento', amount: '500', category: 'Caixinha' });

    await expect(page.locator('#incomeValue')).toHaveText(brl(5000));
    await expect(page.locator('#expenseValue')).toHaveText(brl(1234.56));
    await expect(page.locator('#investValue')).toHaveText(brl(500));
    await expect(page.locator('#balanceValue')).toHaveText(brl(3265.44));
    await expect(page.locator('#balanceStatus')).toHaveText('Positivo');
    await expect(page.locator('.tx')).toHaveCount(3);
    await expect(page.locator('.tx').filter({ hasText: 'Supermercado' })).toContainText('Compra do mês');

    const saved = await app.stored('fin_transactions');
    expect(saved).toHaveLength(3);
    expect(saved[1]).toMatchObject({ type: 'despesa', amount: 1234.56, category: 'Supermercado', date: '2026-12-08' });
  });

  test('o formulário abre com a data de hoje e o foco no valor', async ({ app, page }) => {
    await app.open();
    await page.getByRole('button', { name: 'Novo lançamento' }).click();
    await expect(page.getByLabel('Data')).toHaveValue('2026-12-08');
    await expect(page.getByLabel('Valor (R$)')).toBeFocused();
  });

  test('valor vazio, zero ou negativo não salva', async ({ app, page }) => {
    await app.open();
    for (const amount of ['', '0', '-10']) {
      await page.getByRole('button', { name: 'Novo lançamento' }).click();
      const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });
      await dialog.getByLabel('Valor (R$)').fill(amount);
      await dialog.getByRole('button', { name: 'Salvar lançamento' }).click();
      await expect(app.toast()).toHaveText('Confira o valor e a data');
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
    expect(await app.stored('fin_transactions')).toBeNull();
  });

  test('lançamento em outro mês leva a tela para aquele mês', async ({ app, page }) => {
    await app.open();
    await app.addTx({ amount: '80', category: 'Luz', date: '2026-10-15' });
    await expect(page.locator('#currentMonthLabel')).toHaveText(/outubro · 2026/i);
    await expect(page.locator('.tx')).toHaveCount(1);
  });

  test('filtra a lista por tipo', async ({ app, page }) => {
    await app.open({ transactions: [tx('receita', 100, 'Salário'), tx('despesa', 10, 'Uber'), tx('despesa', 20, 'Luz'), tx('investimento', 5, 'Caixinha')] });
    const filter = page.getByLabel('Filtrar lançamentos');
    await filter.selectOption('despesa');
    await expect(page.locator('.tx')).toHaveCount(2);
    await filter.selectOption('investimento');
    await expect(page.locator('.tx')).toHaveCount(1);
    await filter.selectOption('todos');
    await expect(page.locator('.tx')).toHaveCount(4);
  });

  test('lista do mais recente para o mais antigo', async ({ app, page }) => {
    await app.open({ transactions: [tx('despesa', 1, 'A', `${MONTH}-02`), tx('despesa', 2, 'B', `${MONTH}-07`), tx('despesa', 3, 'C', `${MONTH}-04`)] });
    await expect(page.locator('.tx-cat')).toHaveText(['B', 'C', 'A']);
  });

  test('excluir mostra "Desfazer", que devolve o lançamento', async ({ app, page }) => {
    await app.open({ transactions: [tx('despesa', 10, 'Uber'), tx('despesa', 20, 'Luz')] });
    await page.getByRole('button', { name: `Excluir Uber de ${brl(10)}` }).click();
    await expect(page.locator('.tx')).toHaveCount(1);
    await expect(app.toast()).toHaveText('Lançamento excluído');
    expect(await app.stored('fin_transactions')).toHaveLength(1);
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(page.locator('.tx')).toHaveCount(2);
    expect(await app.stored('fin_transactions')).toHaveLength(2);
  });

  test('tocar num lançamento abre a edição com os dados e salva no mesmo item', async ({ app, page }) => {
    await app.open({ transactions: [tx('despesa', 10, 'Uber', `${MONTH}-05`, 'ida'), tx('despesa', 20, 'Luz')] });
    const [before] = await app.stored('fin_transactions');
    await page.getByRole('button', { name: /^Editar Uber/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Editar lançamento' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Valor (R$)')).toHaveValue('10');
    await expect(dialog.getByLabel('Categoria', { exact: true })).toHaveValue('Uber');
    await expect(dialog.getByLabel('Data')).toHaveValue(`${MONTH}-05`);
    await expect(dialog.getByLabel('Observação')).toHaveValue('ida');

    await dialog.getByLabel('Valor (R$)').fill('12.5');
    await dialog.getByLabel('Categoria', { exact: true }).selectOption('Luz');
    await dialog.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(app.toast()).toHaveText('Lançamento atualizado');
    await expect(page.locator('.tx')).toHaveCount(2);
    await expect(page.locator('#expenseValue')).toHaveText(brl(32.5));

    const saved = await app.stored('fin_transactions');
    expect(saved).toHaveLength(2);
    expect(saved[0]).toMatchObject({ id: before.id, amount: 12.5, category: 'Luz', desc: 'ida' });

    // depois de editar, "+" volta a abrir um lançamento novo e vazio
    await page.getByRole('button', { name: 'Novo lançamento' }).click();
    await expect(page.getByRole('dialog', { name: 'Novo lançamento' })).toBeVisible();
    await expect(page.getByLabel('Valor (R$)')).toHaveValue('');
  });

  test('editar pode trocar o tipo e o mês; categoria apagada continua disponível', async ({ app, page }) => {
    await app.open({ transactions: [tx('despesa', 10, 'Categoria antiga')] });
    await page.getByRole('button', { name: /^Editar Categoria antiga/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Editar lançamento' });
    await expect(dialog.getByLabel('Categoria', { exact: true })).toHaveValue('Categoria antiga');
    await dialog.getByLabel('Data').fill('2026-11-20');
    await dialog.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.locator('#currentMonthLabel')).toHaveText(/novembro · 2026/i);
    await expect(page.locator('.tx-cat')).toHaveText(['Categoria antiga']);

    await page.getByRole('button', { name: /^Editar Categoria antiga/ }).click();
    await dialog.getByRole('button', { name: 'Receita', exact: true }).click();
    await dialog.getByLabel('Categoria', { exact: true }).selectOption('Salário');
    await dialog.getByRole('button', { name: 'Salvar alterações' }).click();
    expect((await app.stored('fin_transactions'))[0]).toMatchObject({ type: 'receita', category: 'Salário', date: '2026-11-20' });
  });

  test('edição com valor inválido não altera nada', async ({ app, page }) => {
    await app.open({ transactions: [tx('despesa', 10, 'Uber')] });
    await page.getByRole('button', { name: /^Editar Uber/ }).click();
    await page.getByLabel('Valor (R$)').fill('0');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(app.toast()).toHaveText('Confira o valor e a data');
    expect((await app.stored('fin_transactions'))[0].amount).toBe(10);
  });

  test('dados continuam lá depois de recarregar', async ({ app, page }) => {
    await app.open();
    await app.addTx({ amount: '42', category: 'Padaria' });
    await page.reload();
    await expect(page.locator('.tx')).toHaveCount(1);
    await expect(page.locator('.tx')).toContainText('Padaria');
  });

  test('calendário mostra outros meses com seus gastos (setas do calendário ou do topo)', async ({ app, page }) => {
    await app.open({ transactions: [tx('despesa', 80, 'Luz', '2026-11-03'), tx('despesa', 20, 'Uber', '2026-11-03'), tx('despesa', 5, 'Uber', `${MONTH}-02`), tx('despesa', 1500, 'Aluguel', '2027-01-05')] });
    const label = page.locator('#heatMonthLabel');
    const total = page.locator('#heatMonthTotal');
    const facts = page.locator('#heatFacts');
    await expect(label).toHaveText('Dezembro de 2026');
    await expect(total).toHaveText(`${brl(5)} em despesas`);
    await expect(page.locator('.heat-c.today')).toHaveText('8');

    await page.getByRole('button', { name: 'Voltar um mês' }).click();
    await expect(label).toHaveText('Novembro de 2026');
    await expect(page.locator('#currentMonthLabel')).toHaveText(/novembro · 2026/i); // o app inteiro acompanha
    await expect(total).toHaveText(`${brl(100)} em despesas`);
    await expect(page.locator('.heat-c')).toHaveCount(30);
    await expect(page.locator('.heat-c.fut')).toHaveCount(0);
    await expect(page.locator('.heat-c.today')).toHaveCount(0);
    await expect(page.getByRole('button', { name: `Dia 3: ${brl(100)}` })).toHaveClass(/lv4/);
    await expect(facts).toContainText(`03 · ${brl(100)}`);
    await expect(facts).toContainText('29 de 30');

    await page.getByRole('button', { name: 'Avançar um mês' }).click();
    await page.getByRole('button', { name: 'Próximo mês' }).click();
    await expect(label).toHaveText('Janeiro de 2027');
    await expect(page.locator('.heat-c.fut')).toHaveCount(31);
    await expect(total).toHaveText(`${brl(1500)} em despesas`);
    await expect(facts).toContainText('— (mês futuro)');

    await page.getByRole('button', { name: 'Avançar um mês' }).click();
    await expect(total).toHaveText('Nenhuma despesa');
  });

  test('toque num dia do calendário mostra o total daquele dia', async ({ app, page }) => {
    await app.open({ transactions: [tx('despesa', 30, 'Uber', `${MONTH}-06`), tx('despesa', 12.5, 'Padaria', `${MONTH}-06`)] });
    await page.getByRole('button', { name: `Dia 6: ${brl(42.5)}` }).click();
    await expect(app.toast()).toHaveText(`Dia 6: ${brl(42.5)} em 2 gastos`);
    await page.getByRole('button', { name: `Dia 3: ${brl(0)}` }).click();
    await expect(app.toast()).toHaveText('Dia 3: nenhum gasto');
    await expect(page.locator('#heatFacts')).toContainText('06 · ');
  });

  test('onde mais gastou mostra as 3 maiores categorias', async ({ app, page }) => {
    await app.open({ transactions: [tx('despesa', 50, 'Uber'), tx('despesa', 300, 'Supermercado'), tx('despesa', 100, 'Luz'), tx('despesa', 10, 'Padaria')] });
    await expect(page.locator('.top-name')).toHaveText(['Supermercado', 'Luz', 'Uber']);
    await expect(page.locator('.top-pct').first()).toHaveText('65% das despesas');
  });
});
