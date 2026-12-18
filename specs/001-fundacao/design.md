---
feature: Fundação, com site sem build, guardas do navegador, portão de qualidade, CI e marca
status: em andamento
date: 2026-12-18
related:
  - 001-fundacao/requirements.md
  - 001-fundacao/tasks.md
origin: concepção
---

# 001 — Fundação — Design

## Visão geral da abordagem

O repositório é um site estático em JavaScript puro: o navegador carrega os módulos ES de `public/` como estão, sem build. Node e pnpm existem só para as ferramentas de desenvolvimento (Prettier, ESLint, `tsc` e `node --test`), declaradas como `devDependencies`. A sequência de qualidade vive nos scripts do `package.json`; o hook de pre-commit, o CI e os hooks do assistente de código chamam esses scripts, e por isso os três concordam.

As guardas do navegador são regras do próprio ESLint, sem plugin, aplicadas a `public/**`: uma recusa HTML montado a partir de texto, outra recusa qualquer saída de rede. Cada regra é testada pela API do ESLint contra a configuração real. Nesta spec `public/` ainda não tem arquivo; as regras valem para o que entrar lá. A marca é o ícone do cofre, com o quadrado de fundo, guardado por teste; a imagem de social preview é feita dele.

## Layout de módulos / componentes

```text
.claude/
  settings.json                 hooks do assistente de código
  hooks/
    ferramentas.mjs             utilitários comuns aos hooks
    formatar.mjs                PostToolUse: Prettier no arquivo editado
    proteger-gerados.mjs        PreToolUse: recusa editar o pnpm-lock.yaml
    validar.mjs                 Stop: ESLint e tsc quando há .js ou .mjs alterado
.githooks/pre-commit            o portão, na ordem do RF-01
.github/
  dependabot.yml
  pull_request_template.md
  workflows/
    ci.yml                      jobs qualidade e seguranca
    codeql.yml
    dependency-review.yml
docs/
  images/
    cofre-de-vidro-seguranca-de-senhas-logo.svg
    cofre-de-vidro-seguranca-de-senhas-social-preview.png
  stack.md
specs/
  README.md
  001-fundacao/
test/
  guardas-lint.test.js
  impessoalidade.test.js
  logo.test.js
.gitattributes  .gitignore  .prettierignore  .prettierrc.json
eslint.config.mjs  package.json  pnpm-lock.yaml  pnpm-workspace.yaml  tsconfig.json
CLAUDE.md  CODE_OF_CONDUCT.md  CONTRIBUTING.md  LICENSE  README.md  README.en.md  SECURITY.md
```

## Modelo de dados

Não há dado de domínio nesta spec. Os valores fixos que outras peças conferem são:

| Valor                                                                                                   | Onde mora                                    | Quem confere                  |
| ------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ----------------------------- |
| Paleta do ícone: `#0b4a4b`, `#2fb5a0`, `#d8f3ec`, `#ffffff`, `#e8eeee`, `#66757a`, `#2b3a3c`, `#aab6b7` | o SVG oficial                                | `test/logo.test.js`           |
| `viewBox="0 0 36 36"`                                                                                   | o SVG oficial                                | `test/logo.test.js`           |
| Nomes dos checks exigidos: `qualidade` e `seguranca`                                                    | `ci.yml`                                     | o ruleset `proteger-main`     |
| `minimumReleaseAge: 10080` (7 dias, em minutos)                                                         | `pnpm-workspace.yaml`                        | o pnpm                        |
| Node `>=26` e `pnpm@12.29.0`                                                                            | `package.json` (`engines`, `packageManager`) | o pnpm e o `setup-node` do CI |

## Componentes

### Portão de qualidade (`package.json`, `.githooks/pre-commit`, job `qualidade`)

Os scripts `format:check`, `lint`, `typecheck` e `test` formam o portão. O hook roda os quatro nessa ordem com `set -e`, e o job `qualidade` faz o mesmo depois de `pnpm install --frozen-lockfile`. O script `format` grava a formatação e fica fora do portão.

