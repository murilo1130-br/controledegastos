// Formulário de lançamento e janela de configurações (orçamento, limites, categorias e backup).
import { TX_TYPES } from '../config.js';
import { parseBackup, serializeBackup } from '../lib/backup.js';
import { esc, formatCurrency, plural } from '../lib/format.js';
import { isNative, plugins } from '../lib/platform.js';
import { $, icon, setActive, toast } from './dom.js';
import { closeSheet, confirmDialog, openSheet } from './sheets.js';

// ---------- Novo lançamento / editar ----------
let txType = 'despesa';
let editingId = null; // id do lançamento em edição; null = novo

function setFormMode(editing) {
  $('addModalTitle').textContent = editing ? 'Editar lançamento' : 'Novo lançamento';
  $('txSubmit').textContent = editing ? 'Salvar alterações' : 'Salvar lançamento';
}

export function openAddSheet(store) {
  editingId = null;
  setFormMode(false);
  $('txForm').reset();
  $('txDate').value = store.today();
  selectTxType(store, 'despesa');
  openSheet('addModal', { focus: '#txAmount' });
}

export function openEditSheet(store, id) {
  const tx = store.data.transactions.find((t) => t.id === id);
  if (!tx) return;
  editingId = id;
  setFormMode(true);
  $('txForm').reset();
  selectTxType(store, tx.type, tx.category);
  $('txAmount').value = tx.amount;
  $('txCategory').value = tx.category;
  $('txDate').value = tx.date;
  $('txDesc').value = tx.desc || '';
  openSheet('addModal', { focus: '#txAmount' });
}

/** Troca o tipo e lista as categorias dele. `keep` mantém na lista uma categoria que já foi removida (edição). */
export function selectTxType(store, type, keep) {
  if (!TX_TYPES.includes(type)) return;
  txType = type;
  setActive(document.querySelectorAll('[data-action="tx-type"]'), (b) => b.dataset.type === type);
  const cats = [...(store.data.categories[type] || [])];
  if (keep && !cats.includes(keep)) cats.push(keep);
  $('txCategory').innerHTML = cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  $('txCategoryEmpty').hidden = cats.length > 0;
}

export function submitTransaction(store) {
  const amount = Number($('txAmount').value);
  const category = $('txCategory').value;
  const date = $('txDate').value;
  if (!category) return toast('Cadastre uma categoria nas configurações');
  const fields = { type: txType, amount, category, date, desc: $('txDesc').value };
  try {
    if (editingId) store.updateTransaction(editingId, fields);
    else store.addTransaction(fields);
  } catch {
    return toast('Confira o valor e a data');
  }
  closeSheet('addModal');
  toast(editingId ? 'Lançamento atualizado' : 'Lançamento salvo');
  editingId = null;
}

// ---------- Configurações ----------
export function openSettings(store, sectionId) {
  $('budgetInput').value = store.data.budget || '';
  renderSettings(store);
  openSheet('settingsModal');
  if (sectionId) setTimeout(() => $(sectionId)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 240);
}

export function renderSettings(store) {
  const { categories, limits } = store.data;
  $('limitCat').innerHTML = (categories.despesa || [])
    .map((c) => `<option value="${esc(c)}">${esc(c)}${limits[c] ? ` · ${formatCurrency(limits[c])}` : ''}</option>`).join('');
  const keys = Object.keys(limits);
  $('limitsManager').innerHTML = keys.length
    ? keys.map((c) => `
        <span class="chip">${esc(c)} <em>${formatCurrency(limits[c])}</em>
          <button type="button" data-action="limit-remove" data-cat="${esc(c)}" aria-label="Remover limite de ${esc(c)}">${icon('x', 'i i-sm')}</button>
        </span>`).join('')
    : '<span class="box-sub">Nenhum limite ainda.</span>';

  const type = $('manageCatFilter').value;
  $('categoryManagerList').innerHTML = (categories[type] || []).map((c) => `
    <span class="chip">${esc(c)}
      <button type="button" data-action="category-remove" data-type="${type}" data-cat="${esc(c)}" aria-label="Remover categoria ${esc(c)}">${icon('x', 'i i-sm')}</button>
    </span>`).join('') || '<span class="box-sub">Nenhuma categoria.</span>';
}

export function saveBudget(store) {
  const value = store.setBudget($('budgetInput').value);
  toast(value ? `Orçamento: ${formatCurrency(value)}` : 'Orçamento removido');
}

export function saveLimit(store) {
  const cat = $('limitCat').value;
  if (!store.setLimit(cat, $('limitValue').value)) return toast('Informe um valor de limite');
  $('limitValue').value = '';
  toast(`Limite de ${cat} definido`);
}

export function addCategory(store) {
  const type = $('newCatType').value;
  const result = store.addCategory(type, $('newCatName').value);
  if (result === 'invalid') return toast('Digite o nome da categoria');
  if (result === 'exists') return toast('Essa categoria já existe');
  $('newCatName').value = '';
  $('manageCatFilter').value = type;
  renderSettings(store);
  toast('Categoria adicionada');
}

export async function removeCategory(store, type, name) {
  const used = store.data.transactions.filter((t) => t.type === type && t.category === name).length;
  if (used) {
    const ok = await confirmDialog({
      title: 'Remover categoria?',
      message: `“${name}” tem ${plural(used, 'lançamento', 'lançamentos')}. Eles continuam salvos, mas a categoria some da lista de opções.`,
      confirm: 'Remover',
      danger: true,
    });
    if (!ok) return;
  }
  store.removeCategory(type, name);
}

// ---------- Backup ----------
export async function exportBackup(store) {
  const text = serializeBackup(store.data);
  const fileName = `backup-financas-${store.today()}.json`;
  if (isNative()) {
    // No app não existe "download": grava o arquivo e abre o menu de compartilhar do Android
    try {
      const { Filesystem: fs } = await plugins.filesystem();
      const { Share: share } = await plugins.share();
      const { uri } = await fs.writeFile({ path: fileName, data: text, directory: 'CACHE', encoding: 'utf8' });
      await share.share({ title: 'Backup — Minhas Finanças', dialogTitle: 'Salvar ou enviar o backup', files: [uri] });
    } catch (e) {
      if (!/cancel/i.test(e?.message || '')) toast('Não foi possível exportar o backup');
    }
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importBackup(store, input) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) return toast('Arquivo grande demais para um backup');
  let result;
  try {
    result = parseBackup(await file.text());
  } catch (e) {
    return toast(e.message);
  }
  const { state, dropped } = result;
  const ok = await confirmDialog({
    title: 'Restaurar backup?',
    message: `O backup tem ${plural(state.transactions.length, 'lançamento', 'lançamentos')} e vai substituir todos os dados atuais deste aparelho. Exporte antes se quiser guardar os atuais.`,
    confirm: 'Restaurar',
    danger: true,
  });
  if (!ok) return;
  store.replace(state);
  $('budgetInput').value = store.data.budget || '';
  renderSettings(store);
  toast(dropped ? `Backup restaurado (${plural(dropped, 'item inválido ignorado', 'itens inválidos ignorados')})` : 'Backup restaurado');
}
