// Cartão do mascote: imagem e cor pelo humor, balão de fala, medidor e animações curtas.
import busto from '../assets/mascot/busto.webp';
import atencao from '../assets/mascot/atencao.webp';
import estourou from '../assets/mascot/estourou.webp';
import critico from '../assets/mascot/critico.webp';
import { MOODS, meterFor, phrasesFor } from '../lib/mood.js';
import { $, icon, restartAnimation } from './dom.js';

const IMAGES = { busto, atencao, estourou, critico };
const ENTER_S = 0.45; // o humor só começa depois da entrada

let phrases = [];
let phraseIdx = 0;

/** @param {ReturnType<import('../lib/finance.js').analyzeMonth>} analysis */
export function renderMascot(analysis, { animate = false } = {}) {
  const { mood } = analysis;
  const cfg = MOODS[mood];
  const card = $('mascotCard');
  const changed = card.dataset.mood !== mood;
  card.dataset.mood = mood;

  const img = $('mascotImg');
  const src = IMAGES[cfg.img];
  if (img.getAttribute('src') !== src) img.src = src;
  img.className = cfg.img === 'busto' ? 'busto' : '';

  $('moodChip').innerHTML = `${icon(cfg.icon, 'i i-xs')}<span>${cfg.chip}</span>`;

  phrases = phrasesFor(analysis);
  phraseIdx = 0;
  showPhrase();

  const meter = meterFor(analysis);
  $('meter').hidden = !meter;
  if (meter) {
    $('meterLabel').textContent = meter.label;
    $('meterValue').textContent = meter.value;
    $('meterPct').textContent = meter.pct;
    $('meterFill').style.width = `${meter.fill}%`;
    $('meterHint').innerHTML = meter.hint +
      (meter.suggestBudget ? ' · <button type="button" class="link-btn link-inline" data-action="open-settings" data-section="budgetSection">Definir orçamento</button>' : '');
  }

  if (animate || changed) playMood(mood);
}

function playMood(mood) {
  const av = $('mascotAvatar');
  const card = $('mascotCard');
  av.style.animation = 'none';
  card.classList.remove('glow');
  void av.offsetWidth;
  av.style.animation = [
    `mEnter ${ENTER_S}s cubic-bezier(0.16, 1, 0.3, 1) both`,
    ...MOODS[mood].anim.map(([name, dur, ease, delay, count]) => `${name} ${dur}s ${ease} ${(delay + ENTER_S).toFixed(2)}s ${count}`),
  ].join(', ');
  if (mood === 'critico' || mood === 'estourou') restartAnimation(card, 'glow');
}

function showPhrase() {
  $('bubbleText').innerHTML = phrases[phraseIdx % phrases.length] || '';
  restartAnimation($('bubble'), 'pop');
}

/** Toque no mascote: próxima frase e um pulinho. */
export function nextPhrase() {
  if (phrases.length > 1) phraseIdx = (phraseIdx + 1) % phrases.length;
  showPhrase();
  const av = $('mascotAvatar');
  av.style.animation = 'none';
  void av.offsetWidth;
  av.style.animation = 'mHop 0.6s ease-out 1';
}
