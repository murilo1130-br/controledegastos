# Relatório de QA — Minhas Finanças

Data: 08/12/2026 (2ª rodada) · Versão: 1.0.0 · Escopo: app web (arquivo único) e app Android (Capacitor 9)

## Resumo

| | |
|---|---|
| Achados | **27** (2 críticos, 4 altos, 13 médios, 8 baixos) |
| Corrigidos | **27** |
| Testes automatizados | **193**: 86 unitários + 107 de ponta a ponta, todos passando |
| Cobertura da lógica | 99,7% das linhas, 92% dos desvios (mínimo exigido: 90% / 85%) |
| Dependências | `npm audit`: 0 vulnerabilidades |

Os testes rodam a cada push (workflow **Qualidade**). O APK só é gerado se lint e testes unitários passarem.

## Como foi testado

| Tipo | Ferramenta | Arquivos | O que cobre |
|---|---|---|---|
| Unitário | Vitest | `tests/unit/` | Cálculos (centavos, totais, limites, humor do mascote), datas, formatação pt-BR, validação de backup, armazenamento com e sem Android |
| Funcional E2E | Playwright | `transactions`, `mascot-settings`, `backup`, `charts`, `navigation`, `intro` | Fluxos completos como o usuário faz: lançar, editar, filtrar, excluir e desfazer, orçamento, limites, categorias, exportar e importar, comparativo por meses, semanas e dias da semana |
| Acessibilidade | axe-core (WCAG 2.1 A/AA) | `a11y.spec.js` | As 4 telas principais; zoom; teclado e foco (em `navigation`) |
| Responsivo | Playwright | `responsive.spec.js` | 6 larguras de 320 a 1920 px, sem rolagem lateral, janelas dentro da tela, menu inferior e lateral; **detector de textos sobrepostos** em 320, 360 e 412 px; prints anexados ao relatório |
| Segurança | Playwright | `security-offline.spec.js` | Injeção de código por descrição, categoria, limite e id; CSP bloqueia script injetado |
| Offline | Playwright | `security-offline.spec.js` | Nenhuma requisição externa; o arquivo abre direto do disco (`file://`) sem internet |
| Android | Playwright + ponte simulada | `native.spec.js` | Migração do localStorage, armazenamento nativo prevalece e sobrevive à limpeza do WebView, botão voltar, exportar via compartilhar e cancelar |
| Desempenho | Playwright | `performance.spec.js` | Tamanho do arquivo, abertura e uso com 5.000 lançamentos |

Os testes de ponta a ponta rodam no build final (`dist/index.html`), com data fixa (08/12/2026), fuso de São Paulo e idioma pt-BR. Rodam em dois perfis: **celular** (Pixel 7, todos os testes) e **desktop** (1440×900: navegação, gráficos, responsivo e acessibilidade). Qualquer erro no console do navegador reprova o teste.

### Desempenho medido

| Medida | Resultado | Limite do teste |
|---|---|---|
| Tamanho do app (arquivo único) | 534 KB (277 KB comprimido; inclui os fundos e a abertura) | 600 KB / 280 KB |
| Abrir com 5.000 lançamentos | 235 ms | 2 s |
| Trocar de mês | 151 ms | 500 ms |
| Abrir a aba Gráficos | 177 ms | 1,5 s |
| Salvar um lançamento (com 5.000 existentes) | 55 ms | 150 ms |

Medido em máquina de desenvolvimento, sem limitar a CPU. Num celular de entrada, conte com 3 a 5 vezes mais.

## Achados

Severidade: **Crítica** (perda de dados ou app inutilizável), **Alta** (segurança ou bloqueio de uso), **Média** (erro visível ou barreira de acessibilidade), **Baixa** (acabamento).

