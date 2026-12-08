// Armazenamento.
//  - Navegador: localStorage.
//  - App Android: armazenamento nativo (Preferences), que entra no backup automático do Google.
//    O localStorage fica como cópia local. Na primeira abertura do app, o que estava no
//    localStorage é copiado para o nativo.
import { STORE_KEYS } from '../config.js';

const KEYS = Object.values(STORE_KEYS);

function parse(text, fallback) {
  if (text == null) return fallback;
  try {
    const v = JSON.parse(text);
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * @param {{ local?: Storage, getNative?: () => Promise<{get: Function, set: Function}> | null, onError?: (msg: string) => void }} deps
 */
export function createStorage({ local = globalThis.localStorage, getNative = null, onError = () => {} } = {}) {
  let queue = Promise.resolve();

  async function readRaw() {
    const raw = Object.fromEntries(KEYS.map((k) => [k, local.getItem(k)]));
    if (!getNative) return raw;
    try {
      const native = await getNative();
      const got = await Promise.all(KEYS.map((key) => native.get({ key })));
      if (got.some((g) => g.value != null)) {
        KEYS.forEach((k, i) => { raw[k] = got[i].value; });
      } else {
        // migração: primeira abertura do app com dados antigos no localStorage
        await Promise.all(KEYS.filter((k) => raw[k] != null).map((k) => native.set({ key: k, value: raw[k] })));
      }
    } catch (e) {
      console.warn('Armazenamento nativo indisponível, usando o local', e);
    }
    return raw;
  }

  return {
    /** Lê os dados salvos (ainda não validados). */
    async load() {
      const raw = await readRaw();
      return {
        transactions: parse(raw[STORE_KEYS.transactions], []),
        categories: parse(raw[STORE_KEYS.categories], null),
        budget: Number(raw[STORE_KEYS.budget]) || 0,
        limits: parse(raw[STORE_KEYS.limits], {}),
      };
    },

    /** Grava o estado. As gravações nativas vão em fila: um dado novo nunca é sobrescrito por um antigo. */
    save(state) {
      const values = {
        [STORE_KEYS.transactions]: JSON.stringify(state.transactions),
        [STORE_KEYS.categories]: JSON.stringify(state.categories),
        [STORE_KEYS.budget]: String(state.budget || 0),
        [STORE_KEYS.limits]: JSON.stringify(state.limits),
      };
      try {
        for (const [k, v] of Object.entries(values)) local.setItem(k, v);
      } catch (e) {
        // cota do navegador cheia ou armazenamento bloqueado
        if (!getNative) onError('Não foi possível salvar: armazenamento do navegador cheio ou bloqueado');
        console.warn(e);
      }
      if (getNative) {
        queue = queue
          .then(async () => {
            const native = await getNative();
            await Promise.all(Object.entries(values).map(([key, value]) => native.set({ key, value })));
          })
          .catch((e) => {
            console.warn(e);
            onError('Não foi possível salvar no aparelho');
          });
      }
      return queue;
    },
  };
}
