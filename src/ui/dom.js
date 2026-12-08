// Utilitários de interface: seletores, ícones, avisos rápidos (toast) e botões segmentados.

export const $ = (id) => document.getElementById(id);

export const icon = (name, cls = 'i') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

/** Marca o botão ativo de um grupo (classe visual + aria-pressed para leitores de tela). */
export function setActive(buttons, isActive) {
  for (const btn of buttons) {
    const on = isActive(btn);
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', String(on));
  }
}

/** Reinicia uma animação CSS sem esperar o próximo quadro. */
export function restartAnimation(el, className) {
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

let toastTimer = null;
let toastAction = null;

/**
 * Mostra um aviso curto. Com `action`, aparece um botão (ex.: "Desfazer").
 * @param {string} message
 * @param {{ action?: { label: string, run: () => void }, duration?: number }} [opts]
 */
export function toast(message, { action, duration } = {}) {
  const el = $('toast');
  const btn = $('toastAction');
  $('toastText').textContent = message;
  toastAction = action?.run ?? null;
  btn.hidden = !action;
  if (action) btn.textContent = action.label;
  el.classList.toggle('has-action', Boolean(action));
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, duration ?? (action ? 5000 : 2400));
}

export function hideToast() {
  $('toast').classList.remove('show');
  toastAction = null;
}

export function runToastAction() {
  const run = toastAction;
  hideToast();
  run?.();
}
