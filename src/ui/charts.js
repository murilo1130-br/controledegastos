// Aba Gráficos: comparativo (meses ou semanas), limites por categoria e rosca por categoria.
// O Chart.js é carregado só quando a aba é aberta, e só com as peças usadas (barras e rosca).
import { CHART_COLORS, OTHERS_COLOR, TYPE_COLORS } from '../config.js';
import { barPeriods, byCategory, inMonth, limitRows, sumAmounts, sumByPeriod } from '../lib/finance.js';
import { esc, formatCompact, formatCurrency, formatPct, monthTitle, monthName, shortMonth } from '../lib/format.js';
import { $, icon } from './dom.js';

let chartLib = null;
let donut = null;
let bars = null;

async function loadChart() {
  if (chartLib) return chartLib;
  const m = await import('chart.js');
  m.Chart.register(m.BarController, m.BarElement, m.CategoryScale, m.LinearScale, m.DoughnutController, m.ArcElement, m.Tooltip, m.Legend);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const d = m.Chart.defaults;
  d.font.family = "'Inter', system-ui, sans-serif";
  d.color = '#A1A1AA';
  d.animation = reduce ? false : { duration: 350, easing: 'easeOutQuart' };
  Object.assign(d.plugins.tooltip, {
    backgroundColor: 'rgba(21, 21, 24, 0.97)', borderColor: '#33333A', borderWidth: 1,
    titleColor: '#FFFFFF', bodyColor: '#ECECEE',
    titleFont: { family: "'JetBrains Mono', monospace", size: 11, weight: '500' },
    bodyFont: { family: "'Inter', system-ui, sans-serif", size: 12 },
    padding: 10, cornerRadius: 8, boxPadding: 4, usePointStyle: true,
  });
  chartLib = m;
  return m;
}

export async function renderCharts(store) {
  renderLimits(store);
  const { Chart } = await loadChart();
  renderDonut(store, Chart);
  renderBars(store, Chart);
}

export function renderLimits(store) {
  const el = $('limitsList');
  const spent = byCategory(inMonth(store.data.transactions, store.ui.month), 'despesa');
  const rows = limitRows(store.data.limits, spent);
  if (!rows.length) {
    el.innerHTML = `<div class="empty empty-sm"><p>Nenhum limite definido ainda.</p>
      <button type="button" class="link-btn press" data-action="open-settings" data-section="limitsSection">Definir limites</button></div>`;
    return;
  }
  const COLORS = { over: 'var(--critical)', warn: 'var(--warn)', ok: 'var(--accent)' };
  el.innerHTML = rows.map((r) => {
    const note = r.status === 'over'
      ? `<p class="limit-over">${icon('alert', 'i i-xs')} Acima do limite em ${formatCurrency(r.val - r.lim)}</p>`
      : r.status === 'warn'
        ? `<p class="limit-over limit-warn">${icon('alert', 'i i-xs')} ${formatPct(r.ratio)} usado · restam ${formatCurrency(r.lim - r.val)}</p>`
        : '';
    return `
      <div class="limit-item">
        <div class="limit-top">
          <span class="limit-name">${esc(r.cat)}</span>
          <span class="limit-val num">${formatCurrency(r.val)} <span>/ ${formatCurrency(r.lim)}</span></span>
        </div>
        <div class="limit-track" role="progressbar" aria-label="Limite de ${esc(r.cat)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(Math.min(r.ratio, 1) * 100)}">
          <div class="limit-fill" style="width:${Math.min(r.ratio, 1) * 100}%;background:${COLORS[r.status]}"></div>
        </div>
        ${note}
      </div>`;
  }).join('');
}

function renderDonut(store, Chart) {
  const txs = inMonth(store.data.transactions, store.ui.month).filter((t) => t.type === store.ui.chartType);
  const total = sumAmounts(txs);
  $('donutTotalValue').textContent = formatCurrency(total);

  const sorted = byCategory(txs, store.ui.chartType);
  const top = sorted.slice(0, CHART_COLORS.length);
  const restTotal = sorted.slice(CHART_COLORS.length).reduce((s, e) => s + e[1], 0);
  const labels = top.map((e) => e[0]);
  const values = top.map((e) => e[1]);
  const colors = top.map((_, i) => CHART_COLORS[i]);
  if (restTotal > 0) {
    labels.push('Outros');
    values.push(restTotal);
    colors.push(OTHERS_COLOR);
  }
  const hasData = values.length > 0;
  $('categoryDonutChart').setAttribute('aria-label', hasData
    ? `Por categoria: ${labels.map((l, i) => `${l} ${formatCurrency(values[i])}`).join(', ')}`
    : 'Por categoria: sem dados neste mês');
  const data = {
    labels: hasData ? labels : ['Sem dados'],
    datasets: [{
      data: hasData ? values : [1],
      backgroundColor: hasData ? colors : ['#232328'],
      borderWidth: 2, borderColor: '#15161B', hoverOffset: 4, borderRadius: 3,
    }],
  };

  if (donut) {
    donut.data = data;
    donut.options.plugins.tooltip.enabled = hasData;
    donut.update();
  } else {
    donut = new Chart($('categoryDonutChart'), {
      type: 'doughnut',
      data,
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '72%',
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: hasData,
            callbacks: {
              label: (c) => {
                const sum = c.dataset.data.reduce((s, v) => s + v, 0);
                return ` ${formatCurrency(c.parsed)} (${formatPct(sum > 0 ? c.parsed / sum : 0, 1)})`;
              },
            },
          },
        },
      },
    });
  }

  const ranking = $('categoryRankingList');
  if (!sorted.length) {
    ranking.innerHTML = '<p class="label label-xs empty-line">Nenhum dado neste mês</p>';
    return;
  }
  ranking.innerHTML = sorted.map(([cat, val], idx) => {
    const share = total > 0 ? val / total : 0;
    const color = CHART_COLORS[idx] || OTHERS_COLOR;
    return `
      <div>
        <div class="rank-row">
          <div class="rank-name"><span class="rank-dot" style="background:${color}"></span><span>${esc(cat)}</span></div>
          <div><span class="rank-val num">${formatCurrency(val)}</span><span class="rank-pct">${formatPct(share, 1)}</span></div>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${share * 100}%;background:${color}"></div></div>
      </div>`;
  }).join('');
}

const WEEKDAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Rótulos do eixo e títulos das dicas para cada período. */
export function periodLabels(periods, month) {
  if (periods[0]?.kind === 'month') {
    return {
      labels: periods.map((p) => [shortMonth(p.key), p.key.slice(0, 4)]),
      titles: periods.map((p) => monthTitle(p.key)),
      subtitle: `Últimos ${periods.length} meses, até ${monthName(month)} · Receitas x Despesas x Investimentos`,
      highlight: periods.length - 1,
    };
  }
  if (periods[0]?.kind === 'weekday') {
    const vezes = (n) => `${n} ${n === 1 ? 'vez' : 'vezes'} no mês`;
    return {
      labels: periods.map((p) => WEEKDAY_SHORT[p.dow]),
      titles: periods.map((p) => `${WEEKDAY_NAMES[p.dow]} (${vezes(p.days)})`),
      subtitle: `${monthTitle(month)}, somado por dia da semana`,
      highlight: -1,
    };
  }
  const mon = monthName(month, 'short');
  return {
    labels: periods.map((p) => [`Sem ${p.week}`, `${p.start}–${p.end}`]),
    titles: periods.map((p) => `Semana ${p.week} · ${p.start} a ${p.end} de ${mon}`),
    subtitle: `${monthTitle(month)}, semana a semana`,
    highlight: -1,
  };
}

function renderBars(store, Chart) {
  const periods = barPeriods(store.ui.barMode, store.ui.month);
  const sums = sumByPeriod(store.data.transactions, periods);
  const { labels, titles, subtitle, highlight } = periodLabels(periods, store.ui.month);
  $('barSubtitle').textContent = subtitle;

  const ds = (label, type) => ({
    label, data: sums[type], backgroundColor: TYPE_COLORS[type],
    borderRadius: 4, borderSkipped: 'bottom', maxBarThickness: 14,
  });
  const data = { labels, datasets: [ds('Receitas', 'receita'), ds('Despesas', 'despesa'), ds('Invest.', 'investimento')] };
  // Resumo em texto do gráfico, para leitores de tela
  $('monthlyBarChart').setAttribute('aria-label', `Comparativo. ${titles.map((t, i) =>
    `${t}: receitas ${formatCurrency(sums.receita[i])}, despesas ${formatCurrency(sums.despesa[i])}, investimentos ${formatCurrency(sums.investimento[i])}`).join('. ')}`);

  if (bars) {
    bars.data = data;
    bars.$titles = titles;
    bars.$highlight = highlight;
    bars.update();
    return;
  }
  bars = new Chart($('monthlyBarChart'), {
    type: 'bar',
    data,
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      datasets: { bar: { categoryPercentage: 0.72, barPercentage: 0.86 } },
      scales: {
        x: {
          ticks: {
            color: (c) => (c.index === bars?.$highlight ? '#FFFFFF' : '#A1A1AA'),
            font: (c) => ({ family: "'Inter', system-ui, sans-serif", size: 11, weight: c.index === bars?.$highlight ? '600' : '400' }),
            maxRotation: 0, autoSkip: false,
          },
          grid: { display: false },
          border: { color: '#3A3B45' },
        },
        y: {
          beginAtZero: true,
          ticks: { color: '#8A8A94', font: { size: 10 }, maxTicksLimit: 5, callback: (v) => `R$ ${formatCompact(v)}` },
          grid: { color: '#2A2B33' },
          border: { display: false },
        },
      },
      plugins: {
        legend: {
          position: 'top', align: 'start',
          labels: { color: '#A1A1AA', usePointStyle: true, pointStyle: 'rectRounded', boxWidth: 8, boxHeight: 8, padding: 14, font: { size: 11 } },
        },
        tooltip: {
          callbacks: {
            title: (items) => bars.$titles[items[0].dataIndex],
            label: (c) => ` ${c.dataset.label}: ${formatCurrency(c.parsed.y)}`,
          },
        },
      },
    },
  });
  bars.$titles = titles;
  bars.$highlight = highlight;
  bars.update('none');
}
