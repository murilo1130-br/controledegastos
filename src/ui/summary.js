// Resumo: saldo do mês, onde mais gastou, calendário de gastos e lista de lançamentos.
import { CHART_COLORS } from '../config.js';
import { heatmap } from '../lib/finance.js';
import { esc, formatCurrency, formatPct, initials, monthTitle, plural, weekdayShort } from '../lib/format.js';
import { $, icon } from './dom.js';

export function renderBalance(a) {
  $('incomeValue').textContent = formatCurrency(a.income);
  $('expenseValue').textContent = formatCurrency(a.expense);
  $('investValue').textContent = formatCurrency(a.invest);

  const bal = $('balanceValue');
  bal.textContent = formatCurrency(a.balance);
  bal.classList.toggle('neg', a.balance < 0);

  const status = $('balanceStatus');
  const [text, cls] = !a.txs.length ? ['Sem dados', ''] : a.balance >= 0 ? ['Positivo', 'pos'] : ['Negativo', 'neg'];
  status.textContent = text;
  status.className = `status-pill ${cls}`.trim();
}

export function renderTopCategories(a) {
  const el = $('topCats');
  const total = a.expense;
  if (!a.spent.length) {
    el.innerHTML = '<div class="empty empty-sm"><p>Nenhuma despesa neste mês.</p></div>';
    return;
  }
  el.innerHTML = `<ol class="top-list">${a.spent.slice(0, 3).map(([cat, val], i) => {
    const color = CHART_COLORS[i];
    const share = total > 0 ? val / total : 0;
    return `
      <li class="top-row">
        <div class="top-badge" style="--c:${color}" aria-hidden="true">${esc(initials(cat))}</div>
        <div class="top-main">
          <div class="top-name" title="${esc(cat)}">${esc(cat)}</div>
          <div class="mini-track"><div class="mini-fill" style="width:${share * 100}%;background:${color}"></div></div>
        </div>
        <div class="top-end">
          <div class="top-val num">${formatCurrency(val)}</div>
          <div class="top-pct">${formatPct(share)} das despesas</div>
        </div>
      </li>`;
  }).join('')}</ol>`;
}

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const LEVEL_MIX = [0, 42, 66, 86, 100];

export function renderHeatmap(store) {
  const h = heatmap({ transactions: store.data.transactions, month: store.ui.month, today: store.today() });
  let html = WEEKDAYS.map((d) => `<div class="heat-h" aria-hidden="true">${d}</div>`).join('');
  html += '<div aria-hidden="true"></div>'.repeat(h.firstWeekday);
  for (const c of h.cells) {
    const bg = c.level && !c.future ? `background:color-mix(in srgb,var(--heat) ${LEVEL_MIX[c.level]}%,var(--panel))` : '';
    const cls = `heat-c lv${c.level}${c.future ? ' fut' : ''}${c.isToday ? ' today' : ''}`;
    html += `<button type="button" class="${cls}" style="${bg}" data-action="day" data-day="${c.day}" aria-label="Dia ${c.day}: ${formatCurrency(c.value)}">${c.day}</button>`;
  }
  $('heatmap').innerHTML = html;
  $('heatMonthLabel').textContent = monthTitle(store.ui.month);
  $('heatMonthTotal').textContent = h.total ? `${formatCurrency(h.total)} em despesas` : 'Nenhuma despesa';
  $('heatFacts').innerHTML = `
    <div class="fact"><span class="label label-xs">Dia mais caro</span><b class="num">${h.topDay ? `${String(h.topDay).padStart(2, '0')} · ${formatCurrency(h.topValue)}` : '—'}</b></div>
    <div class="fact"><span class="label label-xs">Dias sem gastar</span><b class="num">${h.elapsed ? `${h.zeroDays} de ${h.elapsed}` : '— (mês futuro)'}</b></div>`;
}

/** Texto do aviso ao tocar num dia do calendário. */
export function dayMessage(store, day) {
  const date = `${store.ui.month}-${String(day).padStart(2, '0')}`;
  const items = store.data.transactions.filter((t) => t.date === date && t.type === 'despesa');
  const total = items.reduce((s, t) => s + t.amount, 0);
  return items.length ? `Dia ${day}: ${formatCurrency(total)} em ${plural(items.length, 'gasto', 'gastos')}` : `Dia ${day}: nenhum gasto`;
}

const SIGN = { receita: '+', despesa: '−', investimento: '•' };
const TYPE_NAME = { receita: 'Receita', despesa: 'Despesa', investimento: 'Investimento' };

export function renderTransactions(a, filter) {
  const list = (filter === 'todos' ? a.txs : a.txs.filter((t) => t.type === filter))
    .slice()
    .sort((x, y) => y.date.localeCompare(x.date));
  const el = $('transactionsList');
  if (!list.length) {
    el.innerHTML = `
      <div class="empty">
        <p>Nenhum lançamento neste período.</p>
        <span class="label">Toque no + para adicionar</span>
      </div>`;
    return;
  }
  el.innerHTML = `<ul class="tx-list" aria-label="Lançamentos">${list.map((t) => {
    const day = t.date.slice(8, 10);
    return `
      <li class="tx t-${t.type}">
        <button type="button" class="tx-main" data-action="tx-edit" data-id="${esc(t.id)}">
          <span class="sr-only">Editar </span>
          <span class="tx-left">
            <span class="tx-date" aria-hidden="true"><b>${day}</b><small>${esc(weekdayShort(t.date))}</small></span>
            <span class="tx-info">
              <span class="tx-cat">${esc(t.category)}</span>
              ${t.desc ? `<span class="tx-desc">${esc(t.desc)}</span>` : ''}
            </span>
          </span>
          <span class="tx-amount num"><span class="sr-only">${TYPE_NAME[t.type].toLowerCase()}, dia ${Number(day)}: </span>${SIGN[t.type]} ${formatCurrency(t.amount)}</span>
        </button>
        <button type="button" class="tx-del press" data-action="tx-delete" data-id="${esc(t.id)}" aria-label="Excluir ${esc(t.category)} de ${formatCurrency(t.amount)}">
          ${icon('trash', 'i i-sm')}
        </button>
      </li>`;
  }).join('')}</ul>`;
}
