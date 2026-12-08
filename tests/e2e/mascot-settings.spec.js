// Mascote (humor por situação) e configurações: orçamento, limites e categorias.
import { brl, expect, test, tx } from './helpers.js';

const salario = tx('receita', 5000, 'Salário');

test.describe('mascote', () => {
  const cases = [
    { mood: 'otimo', spent: 1000, chip: 'Economia ótima', bubble: 'Mandou bem!' },
    { mood: 'ok', spent: 3500, chip: 'Sob controle', bubble: 'Tudo sob controle' },
    { mood: 'atencao', spent: 4500, chip: 'Atenção', bubble: 'Já foi 90% da renda' },
    { mood: 'estourou', spent: 5500, chip: 'Limite estourado', bubble: `Você estourou a renda do mês em ${brl(500)}` },
    { mood: 'critico', spent: 7000, chip: 'Alerta crítico', bubble: 'ALERTA! Você já gastou 140% da renda!' },
  ];
  for (const c of cases) {
    test(`${c.chip}: gastou ${c.spent} de 5000`, async ({ app, page }) => {
      await app.open({ transactions: [salario, tx('despesa', c.spent, 'Supermercado')] });
      expect(await app.mood()).toBe(c.mood);
      await expect(page.locator('#moodChip')).toHaveText(c.chip);
      await expect(app.bubble()).toContainText(c.bubble);
    });
  }

  test('tocar no mascote troca a frase', async ({ app, page }) => {
    await app.open({ transactions: [salario, tx('despesa', 1000, 'Supermercado')] });
    const first = await app.bubble().textContent();
    await page.getByRole('button', { name: /Mascote/ }).click();
    await expect(app.bubble()).not.toHaveText(first);
  });

  test('animação de entrada roda e termina sozinha', async ({ app, page }) => {
    await app.open({ transactions: [salario, tx('despesa', 6500, 'Supermercado')] });
    const anim = await page.locator('#mascotAvatar').evaluate((el) => el.style.animation);
    expect(anim).toContain('mEnter');
    expect(anim).toContain('mShake');
    expect(anim).not.toContain('infinite');
    await expect(page.locator('#mascotCard')).toHaveClass(/glow/);
  });

  test('medidor sugere definir orçamento quando não há', async ({ app, page }) => {
    await app.open({ transactions: [salario, tx('despesa', 1000, 'Supermercado')] });
    await expect(page.locator('#meterLabel')).toHaveText('Gasto x renda');
    await page.getByRole('button', { name: 'Definir orçamento' }).click();
    await expect(page.getByRole('dialog', { name: 'Configurações' })).toBeVisible();
  });
});

test.describe('configurações', () => {
  test('orçamento muda a referência do mascote e é salvo', async ({ app, page }) => {
    await app.open({ transactions: [salario, tx('despesa', 1000, 'Supermercado')] });
    expect(await app.mood()).toBe('otimo');
    const dialog = await app.openSettings();
    await dialog.getByLabel('Orçamento mensal').fill('1100');
    await dialog.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(app.toast()).toHaveText(`Orçamento: ${brl(1100)}`);
    expect(await app.stored('fin_budget')).toBe(1100);
    expect(await app.mood()).toBe('atencao');
    await expect(page.locator('#meterLabel')).toHaveText('Gasto x orçamento');
    // remover o orçamento
    await dialog.getByLabel('Orçamento mensal').fill('');
    await dialog.getByLabel('Orçamento mensal').press('Enter');
    await expect(app.toast()).toHaveText('Orçamento removido');
  });

  test('limite por categoria: define, avisa no mascote e na aba Gráficos, remove', async ({ app, page }) => {
    await app.open({ transactions: [salario, tx('despesa', 400, 'Roupas')] });
    const dialog = await app.openSettings();
    await dialog.getByLabel('Categoria do limite').selectOption('Roupas');
    await dialog.getByLabel('Valor do limite (R$)').fill('300');
    await dialog.getByRole('button', { name: 'Definir' }).click();
    await expect(app.toast()).toHaveText('Limite de Roupas definido');
    expect(await app.stored('fin_limits')).toEqual({ Roupas: 300 });
    await expect(dialog.locator('#limitsManager')).toContainText('Roupas');

    await page.keyboard.press('Escape');
    expect(await app.mood()).toBe('atencao');
    await expect(app.bubble()).toContainText(`Roupas passou do limite em ${brl(100)}`);
    await page.getByRole('button', { name: 'Gráficos' }).click();
    await expect(page.locator('#limitsList')).toContainText(`Acima do limite em ${brl(100)}`);

    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    await dialog.getByRole('button', { name: 'Remover limite de Roupas' }).click();
    expect(await app.stored('fin_limits')).toEqual({});
  });

  test('limite inválido é recusado', async ({ app }) => {
    await app.open();
    const dialog = await app.openSettings();
    await dialog.getByLabel('Valor do limite (R$)').fill('0');
    await dialog.getByRole('button', { name: 'Definir' }).click();
    await expect(app.toast()).toHaveText('Informe um valor de limite');
  });

  test('categorias: adiciona, recusa duplicada, aparece no formulário e remove', async ({ app, page }) => {
    await app.open();
    const dialog = await app.openSettings();
    await dialog.getByLabel('Nova categoria').fill('Pets');
    await dialog.getByRole('button', { name: 'Adicionar' }).click();
    await expect(app.toast()).toHaveText('Categoria adicionada');
    await dialog.getByLabel('Nova categoria').fill('pets');
    await dialog.getByRole('button', { name: 'Adicionar' }).click();
    await expect(app.toast()).toHaveText('Essa categoria já existe');
    expect((await app.stored('fin_categories')).despesa).toContain('Pets');

    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Novo lançamento' }).click();
    await expect(page.getByLabel('Categoria', { exact: true }).locator('option', { hasText: 'Pets' })).toHaveCount(1);
    await page.keyboard.press('Escape');

    await app.openSettings();
    await dialog.getByRole('button', { name: 'Remover categoria Pets' }).click();
    expect((await app.stored('fin_categories')).despesa).not.toContain('Pets');
  });

  test('remover categoria em uso pede confirmação e mantém os lançamentos', async ({ app, page }) => {
    await app.open({ transactions: [tx('despesa', 10, 'Uber')] });
    const dialog = await app.openSettings();
    await dialog.getByRole('button', { name: 'Remover categoria Uber' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Remover categoria?' });
    await expect(confirm).toContainText('1 lançamento');
    await confirm.getByRole('button', { name: 'Cancelar' }).click();
    expect(await app.stored('fin_categories')).toBeNull();

    await dialog.getByRole('button', { name: 'Remover categoria Uber' }).click();
    await confirm.getByRole('button', { name: 'Remover' }).click();
    await expect.poll(async () => (await app.stored('fin_categories'))?.despesa.includes('Uber')).toBe(false);
    expect(await app.stored('fin_transactions')).toHaveLength(1);
  });

  test('sem categorias de um tipo, o formulário avisa em vez de falhar calado', async ({ app, page }) => {
    await app.open({ categories: { despesa: ['Uber'], receita: [], investimento: ['Caixinha'] } });
    await page.getByRole('button', { name: 'Novo lançamento' }).click();
    const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });
    await dialog.getByRole('button', { name: 'Receita', exact: true }).click();
    await expect(dialog.getByText('Nenhuma categoria deste tipo')).toBeVisible();
    await dialog.getByLabel('Valor (R$)').fill('10');
    await dialog.getByRole('button', { name: 'Salvar lançamento' }).click();
    await expect(app.toast()).toHaveText('Cadastre uma categoria nas configurações');
  });
});
