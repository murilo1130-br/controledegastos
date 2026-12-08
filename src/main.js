// Ponto de entrada: carrega os dados, desenha a tela e liga os botões.
import './styles/index.css';
import { analyzeMonth } from './lib/finance.js';
import { sanitizeState } from './lib/backup.js';
import { addMonths, isoDate, monthLabel } from './lib/format.js';
import { isNative, nativePreferences, plugins } from './lib/platform.js';
import { createStorage } from './lib/storage.js';
import { createStore } from './store.js';
import { $, restartAnimation, runToastAction, setActive, toast } from './ui/dom.js';
import { nextPhrase, renderMascot } from './ui/mascot.js';
import { dayMessage, renderBalance, renderHeatmap, renderTopCategories, renderTransactions } from './ui/summary.js';
import { renderCharts, renderLimits } from './ui/charts.js';
import { closeSheet, closeTopSheet, isOpen, trapFocus } from './ui/sheets.js';
import * as forms from './ui/forms.js';

const storage = createStorage({
  getNative: isNative() ? nativePreferences : null,
  onError: (msg) => toast(msg),
});
const store = createStore({ save: (data) => storage.save(data), today: () => isoDate() });

// ---------- Desenho da tela ----------
const chartsOpen = () => !$('tab-graficos').hidden;

function render({ animate = false } = {}) {
  const { data, ui } = store;
  $('currentMonthLabel').textContent = monthLabel(ui.month);
  const a = analyzeMonth({ ...data, month: ui.month, today: store.today() });
  renderMascot(a, { animate });
  renderBalance(a);
  renderTopCategories(a);
  renderHeatmap(store);
  renderTransactions(a, ui.listFilter);
  if (chartsOpen()) {
    renderCharts(store).catch(() => toast('Não foi possível carregar os gráficos'));
  } else {
    renderLimits(store);
  }
  if (isOpen('settingsModal')) forms.renderSettings(store);
}

// O mascote anima ao abrir, ao trocar de mês e quando algo relevante muda
const ANIMATE_ON = new Set(['replace', 'tx-add', 'tx-edit', 'budget', 'month']);
store.subscribe((reason) => render({ animate: ANIMATE_ON.has(reason) }));

function switchTab(tab) {
  const toResumo = tab === 'resumo';
  const show = $(toResumo ? 'tab-resumo' : 'tab-graficos');
  const hide = $(toResumo ? 'tab-graficos' : 'tab-resumo');
  if (!show.hidden) return;
  hide.hidden = true;
  show.hidden = false;
  restartAnimation(show, 'tab-enter');
  window.scrollTo(0, 0);
  for (const btn of document.querySelectorAll('[data-action="tab"]')) {
    const on = btn.dataset.tab === tab;
    btn.classList.toggle('is-active', on);
    if (on) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  }
  render({ animate: toResumo });
}

async function deleteTransaction(id) {
  const removed = store.deleteTransaction(id);
  if (!removed) return;
  toast('Lançamento excluído', { action: { label: 'Desfazer', run: () => store.restoreTransaction(removed) } });
}

// ---------- Ações dos botões (data-action) ----------
const actions = {
  'open-settings': (el) => forms.openSettings(store, el.dataset.section),
  'open-add': () => forms.openAddSheet(store),
  'close-sheet': (el) => closeSheet(el.dataset.sheet),
  'month-prev': () => { store.ui.month = addMonths(store.ui.month, -1); render({ animate: true }); },
  'month-next': () => { store.ui.month = addMonths(store.ui.month, 1); render({ animate: true }); },
  tab: (el) => switchTab(el.dataset.tab),
  'mascot-next': () => nextPhrase(),
  day: (el) => toast(dayMessage(store, Number(el.dataset.day))),
  'tx-type': (el) => forms.selectTxType(store, el.dataset.type),
  'tx-delete': (el) => deleteTransaction(el.dataset.id),
  'tx-edit': (el) => forms.openEditSheet(store, el.dataset.id),
  'bar-mode': (el) => {
    store.ui.barMode = el.dataset.mode;
    setActive(document.querySelectorAll('[data-action="bar-mode"]'), (b) => b.dataset.mode === store.ui.barMode);
    render();
  },
  'chart-type': (el) => {
    store.ui.chartType = el.dataset.type;
    setActive(document.querySelectorAll('[data-action="chart-type"]'), (b) => b.dataset.type === store.ui.chartType);
    render();
  },
  'save-budget': () => forms.saveBudget(store),
  'save-limit': () => forms.saveLimit(store),
  'limit-remove': (el) => store.removeLimit(el.dataset.cat),
  'add-category': () => forms.addCategory(store),
  'category-remove': (el) => forms.removeCategory(store, el.dataset.type, el.dataset.cat),
  export: () => forms.exportBackup(store),
  'toast-action': () => runToastAction(),
};

document.addEventListener('click', (e) => {
  // clique no fundo escuro fecha a janela
  if (e.target.classList?.contains('sheet')) return closeSheet(e.target.id);
  const el = e.target.closest('[data-action]');
  if (el && actions[el.dataset.action]) actions[el.dataset.action](el);
});

document.addEventListener('change', (e) => {
  const { id } = e.target;
  if (id === 'listFilterType') { store.ui.listFilter = e.target.value; render(); }
  if (id === 'manageCatFilter') forms.renderSettings(store);
  if (id === 'importFile') forms.importBackup(store, e.target);
});

$('txForm').addEventListener('submit', (e) => {
  e.preventDefault();
  forms.submitTransaction(store);
});

// Enter nos campos de configuração confirma a ação do campo
for (const [input, action] of [['budgetInput', 'save-budget'], ['limitValue', 'save-limit'], ['newCatName', 'add-category']]) {
  $(input).addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); actions[action](); }
  });
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeTopSheet();
  trapFocus(e);
});

// Botão "voltar" do Android: fecha a janela aberta, depois volta ao Resumo, depois minimiza
async function setupNative() {
  const { App: app } = await plugins.app();
  app.addListener('backButton', () => {
    if (closeTopSheet()) return;
    if (chartsOpen()) return switchTab('resumo');
    app.minimizeApp();
  });
}

// ---------- Início ----------
/** Abertura: sai do DOM quando a animação termina (na hora, com movimento reduzido). */
function playIntro() {
  const intro = $('intro');
  if (!intro) return;
  const done = () => intro.remove();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
  document.documentElement.classList.add('intro-play');
  intro.addEventListener('animationend', (e) => { if (e.target === intro) done(); });
  setTimeout(done, 3000); // garantia, se a animação não rodar
}

async function start() {
  const raw = await storage.load();
  const { state } = sanitizeState(raw);
  // Grava de volta só se a validação corrigiu algo (item inválido, id inseguro).
  // Categorias nunca salvas usam o padrão sem gravar: quem nunca mexeu nelas recebe o padrão novo nas atualizações.
  const repaired = JSON.stringify(state) !== JSON.stringify({ ...raw, budget: raw.budget || 0, categories: raw.categories ?? state.categories });
  store.replace(state, { persist: repaired }); // dispara o primeiro desenho, com animação
  if (isNative()) setupNative().catch((e) => console.warn(e));
  document.documentElement.dataset.ready = 'true';
}

playIntro();
start();