| # | Severidade | Área | Achado | Status | Teste |
|---|---|---|---|---|---|
| 1 | Crítica | Android | **Regressão pega na modularização:** carregar um plugin do Capacitor como resultado de uma Promise faz o `await` esperar para sempre (o plugin é um Proxy que "parece" uma Promise). No aparelho, o app ficaria travado ao abrir. Não chegou a nenhum APK publicado. | Corrigido | `native.spec.js` |
| 2 | Crítica | Dados | Importar um backup substituía tudo sem validar nem confirmar. Um arquivo errado apagava os dados. | Corrigido: validação item a item, confirmação, aviso de itens ignorados, limite de 10 MB | `backup.spec.js`, `backup.test.js` |
| 3 | Alta | Segurança | Injeção de código: o id do lançamento ia para um `onclick` no HTML. Um backup adulterado podia executar script. | Corrigido: eventos por `data-action`, ids validados, CSP com hash e sem scripts inline | `security-offline.spec.js` |
| 4 | Alta | Acessibilidade | Zoom bloqueado (`user-scalable=no`), contra o WCAG 1.4.4. | Corrigido | `a11y.spec.js` |
| 5 | Alta | Dados | Excluir era imediato e sem volta. | Corrigido: aviso com "Desfazer" por 5 s | `transactions.spec.js` |
| 6 | Alta | Dados | Armazenamento cheio ou bloqueado: falha silenciosa, o usuário achava que tinha salvo. | Corrigido: aviso na tela | `store-storage.test.js` |
| 7 | Média | Cálculo | Limites e totais comparados em ponto flutuante (ex.: 0,1 + 0,2 ≠ 0,3). | Corrigido: contas em centavos | `finance.test.js` |
| 8 | Média | Dados | Datas impossíveis (31/02) eram aceitas. | Corrigido | `backup.test.js` |
| 9 | Média | Formulário | Sem categorias de um tipo, salvar falhava sem aviso. | Corrigido: aviso no formulário | `mascot-settings.spec.js` |
| 10 | Média | Acessibilidade | Contraste abaixo de 4,5:1: dias futuros do calendário (2,7:1), dia da semana nos lançamentos (3,8:1), botões ativos da aba Gráficos (4,0:1). | Corrigido: todos ≥ 4,7:1 | `a11y.spec.js` |
| 11 | Média | Acessibilidade | Janelas sem foco gerenciado: o Tab escapava para trás da janela e o foco não voltava ao fechar. | Corrigido | `navigation.spec.js` |
| 12 | Média | Acessibilidade | Gráficos sem alternativa em texto para leitor de tela. | Corrigido: cada gráfico descreve seus valores | `charts.spec.js` |
| 13 | Média | Acessibilidade | Botões de alternar sem estado anunciado; leitor de tela relia o cartão do mascote inteiro a cada mudança. | Corrigido: `aria-pressed`, `aria-current`, aviso só na frase | `navigation.spec.js` |
| 14 | Média | Desempenho | Chart.js inteiro (~200 KB) carregado na abertura, mesmo sem abrir os gráficos. | Corrigido: só as partes usadas, carregadas ao abrir a aba | `performance.spec.js` |
| 15 | Média | Dados | Ids feitos com `Date.now()` podiam se repetir em lançamentos rápidos. | Corrigido: `crypto.randomUUID()` | `format.test.js` |
| 16 | Baixa | Dados | Ids reparados na validação mudavam a cada abertura. | Corrigido: o reparo é gravado | `security-offline.spec.js` |
| 17 | Baixa | Layout | O botão "+" cobria o último lançamento da lista. | Corrigido | `responsive.spec.js` |
| 18 | Baixa | Layout | O aviso (toast) vazava da tela em celulares estreitos. | Corrigido | `responsive.spec.js` |
| 19 | Baixa | Texto | Porcentagens com ponto ("42.7%") em vez de vírgula. | Corrigido | `format.test.js` |
| 20 | Baixa | Texto | Título da aba diferente do nome do app. | Corrigido | — |
| 21 | Baixa | Dados | Categorias padrão eram gravadas na primeira abertura, então quem nunca as alterou não receberia categorias novas em atualizações. | Corrigido | `mascot-settings.spec.js` |
| 22 | Baixa | Dependências | `npm audit`: 1 vulnerabilidade alta no `tar`, usado só pelo `@capacitor/cli` para gerar o projeto. Não ia para o app. | Corrigido: `tar` forçado para 8.1.5 (`overrides`); extração de templates e `cap sync` conferidos | `npm audit` no CI |
| 23 | Média | Layout | No celular, o botão "+" flutuava sobre o conteúdo e cobria valores, o filtro da lista e os limites ao rolar. | Corrigido: o "+" agora fica no centro da barra inferior (no computador, no topo do menu lateral) | `responsive.spec.js` |
| 24 | Média | Layout | O cabeçalho fixo era semitransparente: o texto que rolava por baixo aparecia por trás dele. | Corrigido: cabeçalho e barra inferior opacos, com desfoque | — |
| 25 | Média | Layout | Em telas estreitas, o seletor Meses/Semanas espremia o título do Comparativo (subtítulo em até 4 linhas). | Corrigido: o seletor fica abaixo do título, em largura total | `responsive.spec.js` |
| 26 | Baixa | Layout | Em 320 px, os quadros "Dia mais caro" e "Dias sem gastar" do calendário quebravam o texto no meio do valor. | Corrigido: um embaixo do outro em telas estreitas | `responsive.spec.js` |
| 27 | Média | Cálculo | No calendário de um mês futuro, todos os dias contavam como "sem gastar" (ex.: 31 de 31), e o cartão não dizia qual mês estava mostrando. | Corrigido: mês futuro não conta dias sem gasto; o calendário mostra o mês, o total de despesas e setas para trocar de mês | `finance.test.js`, `transactions.spec.js` |

