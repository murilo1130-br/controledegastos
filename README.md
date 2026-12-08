# Minhas Finanças — controle de gastos

App de controle de gastos pessoal. O mesmo código vira **site** e **app Android** ([Capacitor](https://capacitorjs.com)). O build gera um **único arquivo** (`dist/index.html`, ~540 KB) com tudo dentro: fontes, imagens, gráficos. Ele funciona sem internet e até aberto direto do disco.

## Onde ficam os dados

- **No navegador:** no `localStorage` do próprio navegador.
- **No app Android:** no armazenamento nativo do aparelho (plugin Preferences). Ele entra no **backup automático do Google** e volta ao instalar o app num celular novo com a mesma conta. Na primeira abertura do app, o que estiver no `localStorage` é copiado para lá.
- **Backup manual:** Configurações → Backup → Exportar. No app, abre o menu de compartilhar do Android (Drive, WhatsApp, e-mail…). Importar valida o arquivo e pede confirmação antes de substituir.

## Estrutura

| Caminho | O que é |
|---|---|
| `index.html` | Estrutura da página (entrada do Vite) |
| `src/main.js` | Liga tudo: ações dos botões, desenho da tela, botão voltar do Android |
| `src/store.js` | Estado do app e as operações sobre ele (lançar, excluir, orçamento…) |
| `src/config.js` | Categorias padrão, cores, limites e faixas do mascote |
| `src/lib/` | Lógica pura, sem tela: contas em centavos, datas, humor do mascote, validação de backup, armazenamento |
| `src/ui/` | Desenho de cada parte da tela: resumo, gráficos, mascote, janelas, formulários |
| `src/styles/` | CSS dividido por área; as cores ficam em `tokens.css` |
| `src/assets/` | Fontes, imagens do mascote e o fundo aurora (`bg/aurora.webp` e a versão paisagem) |
| `tests/unit/` | Testes da lógica (Vitest) |
| `tests/e2e/` | Testes de ponta a ponta (Playwright) |
| `docs/QA.md` | Relatório da auditoria de qualidade |
| `scripts/csp-hash.mjs` | Depois do build, troca a CSP por hashes dos scripts (sem `unsafe-inline`) |
| `android/` | Projeto Android gerado pelo Capacitor |
| `resources/` | Imagens de origem do ícone e da tela de abertura |

## Comandos

Requer Node.js 24+.

```bash
npm ci
npm run dev          # servidor local com recarga automática
npm run build        # gera dist/index.html
npm run check        # lint + testes unitários + build + testes de ponta a ponta
```

Os testes de ponta a ponta usam o Chromium do Playwright. Na primeira vez, rode `npx playwright install chromium`.

## App Android

O APK é gerado pelo GitHub Actions a cada push (aba **Actions** → **APK Android** → **Artifacts**).

Para que cada versão instale **por cima** da anterior sem perder dados, o APK precisa sair sempre com a mesma assinatura. Cadastre uma vez em **Settings → Secrets and variables → Actions → New repository secret**:

| Segredo | Conteúdo |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | O arquivo `.keystore` convertido em base64 |
| `ANDROID_KEYSTORE_PASSWORD` | Senha do keystore |
| `ANDROID_KEY_ALIAS` | Apelido da chave |
| `ANDROID_KEY_PASSWORD` | Senha da chave |

Sem eles, sai um APK de teste (assinatura de depuração). **Guarde o keystore e as senhas fora do repositório:** sem eles, não dá para publicar atualizações do app.

Para gerar localmente (requer JDK 21 e o Android SDK):

```bash
npm run sync
cd android && ./gradlew assembleDebug
```

Para trocar o ícone ou a abertura, edite as imagens em `resources/` e rode `npm run assets`.

## Site (GitHub Pages)

O workflow **Site (GitHub Pages)** publica `dist/` a cada push na `main`. Configure uma vez: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Qualidade

O workflow **Qualidade** roda lint, testes unitários (cobertura mínima de 90%), build e os testes de ponta a ponta. Os testes cobrem fluxos, acessibilidade (WCAG 2.1 AA), telas de 320 a 1920 px (inclusive textos sobrepostos), segurança, uso offline, Android (ponte simulada) e desempenho com 5.000 lançamentos. Detalhes e achados em [`docs/QA.md`](docs/QA.md).
