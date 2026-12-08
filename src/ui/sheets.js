// Janelas que sobem de baixo (bottom sheets): abrir, fechar, foco do teclado e confirmação.
import { $ } from './dom.js';

const CLOSE_MS = 220;
const FOCUSABLE = 'button:not([disabled]):not([hidden]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
const stack = []; // janelas abertas, a última por cima
const returnFocus = new Map();
const onCloseHandlers = new Map();

export const openSheets = () => [...stack];
export const isOpen = (id) => stack.includes(id);

export function openSheet(id, { focus, onClose } = {}) {
  const el = $(id);
  if (isOpen(id)) return;
  returnFocus.set(id, document.activeElement);
  if (onClose) onCloseHandlers.set(id, onClose);
  stack.push(id);
  el.hidden = false;
  document.body.classList.add('no-scroll');
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('open')));
  // move o foco para dentro da janela (teclado e leitores de tela)
  const target = (focus && el.querySelector(focus)) || el.querySelector('.sheet-panel');
  target?.focus({ preventScroll: true });
}

export function closeSheet(id) {
  const idx = stack.indexOf(id);
  if (idx < 0) return;
  stack.splice(idx, 1);
  const el = $(id);
  el.classList.remove('open');
  const handler = onCloseHandlers.get(id);
  onCloseHandlers.delete(id);
  setTimeout(() => {
    el.hidden = true;
    if (!stack.length) document.body.classList.remove('no-scroll');
    handler?.();
  }, CLOSE_MS);
  const back = returnFocus.get(id);
  returnFocus.delete(id);
  if (back?.isConnected) back.focus({ preventScroll: true });
}

/** Fecha a janela de cima. Devolve true se havia alguma aberta. */
export function closeTopSheet() {
  const top = stack[stack.length - 1];
  if (!top) return false;
  closeSheet(top);
  return true;
}

/** Mantém o Tab dentro da janela aberta. */
export function trapFocus(e) {
  const top = stack[stack.length - 1];
  if (!top || e.key !== 'Tab') return;
  const items = [...$(top).querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

/**
 * Pergunta de confirmação no estilo do app. Resolve true (confirmou) ou false.
 * @param {{ title: string, message: string, confirm?: string, danger?: boolean }} opts
 */
export function confirmDialog({ title, message, confirm = 'Confirmar', danger = false }) {
  $('confirmTitle').textContent = title;
  $('confirmMessage').textContent = message;
  const ok = $('confirmOk');
  ok.textContent = confirm;
  ok.classList.toggle('btn-danger', danger);
  return new Promise((resolve) => {
    let answer = false;
    const finish = (value) => {
      answer = value;
      closeSheet('confirmModal');
    };
    ok.onclick = () => finish(true);
    $('confirmCancel').onclick = () => finish(false);
    openSheet('confirmModal', { focus: '#confirmCancel', onClose: () => resolve(answer) });
  });
}