### Guardas do navegador (`eslint.config.mjs`)

Um bloco `files: ["public/**/*.js"]`, com `globals.browser`, ativa as regras abaixo, todas do núcleo do ESLint:

- **HTML a partir de texto** (RF-03): `no-restricted-properties` para `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` e `document.writeln`.
- **Rede** (RF-04): `no-restricted-globals` para `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `WebTransport` e `RTCPeerConnection`; `no-restricted-properties` para `navigator.sendBeacon` e para `fetch` chamado por `window`, `self` ou `globalThis`; `no-restricted-syntax` para `import` e `import()` cuja origem começa com `http:`, `https:` ou `//`, e para `importScripts` com esse tipo de argumento.
- **Código montado de texto**: `no-eval`, `no-new-func` e `no-implied-eval`.

A mensagem de cada regra diz o que usar no lugar (`textContent` e `createElement`) ou por que a rede é recusada. `Worker`, links de navegação e `import` relativo continuam permitidos. Fora de `public/**` (testes, hooks, configuração) as regras não se aplicam, e esses arquivos usam `globals.node`.

### Cadeia de suprimentos (`pnpm-workspace.yaml`, `dependabot.yml`, workflows)

O `pnpm-workspace.yaml` traz `minimumReleaseAge: 10080`; um aviso do `pnpm audit` aceito de propósito entra em `auditConfig.ignoreGhsas`, com o motivo e a condição de saída comentados, e só para dependência de desenvolvimento. O Dependabot cobre `npm` e `github-actions` no diretório raiz, aos domingos às 09:00 (`America/Sao_Paulo`), com `cooldown` de 7 dias, minor e patch agrupados por ecossistema e os prefixos `chore(deps)`, `chore(deps-dev)` e `chore(ci)`. O job `seguranca` roda `pnpm audit --audit-level high`. O `codeql.yml` analisa `javascript-typescript` e `actions` com `build-mode: none`, em push e PR na `main` e numa agenda semanal. O `dependency-review.yml` roda em PR com `fail-on-severity: high`.

Todos os workflows usam `ubuntu-26.04`, `permissions: contents: read` no topo (o CodeQL acrescenta `security-events: write` no job) e `uses:` fixado por SHA com a versão em comentário, respeitando a espera de 7 dias.

### Proteção da `main` (configuração do repositório)

O ruleset `proteger-main`, com alvo na branch padrão, exige PR com 0 aprovações, histórico linear e os checks `qualidade` e `seguranca`, e bloqueia deleção e force-push. As configurações do repositório deixam só o squash ligado e apagam a branch depois do merge.

### Marca (`docs/images/`)

O SVG oficial é o ícone de 36 × 36, o mesmo que a página vai usar como favicon: o quadrado `#0b4a4b` com cantos de raio 8, o cofre de vidro translúcido com borda clara, o reflexo, a folha de papel com três linhas, o disco de três hastes e os dois pés. Leva `role="img"`, `aria-label="Cofre de Vidro"` e `<title>Cofre de Vidro</title>`. O título dos dois READMEs o mostra com `width="30"` e `align="absmiddle"`. A imagem de social preview, de 1280 × 640 px, é uma captura feita com o Chrome headless de uma composição com o ícone e o nome do projeto.

### Hooks do assistente de código (`.claude/`)

O `settings.json` liga três eventos aos scripts de `.claude/hooks/`: `PreToolUse` (`Edit|Write`) recusa com código 2 a edição do `pnpm-lock.yaml`; `PostToolUse` (`Edit|Write`) roda `prettier --write --ignore-unknown` no arquivo editado, se `node_modules` existe, e sempre sai com 0; `Stop` roda ESLint e `tsc --noEmit` quando há `.js` ou `.mjs` alterado e só avisa se o evento já veio de um Stop anterior. Os scripts chamam os binários de `node_modules` com `node`, sem `pnpm exec`.

### Documentação

