// Acesso ao Android (Capacitor). No navegador, isNative é falso e os plugins não são usados.
//
// Cuidado: o objeto de um plugin do Capacitor é um Proxy que responde a QUALQUER propriedade,
// inclusive "then". Se ele for o resultado de uma Promise, o `await` o confunde com outra
// Promise e fica esperando para sempre (o app travaria ao abrir). Por isso os carregadores
// devolvem o módulo inteiro, e quem usa tira o plugin dele: `const { Share } = await plugins.share()`.
import { Capacitor } from '@capacitor/core';

export const isNative = () => Capacitor.isNativePlatform();

// Os plugins são carregados só quando usados, e só no app
export const plugins = {
  filesystem: () => import('@capacitor/filesystem'),
  share: () => import('@capacitor/share'),
  app: () => import('@capacitor/app'),
};

/** Armazenamento nativo (Preferences) num objeto comum, que pode passar por Promises. */
export async function nativePreferences() {
  const { Preferences } = await import('@capacitor/preferences');
  return { get: (opts) => Preferences.get(opts), set: (opts) => Preferences.set(opts) };
}
