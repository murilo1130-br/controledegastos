// Desempenho: tamanho do arquivo final e tempo de resposta com muitos dados.
import { statSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { expect, MONTH, test } from './helpers.js';

const DIST = fileURLToPath(new URL('../../dist/index.html', import.meta.url));

/** Muitos lançamentos espalhados por 2 anos, em 30 categorias. */
function bigData(n) {
  const types = ['despesa', 'despesa', 'despesa', 'receita', 'investimento'];
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(2025, 0, 1) + (i % 730) * 86_400_000);
    return { id: `p${i}`, type: types[i % 5], amount: (i % 997) + 0.5, category: `Categoria ${i % 30}`, date: d.toISOString().slice(0, 10), desc: `item ${i}` };
  });
}

test.describe('desempenho', () => {
  test('orçamento de tamanho: arquivo único abaixo de 600 KB (gzip até 280 KB)', async () => {
    const size = statSync(DIST).size;
    const gz = gzipSync(readFileSync(DIST)).length;
    test.info().annotations.push({ type: 'tamanho', description: `${(size / 1024).toFixed(0)} KB, gzip ${(gz / 1024).toFixed(0)} KB` });
    expect(size).toBeLessThan(600 * 1024);
    expect(gz).toBeLessThan(280 * 1024);
  });

  test('abre com 5.000 lançamentos em menos de 2 s e troca de mês rápido', async ({ app, page }) => {
    const data = bigData(5000);
    await app.seed({ transactions: data });
    const t0 = Date.now();
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
    const openMs = Date.now() - t0;

    const inMonth = data.filter((t) => t.date.startsWith(MONTH)).length;
    await expect(page.locator('.tx')).toHaveCount(inMonth);

    const t1 = Date.now();
    await page.getByRole('button', { name: 'Mês anterior' }).click();
    await expect(page.locator('#currentMonthLabel')).toHaveText(/novembro/);
    const switchMs = Date.now() - t1;

    const t2 = Date.now();
    await page.getByRole('button', { name: 'Gráficos' }).click();
    await expect(page.locator('#monthlyBarChart')).toHaveAttribute('aria-label', /Novembro de 2026/);
    const chartsMs = Date.now() - t2;

    test.info().annotations.push({ type: 'tempos', description: `abrir ${openMs} ms, trocar mês ${switchMs} ms, gráficos ${chartsMs} ms` });
    expect(openMs).toBeLessThan(2000);
    expect(switchMs).toBeLessThan(500);
    expect(chartsMs).toBeLessThan(1500);
  });

  test('salvar um lançamento com 5.000 existentes leva menos de 150 ms', async ({ app, page }) => {
    await app.open({ transactions: bigData(5000) });
    await page.getByRole('button', { name: 'Novo lançamento' }).click();
    await page.getByLabel('Valor (R$)').fill('12');
    // mede dentro da página: do clique até o aviso "Lançamento salvo" e o próximo quadro desenhado
    await page.evaluate(() => {
      document.addEventListener('click', () => { window.__t0 = performance.now(); }, { capture: true, once: true });
      new MutationObserver((_, obs) => {
        obs.disconnect();
        requestAnimationFrame(() => { window.__ms = performance.now() - window.__t0; });
      }).observe(document.getElementById('toastText'), { childList: true, characterData: true, subtree: true });
    });
    await page.getByRole('button', { name: 'Salvar lançamento' }).click();
    await expect(app.toast()).toHaveText('Lançamento salvo');
    const ms = await page.waitForFunction(() => window.__ms).then((h) => h.jsonValue());
    test.info().annotations.push({ type: 'salvar', description: `${ms.toFixed(0)} ms` });
    expect(ms).toBeLessThan(150);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('fin_transactions')).length)).toBe(5001);
  });
});
