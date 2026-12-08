# Minhas Finanças — controle de gastos

App de controle de gastos pessoal. O mesmo código funciona como **site** (o `index.html` da raiz, publicado no GitHub Pages) e como **app Android** (empacotado com o [Capacitor](https://capacitorjs.com)).

## Onde ficam os dados

- **No navegador:** no `localStorage` do próprio navegador.
- **No app Android:** no armazenamento nativo do aparelho (plugin Preferences), que entra no **backup automático do Google** e é restaurado ao instalar o app num celular novo com a mesma conta. Na primeira abertura do app, o que estiver no `localStorage` é copiado para lá.
- **Backup manual:** Configurações → Backup → Exportar. No app, abre o menu de compartilhar do Android (Drive, WhatsApp, e-mail…).

## Estrutura

| Caminho | O que é |
|---|---|
| `index.html` | O app inteiro (HTML, CSS e JS) |
| `assets/` | Fontes e Chart.js locais, para funcionar sem internet |
| `scripts/build-www.mjs` | Monta a pasta `www/` usada pelo APK |
| `capacitor.config.json` | Nome, identificador e configurações do app Android |
| `android/` | Projeto Android gerado pelo Capacitor |
| `resources/` | Imagens de origem do ícone e da tela de abertura |

## Gerar o app Android

Requer Node.js 24+, JDK 21 e o Android SDK (ou o Android Studio).

```bash
npm ci
npm run sync          # monta www/ e copia para o projeto Android
cd android && ./gradlew assembleDebug
```

O APK sai em `android/app/build/outputs/apk/debug/app-debug.apk`.

Para trocar o ícone ou a abertura, edite as imagens em `resources/` e rode `npm run assets`.
