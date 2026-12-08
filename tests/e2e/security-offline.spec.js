// Segurança (injeção de código, política CSP) e funcionamento sem internet.
import { fileURLToPath } from 'node:url';
import { expect, test, tx } from './helpers.js';

const XSS = '<img src=x onerror="window.__pwned=1">';

test.describe('segurança', () => {
  test('textos maliciosos aparecem como texto e não executam', async ({ app, page }) => {
    await app.open({
      transactions: [
        tx('despesa', 10, XSS, '2026-12-05', `<script>window.__pwned=1</script>`),
        { id: "x');window.__pwned=1;//", type: 'despesa', amount: 5, category: 'Uber', date: '2026-12-05', desc: '' },
      ],
      limits: { [XSS]: 1 },
    });
    await expect(page.locator('.tx-cat').filter({ hasText: '<img' })).toHaveCount(1);
    await page.locator('.tx-del').first().click(); // excluir com id malicioso
    await page.getByRole('button', { name: 'Gráficos' }).click();
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
    expect(await page.locator('img[src="x"]').count()).toBe(0);
  });

  test('id malicioso vindo do armazenamento é trocado e gravado limpo', async ({ app }) => {
    await app.open({ transactions: [{ id: "a'b", type: 'despesa', amount: 5, category: 'Uber', date: '2026-12-05' }] });
    const [saved] = await app.stored('fin_transactions');
    expect(saved.id).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  test('a política CSP bloqueia scripts injetados', async ({ app, page }) => {
    await app.open();
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).not.toContain("'unsafe-inline' 'unsafe-eval'");
    expect(csp).toMatch(/script-src 'self' 'sha256-/);
    expect(csp).toContain("object-src 'none'");
    const blocked = await page.evaluate(() => new Promise((resolve) => {
      document.addEventListener('securitypolicyviolation', () => resolve(true), { once: true });
      const s = document.createElement('script');
      s.textContent = 'window.__injected = 1';
      document.body.appendChild(s);
      setTimeout(() => resolve(window.__injected !== 1 ? true : false), 300);
    }));
    expect(blocked).toBe(true);
    expect(await page.evaluate(() => window.__injected)).toBeUndefined();
    app.errors.length = 0; // a violação de CSP é registrada no console, como esperado
  });
});

test.describe('sem internet', () => {
  test('nenhuma requisição sai do próprio app', async ({ app, page, context }) => {
    const external = [];
    await context.route((url) => !['127.0.0.1', 'localhost'].includes(url.hostname), (route) => {
      external.push(route.request().url());
      return route.abort();
    });
    await app.open({ transactions: [tx('despesa', 10, 'Uber')] });
    await page.getByRole('button', { name: 'Gráficos' }).click();
    await expect(page.locator('#donutTotalValue')).not.toHaveText(/R\$\s0,00/);
    const fonts = await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter((f) => f.status === 'loaded').length; });
    expect(fonts).toBe(6);
    expect(external).toEqual([]);
  });

  test('o arquivo único abre direto do disco (file://), com gráficos', async ({ app, page, context }) => {
    await context.setOffline(true);
    const path = fileURLToPath(new URL('../../dist/index.html', import.meta.url));
    await page.goto(`file://${path}`);
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
    await page.getByRole('button', { name: 'Gráficos' }).click();
    await expect(page.locator('#monthlyBarChart')).toHaveAttribute('aria-label', /Dezembro de 2026/);
    void app;
  });
});