## Novidades desta rodada

- **Editar lançamento:** tocar num lançamento abre a janela já preenchida; dá para trocar valor, tipo, categoria, data e observação. O item mantém o mesmo id. Se a categoria tiver sido apagada, ela continua disponível na edição.
- **Calendário de outros meses:** o cartão mostra o mês e o total de despesas, com setas para ir e voltar (as setas mudam o mês do app inteiro, igual ao seletor do topo).
- **Comparativo por dia da semana:** terceiro modo do primeiro gráfico. Soma o mês selecionado de domingo a sábado; a dica de cada barra diz quantas vezes aquele dia aparece no mês.
- **Visual:** fundo **aurora** (arco de luz azul, brilho dourado e estrelas), com uma versão paisagem para telas largas; cartões **opacos**, contornos mais fortes e cores mais vivas. O contraste continua dentro do WCAG AA (verificado pelo axe).
- **Ícone novo (Aurora + moeda):** a imagem ocupa o ícone inteiro, sem a borda escura; mascote maior, fundo aurora com horizonte iluminado, estrelas e uma moeda dourada. A tela de abertura do Android usa o mesmo ícone e o mesmo fundo escuro da animação, para emendar sem salto.
- **Abertura animada (~1,5 s):** o arco de aurora se abre, o mascote pula, três moedas saltam e o nome do app aparece; depois a tela some e o conteúdo sobe. Não bloqueia toques (dá para usar o app durante a abertura), é ignorada por leitores de tela e não aparece para quem pediu movimento reduzido no sistema. Testada em `intro.spec.js`; nos demais testes ela é desligada para começarem com a tela pronta.

## Riscos que continuam

- **Teste em aparelho real.** O comportamento Android é testado com a ponte do Capacitor simulada, não num celular. Antes de cada versão, vale um teste manual rápido: instalar por cima da versão anterior, ver se os dados continuam, lançar, fechar e reabrir, usar o botão voltar e exportar o backup.
- **WebView muito antiga.** Em WebViews sem `DOCUMENT_START_SCRIPT`, o Capacitor injeta sua ponte como script inline, que a CSP bloquearia. Na prática não ocorre: o app exige ES2022 (WebView 94+), e todas essas versões têm o recurso.
- **Backup automático do Google.** Depende de o usuário ter o backup ligado no aparelho. Não dá para testar automaticamente; o backup manual (Exportar) é a garantia.

## Como rodar

```bash
npm run check        # tudo: lint, unitários com cobertura, build e ponta a ponta
npm run test         # só unitários (menos de 1 s)
npm run test:e2e     # só ponta a ponta (precisa de npm run build antes)
npx playwright show-report   # relatório com prints, depois de rodar os testes
```