`README.md` (português) e `README.en.md` (inglês) com as mesmas seções, na mesma ordem, e a linha de idioma logo abaixo do título. `CONTRIBUTING.md` traz o portão e a ativação do hook; `SECURITY.md`, o relato privado de vulnerabilidade do GitHub; `CODE_OF_CONDUCT.md`, o Contributor Covenant; `docs/stack.md`, o mapa de cada tecnologia; `CLAUDE.md`, o projeto e os comandos para o assistente de código; `specs/README.md`, as convenções e o roadmap.

## Interfaces

| Interface            | Contrato                                                                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check`  | `prettier --check .`; sai com 0 quando tudo está formatado                                                                        |
| `pnpm format`        | `prettier --write .`                                                                                                              |
| `pnpm lint`          | `eslint`; sai com 0 sem erro nem aviso                                                                                            |
| `pnpm typecheck`     | `tsc --noEmit`                                                                                                                    |
| `pnpm test`          | `node --test` sobre `test/**/*.test.js`                                                                                           |
| `pnpm test:coverage` | `node --test --experimental-test-coverage`                                                                                        |
| Checks do PR         | `qualidade` e `seguranca` (exigidos); `Analyze (javascript-typescript)`, `Analyze (actions)` e `dependency-review` (informativos) |

O `tsconfig.json` usa `target` e `lib` ES2024 mais DOM, `module: NodeNext`, `allowJs`, `checkJs`, `noEmit`, `strict`, `noUncheckedIndexedAccess` e `skipLibCheck`, e inclui `public/js`, `test`, `eslint.config.mjs` e `.claude/hooks`. O Prettier usa `printWidth: 100`, `trailingComma: "all"` e aspas duplas, e ignora `node_modules`, `pnpm-lock.yaml` e `coverage`.

## ADRs

### ADR-1 — JavaScript puro com módulos ES, sem build

**Decisão.** O código do navegador é `.js` em `public/js/`, carregado por `<script type="module">`, sem bundler nem transpilador.
**Alternativas.** (a) Vite ou outro bundler; (b) TypeScript compilado.
**Porquê.** O site é pequeno, e quem estuda pode abrir o código-fonte no navegador e ler exatamente o arquivo do repositório.
**Trade-off.** Sem tree-shaking nem minificação; cada módulo é uma requisição.

### ADR-2 — TypeScript só como verificador de JSDoc

**Decisão.** `tsc --noEmit` com `allowJs` e `checkJs`, em `strict` e `noUncheckedIndexedAccess`; os tipos moram no JSDoc.
**Alternativas.** (a) Sem verificação de tipos; (b) arquivos `.ts` com build.
**Porquê.** Dá a verificação de tipos sem quebrar o ADR-1.
**Trade-off.** JSDoc é mais verboso que a anotação em `.ts`.

### ADR-3 — Um portão, declarado nos scripts, chamado por três consumidores

**Decisão.** A sequência vive nos scripts do `package.json`; o hook de pre-commit, o CI e o hook `Stop` do assistente chamam os scripts ou os mesmos binários.
**Alternativas.** Cada consumidor com a própria lista de comandos.
**Porquê.** Uma lista só não deixa o local e o CI divergirem.
**Trade-off.** Mudar o portão pede conferir os três consumidores no mesmo PR.

### ADR-4 — Testes com `node --test`

**Decisão.** O executor de testes é o do Node, com `node:assert/strict`.
**Alternativas.** (a) Vitest; (b) Jest.
**Porquê.** Vem com o Node, não acrescenta dependência e roda os módulos ES sem configuração.
**Trade-off.** Menos recursos de relatório e de mock que os executores de fora.

### ADR-5 — Guardas do navegador no lint, com regras do núcleo do ESLint

**Decisão.** HTML a partir de texto, rede e código montado de texto são recusados em `public/**` por `no-restricted-properties`, `no-restricted-globals`, `no-restricted-syntax`, `no-eval`, `no-new-func` e `no-implied-eval`. `Worker` fica permitido.
**Alternativas.** (a) Plugin de segurança de terceiros; (b) só revisão de código; (c) também proibir `Worker`.
**Porquê.** As regras do núcleo não acrescentam dependência e falham no pre-commit, antes da revisão. O `Worker` local é a forma de rodar um cálculo pesado sem travar a página e não manda nada para fora.
**Trade-off.** O lint pega o uso direto, não o disfarçado (uma propriedade montada por texto, por exemplo). A barreira que vale no navegador é a CSP, que fica fora desta spec.

### ADR-6 — CodeQL e `dependency-review` informam, não bloqueiam

**Decisão.** Só `qualidade` e `seguranca` são checks exigidos no ruleset.
**Alternativas.** Exigir também o CodeQL e o `dependency-review`.
**Porquê.** Um alerta novo, de uma regra nova ou de um CVE recém-publicado, travaria até o PR que o conserta.
**Trade-off.** Um alerta pode ser ignorado no merge; a aba de segurança o mantém à vista.

### ADR-7 — `pnpm audit` falha só a partir de `high`

**Decisão.** O job `seguranca` roda `pnpm audit --audit-level high`.
**Alternativas.** (a) O nível padrão, que falha em qualquer aviso; (b) `critical`.
**Porquê.** Todas as dependências são de desenvolvimento e nenhuma chega ao navegador. Um aviso `moderate` delas travaria PRs sem risco para quem usa o site.
**Trade-off.** Um aviso `moderate` passa sem bloquear; o Dependabot ainda o propõe.

### ADR-8 — Squash garantido pela configuração do repositório, não pelo ruleset

**Decisão.** Merge commit e rebase ficam desligados nas configurações do repositório; o ruleset exige PR e histórico linear.
**Alternativas.** Restringir os métodos de merge no próprio ruleset.
**Porquê.** A configuração do repositório é a que a interface de merge respeita em todo PR, e o histórico linear já recusa merge commit.
**Trade-off.** São dois lugares a manter coerentes.

### ADR-9 — Repositório público desde o primeiro commit

**Decisão.** O repositório nasce público, com `.gitignore` cobrindo `.env`, `.env.*`, `.wrangler/`, `node_modules/` e `coverage/`, e com os arquivos de comunidade e segurança no primeiro PR.
**Alternativas.** Nascer privado e abrir depois.
**Porquê.** Abrir depois exige uma revisão inteira do histórico e dos arquivos; nascer público põe as salvaguardas no lugar antes do primeiro push.
**Trade-off.** Nada do histórico se desfaz: o cuidado vem antes de cada push.

### ADR-10 — Logo oficial com o quadrado de fundo

**Decisão.** O logo oficial é o ícone de 36 × 36 com o quadrado `#0b4a4b`, o mesmo do favicon da página, e não a marca solta.
**Alternativas.** (a) A marca solta, sem fundo; (b) um quadrado só no título do README, com o logo oficial solto.
**Porquê.** O vidro translúcido e o papel branco somem sem fundo. Medido em 2026-12-18 (WCAG 1.4.11), sobre o fundo claro do GitHub (`#ffffff`) o papel fica em 1,0:1, o disco e a borda em 1,17:1 e o vidro em 1,58:1; sobre o escuro (`#0d1117`) as hastes ficam em 1,6:1 e o vidro em 2,7:1. Dentro do quadrado, cada parte se separa do fundo.
**Trade-off.** O quadrado sobre o tema escuro do GitHub fica em 1,89:1: a borda dele se distingue menos, mas o conteúdo continua legível.

## Impacto no código existente

Não há código existente: esta spec cria o repositório.

## Riscos

- **O teste de impessoalidade depende de `git ls-files`.** Num diretório sem `.git` (um arquivo baixado como zip) ele é pulado, com o motivo na saída. No CI e num clone há sempre `.git`, e o controle positivo do teste confere que a lista não veio vazia.
- **Uma regra de lint mal escrita pode recusar tudo ou nada.** Cada regra tem um caso que deve falhar e um que deve passar, e o teste confere o nome da regra que disparou.
- **Versão recém-publicada nas Actions.** O pin por SHA não tem espera automática; ao fixar ou atualizar uma Action, a versão escolhida tem pelo menos 7 dias.

## Estratégia de testes

Pontos de encaixe:

| Ponto                                                                            | O que pega                                                                                                                                                          | O que deixa passar                            |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| API `ESLint` com `lintText`, a configuração real e um `filePath` em `public/js/` | regra removida, enfraquecida ou aplicada à pasta errada; regra que recusa o código permitido                                                                        | uso disfarçado (ADR-5)                        |
| SVG oficial em `docs/images/` e a primeira linha dos dois READMEs                | elemento ou atributo inseguro, cor fora da paleta, `viewBox`, `role`, `aria-label` ou `<title>` ausentes, título do README apontando outro arquivo ou outro `width` | mudança de desenho que use só cores da paleta |
| Saída de `git ls-files` e o conteúdo de cada arquivo de texto                    | nome do mantenedor fora das exceções, comando de ferramenta pessoal, caminho de máquina, link de sessão de assistente, link para nota de memória                    | texto pessoal sem nenhum desses padrões       |

- **Tudo é teste de unidade**, sem rede nem relógio: os trechos de código e as entradas são escritos no próprio teste.
- **Controle positivo de cada teste negativo:**
  - as guardas de lint confirmam que o trecho permitido passa sem mensagem, e que o trecho recusado dispara a regra esperada (pelo `ruleId`), não outra;
  - o teste de impessoalidade confirma que a lista de arquivos contém o `README.md` e que cada padrão casa com um exemplo escrito no próprio teste;
  - o teste do logo confirma que o arquivo existe e tem pelo menos um elemento de desenho antes de conferir o que falta nele.
- **Visto falhando:** cada guarda é sabotada uma vez antes de entrar, retirando a regra do `eslint.config.mjs`, trocando uma cor do SVG e pondo um padrão proibido num arquivo versionado temporário. O PR registra a sabotagem e o resultado.

## Desvios

1. **`tsconfig.json` com `types: ["node"]`** (ADR-2, seção Interfaces): desde o TypeScript 6 a lista de tipos globais começa vazia, e sem essa opção o `tsc` não enxerga `node:test` nem `node:assert`. Não muda o que o portão confere.
2. **`.gitignore` com mais entradas que a lista do RNF-06**: além de `.env`, `.env.*`, `.wrangler/`, `node_modules/` e `coverage/`, os caches do ESLint e do `tsc`, o `.dev.vars` do Wrangler e as pastas de editor e de sistema operacional. Só acrescenta.
3. **Teste de impessoalidade mais largo que o RF-11** (RF-11): o comando de skill pessoal é procurado em todo arquivo versionado, não só no `CLAUDE.md` e nas specs; o link de sessão cobre Artifact, conversa, compartilhamento e sessão do claude.ai. No `package.json`, o nome só passa na linha do `author`.
4. **`fetch` por `window`, `self` ou `globalThis` no `no-restricted-globals`** (ADR-5, RF-04): em vez de três entradas no `no-restricted-properties`, a opção `checkGlobalObject` do `no-restricted-globals` (ESLint 10) recusa o acesso pelo objeto global, e isso vale para os seis globais de rede, não só para o `fetch`. A regra que dispara para `window.fetch` passa a ser `no-restricted-globals`.
5. **Origem externa também no reexport e em qualquer caixa** (ADR-5, RF-04): o `no-restricted-syntax` recusa ainda `export * from` e `export { … } from` com URL externa, que baixam o módulo como o `import`, e o esquema é conferido sem diferenciar maiúsculas (`HTTPS:`), como o navegador aceita. Só acrescenta.
6. **`test/hooks.test.js`** (RF-12): a Etapa 3 pedia só a conferência à mão; o teste roda os scripts de `.claude/hooks/` como o assistente roda, com o evento pelo stdin, e confere que cada comando do `settings.json` parte de `$CLAUDE_PROJECT_DIR` e aponta para um script que existe, que o `proteger-gerados` recusa o `pnpm-lock.yaml` da raiz (também em maiúsculas) e deixa passar nomes parecidos, o mesmo nome fora do projeto e o evento malformado, e que o `formatar` formata o arquivo do projeto e deixa o de fora como está. Só acrescenta.
7. **Logo conferido por lista de permitidos** (RF-09): em vez de procurar só `script`, `foreignObject` e `style`, o teste aceita apenas elementos de desenho (`svg`, `title`, `desc`, `g`, `defs`, as formas, os gradientes e `stop`), o que recusa também `image` e `use`; recusa o atributo `style` além do elemento; e a referência de fora cobre `href`, `xlink:href`, `src`, `url(…)` e `@import`, aceitando só `#id` do próprio arquivo. Cada detector tem um controle positivo escrito no teste. Só acrescenta.
8. **Linha de idioma conferida junto com o título** (RF-10, RF-09): além da primeira linha, o `test/logo.test.js` confere que a terceira linha de cada README é a troca de idioma, com o idioma atual em negrito e o link para o outro arquivo, e que a segunda fica em branco. Só acrescenta.

## Notas de implementação

- **Etapa 1 (2026-12-18).** O `pnpm add -D` resolveu `eslint` 10.16.0, e não a 10.17.0 da escolha de stack: a 10.17.0 ainda não tinha os 7 dias do `minimumReleaseAge`, que funcionou como esperado. As outras: `@eslint/js` 10.0.1, `globals` 17.15.0, `prettier` 3.10.2, `typescript` 7.0.2 e `@types/node` 26.6.12.
- O Prettier reformatou o `README.md` gerado pelo GitHub (linha em branco abaixo do título) e as tabelas deste arquivo (alinhamento), sem mudar texto.
- **Sabotagens do `test/impessoalidade.test.js`**, cada uma vista vermelha e desfeita a partir de uma cópia: um arquivo versionado temporário com uma linha por padrão (os cinco detectores acusaram, com arquivo, linha e trecho); o nome trocado no `NOME`; o `README.md` posto entre as exceções do nome; o comando da spec retirado da lista de comandos; a pasta de orientações retirada do caminho da máquina; `chat` retirado do link de sessão; `memory/` trocado no detector de memória; e o `README.md` retirado da lista do git. Sem `.git` (cópia do teste numa pasta solta), os dois testes que leem o repositório foram pulados com o motivo e os outros 22 passaram.
- **Etapa 2 (2026-12-18).** O `importScripts` só existe em worker clássico e não está em `globals.browser`; os trechos de teste que o usam o declaram com `/* global importScripts */`.
- **Sabotagens do `test/guardas-lint.test.js`**, cada uma sobre uma cópia do `eslint.config.mjs`, restaurada no fim (falhas entre os 34 testes): `no-restricted-properties` desligada, 6 (os cinco de HTML e o `sendBeacon`); `no-restricted-globals` desligada, 10 (os nove de rede e o controle do escopo); `no-restricted-syntax` desligada, 7; `no-eval`, `no-new-func` e `no-implied-eval` retiradas, 1 cada; o bloco apontado para outra pasta, 29 (a pré-condição acusa o arquivo ignorado); `checkGlobalObject` falso, 3; a regex de URL sem a flag `i`, 1; a regex trocada por uma que casa tudo, 3 (os permitidos relativos); `Worker` posto na lista de globais, 1; a mensagem de HTML sem a dica, 5.
- **Etapa 3 (2026-12-18).** Conferência com os hooks ligados na própria sessão do assistente: a edição de uma linha do `pnpm-lock.yaml` foi recusada pelo `PreToolUse` com a orientação do pnpm; um `.mjs` gravado sem formatação em `test/` saiu formatado pelo `PostToolUse`; o `validar.mjs`, chamado com o evento de `Stop`, apontou o `no-unused-vars` desse arquivo e saiu com 2, com `stop_hook_active` só avisou e saiu com 0, e com o arquivo apagado saiu com 0 sem mensagem.
- **Sabotagens do `test/hooks.test.js`**, cada uma sobre o arquivo real, restaurado no fim (falhas entre os 24 testes): o `proteger-gerados` saindo com 0, 2; sem o `toLowerCase`, 1 (as maiúsculas); casando por `endsWith`, 2 (os nomes parecidos); o `relativoAoProjeto` com `startsWith("..")` sem o separador, 1 (a pasta `..rascunho`); aceitando caminho relativo, 1; o `formatar` sem conferir se o arquivo é do projeto, 1; sem o `--write`, 1; um comando do `settings.json` com caminho relativo, 1.
- **Etapa 4 (2026-12-18).** O SVG oficial é o mesmo arquivo, byte a byte, que a página vai usar como favicon. A imagem de social preview foi capturada pelo Chrome headless numa janela de 1280 × 640: PNG de 1280 × 640, 522 KB. Na composição, o ícone aparece sem o quadrado, sobre o fundo verde da própria imagem; o desenho é o mesmo do logo oficial.
- **Sabotagens do `test/logo.test.js`**, rodadas pelo script de sabotagem dirigida, uma por vez sobre o arquivo real e restauradas byte a byte (falhas entre os 11 testes): uma cor do SVG trocada (`#aab6b7` por `#ab6b7b`), 1; um comentário antes do `<svg>`, 3; o `viewBox` de 32, 1; sem `role`, 1; `aria-label` encurtado, 1; `<title>` encurtado, 1; um `<script>`, 1; um `onload`, 1; um `<a href>` externo, 2; `script` posto entre os elementos permitidos, 1; a regex de evento sem a flag `i`, 1; o filtro de `href` aceitando tudo, 1; a cor sem o `toLowerCase`, 1; a regex de desenho que não casa nada, 1. Nenhum dos 11 testes ficou sem ser visto falhando.
- **Etapa 5 (2026-12-18).** Cada `uses:` dos workflows foi resolvido pela API do GitHub da tag ao commit (a tag anotada, desembrulhada): `actions/checkout` v7.0.1, `pnpm/action-setup` v6.1.1, `actions/setup-node` v7.2.0, `github/codeql-action` v4.39.6 e `actions/dependency-review-action` v5.0.1, todas publicadas há 7 dias ou mais. A v4.39.7 do CodeQL, de 14/12, ficou de fora pela espera do RNF-04; o Dependabot a propõe quando completar os 7 dias. O CodeQL do repositório está como `not-configured` na API (sem o "default setup"), o que deixa o `codeql.yml` como a única análise.
- **Etapa 6 (2026-12-18).** O `CODE_OF_CONDUCT.md` é o Contributor Covenant 3.0 com o canal de denúncia pelo relato privado do GitHub. O README descreve só o que existe: o status "em construção" e as duas garantias que o lint já impõe em `public/`. O apêndice do `LICENSE` gerado pelo GitHub trazia o modelo `Copyright [yyyy] [name of copyright owner]`, preenchido com o ano e o autor. O `CLAUDE.md` provisório da preparação do projeto, fora do controle de versão, foi substituído pelo definitivo.
- **Sabotagens do trecho novo do `test/logo.test.js`**, cada uma restaurada byte a byte (falhas entre os 16 testes do arquivo): `width="36"` no `README.en.md`, 1; o título do `README.md` apontando a imagem de social preview, 1; um emoji depois do nome, 1; a regex aceitando qualquer largura, 1; a regex sem a âncora final, 1; a regex aceitando `alt` vazio, 1; a regex aceitando qualquer `align`, 1; o `README.md` sem a linha de idioma, 1; o link do `README.en.md` trocado, 1; o `README.en.md` sem a linha em branco, 1. Depois da conferência de estilo, a linha de idioma do `README.en.md` passou a pôr o idioma atual primeiro (`**English** · [Português (Brasil)](README.md)`), e a forma antiga, posta de volta, derrubou 1. Tirar o `README.en.md` da lista `READMES` não derruba nada (é mudança do próprio teste); a linha de idioma, conferida por arquivo com nome escrito, prende os dois. O teste de impessoalidade, com um nome posto de propósito no `docs/stack.md`, no `CLAUDE.md`, no `specs/README.md` e no template de PR, falhou nos quatro.
