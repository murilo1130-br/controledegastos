// Comportamento no app Android, sem emulador: simula a ponte nativa do Capacitor
// (window.androidBridge + PluginHeaders) e registra cada chamada aos plugins.
import { expect, test, tx } from './helpers.js';

/** Instala um "Android de mentira" antes do app carregar. O armazenamento nativo sobrevive ao recarregar. */
async function fakeAndroid(page, { prefs = {}, shareCancels = false } = {}) {
  await page.addInitScript(({ prefs, shareCancels }) => {
    if (!sessionStorage.getItem('__prefs')) sessionStorage.setItem('__prefs', JSON.stringify(prefs));
    const readPrefs = () => JSON.parse(sessionStorage.getItem('__prefs'));
    const calls = [];
    const listeners = {};
    window.__native = { calls, listeners, prefs: readPrefs };
    window.androidBridge = { postMessage() {} };
    const promise = (...names) => names.map((name) => ({ name, rtype: 'promise' }));
    const handlers = {
      Preferences: {
        get: ({ key }) => ({ value: readPrefs()[key] ?? null }),
        set: ({ key, value }) => { sessionStorage.setItem('__prefs', JSON.stringify({ ...readPrefs(), [key]: value })); return {}; },
      },
      Filesystem: { writeFile: ({ path }) => ({ uri: `file:///data/cache/${path}` }) },
      Share: {
        share: () => {
          if (shareCancels) throw new Error('Share canceled');
          return { activityType: 'drive' };
        },
      },
      App: { minimizeApp: () => ({}), removeListener: () => ({}) },
    };
    window.Capacitor = {
      PluginHeaders: [
        { name: 'Preferences', methods: promise('get', 'set', 'remove', 'keys', 'clear') },
        { name: 'Filesystem', methods: promise('writeFile', 'readFile', 'deleteFile') },
        { name: 'Share', methods: promise('share', 'canShare') },
        { name: 'App', methods: [...promise('minimizeApp', 'exitApp', 'removeListener'), { name: 'addListener', rtype: 'callback' }] },
      ],
      async nativePromise(plugin, method, options) {
        calls.push({ plugin, method, options });
        const fn = handlers[plugin]?.[method];
        if (!fn) throw new Error(`${plugin}.${method} não simulado`);
        return fn(options);
      },
      nativeCallback(plugin, method, options, cb) {
        calls.push({ plugin, method, options });
        listeners[options.eventName] = cb;
        return `cb-${options.eventName}`;
      },
    };
  }, { prefs, shareCancels });
}

const calls = (page, plugin, method) => page.evaluate(([p, m]) => window.__native.calls.filter((c) => c.plugin === p && (!m || c.method === m)), [plugin, method]);
const pressBack = (page) => page.evaluate(() => window.__native.listeners.backButton({ canGoBack: false }));
const nativeData = (page, key) => page.evaluate((k) => JSON.parse(window.__native.prefs()[k] ?? 'null'), key);

test.describe('app Android (ponte nativa simulada)', () => {
  test('primeira abertura: copia os dados antigos do navegador para o armazenamento nativo', async ({ app, page }) => {
    await fakeAndroid(page);
    await app.open({ transactions: [tx('despesa', 42, 'Uber')], budget: 1500 });
    await expect(page.locator('.tx')).toHaveCount(1);
    expect(await nativeData(page, 'fin_transactions')).toHaveLength(1);
    expect(await nativeData(page, 'fin_budget')).toBe(1500);
  });

  test('o armazenamento nativo vale mais que o do navegador', async ({ app, page }) => {
    await fakeAndroid(page, { prefs: { fin_transactions: JSON.stringify([tx('receita', 900, 'Salário'), tx('despesa', 10, 'Uber')]) } });
    await app.open({ transactions: [tx('despesa', 1, 'Velho')] });
    await expect(page.locator('.tx')).toHaveCount(2);
    await expect(page.locator('.tx-cat').filter({ hasText: 'Velho' })).toHaveCount(0);
  });

  test('cada lançamento é gravado no aparelho e continua lá depois de reabrir', async ({ app, page }) => {
    await fakeAndroid(page);
    await app.open();
    await app.addTx({ amount: 55.5, category: 'Uber' });
    await expect.poll(() => nativeData(page, 'fin_transactions')).toHaveLength(1);
    await page.evaluate(() => localStorage.clear()); // o sistema apagou o cache do WebView
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
    await expect(page.locator('.tx')).toHaveCount(1);
  });

  test('botão voltar: fecha a janela, depois volta ao Resumo, depois minimiza', async ({ app, page }) => {
    await fakeAndroid(page);
    await app.open();
    await expect.poll(() => page.evaluate(() => typeof window.__native.listeners.backButton)).toBe('function');

    await page.getByRole('button', { name: 'Gráficos' }).click();
    await page.getByRole('button', { name: 'Novo lançamento' }).click();
    await pressBack(page);
    await expect(page.getByRole('dialog', { name: 'Novo lançamento' })).toBeHidden();
    await expect(page.locator('#tab-graficos')).toBeVisible();

    await pressBack(page);
    await expect(page.locator('#tab-resumo')).toBeVisible();
    expect(await calls(page, 'App', 'minimizeApp')).toHaveLength(0);

    await pressBack(page);
    await expect.poll(async () => (await calls(page, 'App', 'minimizeApp')).length).toBe(1);
  });

  test('exportar grava o arquivo e abre o compartilhar do Android', async ({ app, page }) => {
    await fakeAndroid(page);
    await app.open({ transactions: [tx('despesa', 42, 'Uber')] });
    const dialog = await app.openSettings();
    await dialog.getByRole('button', { name: /Exportar/ }).click();
    await expect.poll(async () => (await calls(page, 'Share', 'share')).length).toBe(1);
    const [write] = await calls(page, 'Filesystem', 'writeFile');
    expect(write.options.path).toBe('backup-financas-2026-12-08.json');
    expect(write.options.directory).toBe('CACHE');
    const backup = JSON.parse(write.options.data);
    expect(backup.app).toBe('minhas-financas');
    expect(backup.transactions).toHaveLength(1);
    const [share] = await calls(page, 'Share', 'share');
    expect(share.options.files).toEqual(['file:///data/cache/backup-financas-2026-12-08.json']);
  });

  test('cancelar o compartilhar não mostra erro', async ({ app, page }) => {
    await fakeAndroid(page, { shareCancels: true });
    await app.open();
    const dialog = await app.openSettings();
    await dialog.getByRole('button', { name: /Exportar/ }).click();
    await expect.poll(async () => (await calls(page, 'Share', 'share')).length).toBe(1);
    await page.waitForTimeout(200);
    await expect(page.locator('#toast')).not.toHaveClass(/show/);
  });
});
