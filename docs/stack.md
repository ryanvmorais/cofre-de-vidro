# A stack, e o porquê

Cada tecnologia que sustenta o Cofre de Vidro: o que faz, por que foi escolhida no lugar da alternativa e os poucos conceitos que valem estudar primeiro.

Este mapa não é exaustivo: o grafo completo de versões está no `pnpm-lock.yaml`, e o raciocínio completo de cada decisão está nos ADRs das [specs](../specs/). Ele cobre o que existe hoje no repositório: a fundação, com o portão de qualidade, as guardas do navegador, o CI e a cadeia de suprimentos. O site em si ainda não tem página.

O projeto é JavaScript sem build, mais ferramentas que rodam só na máquina de quem desenvolve:

```text
public/ (módulos ES, HTML e CSS)  ──►  o navegador carrega como está
        ▲
        │ os mesmos módulos
test/*.test.js (node:test, Node 26)
        ▲
        │ conferidos por
Prettier · ESLint (com as guardas do navegador) · tsc (JSDoc)
        │
        ▼
pre-commit local · job `qualidade` do CI · hook `Stop` do Claude Code
```

---

## Linguagem e módulos

### JavaScript (ES2024, módulos nativos)

O código do projeto. O que vai ao navegador são módulos ES (`import`/`export`), carregados por `<script type="module">`, sem empacotador. O `"type": "module"` do `package.json` faz o Node ler os mesmos arquivos do mesmo jeito nos testes.

**Por que este:** o site é pequeno, e quem estuda pode abrir o código-fonte no navegador e ler exatamente o arquivo do repositório. Alternativas descartadas: Vite ou outro empacotador, e TypeScript compilado. Trade-off: sem tree-shaking nem minificação, cada módulo é uma requisição.

**Estudar:** `import`/`export` e módulos ES no navegador (`<script type="module">`), imports relativos com extensão `.js`, `textContent` contra `innerHTML`.

**Docs:** [MDN: módulos JavaScript](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Guide/Modules).

### JSDoc com `// @ts-check` e TypeScript como verificador

Os tipos vivem em comentários JSDoc (`@param {string}`, `@returns`, `@typedef`) dentro dos próprios `.js`. O `tsc --noEmit` lê os comentários e confere o código em modo `strict`; nada é compilado, e o que vai ao navegador é o arquivo que está no repositório. O `tsconfig.json` liga `noUncheckedIndexedAccess`, que obriga a tratar o `undefined` de um índice fora do limite, e `types: ["node"]`, sem o qual o `tsc` não enxerga `node:test` nem `node:assert`.

**Por que este:** dá a verificação de tipos do TypeScript sem o passo de build. Alternativas descartadas: nenhuma verificação de tipos, e arquivos `.ts`, que o navegador não executa sem transpilar. Trade-off: JSDoc é mais verboso que a anotação em `.ts`.

**Estudar:** `@typedef` e `@param` com tipos de união, `// @ts-check`, `strict` e `noUncheckedIndexedAccess`.

**Docs:** [TypeScript: JSDoc Reference](https://www.typescriptlang.org/docs/handbook/jsdoc-supported-types.html).

---

## Ferramentas de desenvolvimento

### Node 26 e `node:test`

O Node só roda as ferramentas e os testes; ele não está no site. O executor nativo (`node --test`) acha os arquivos `test/*.test.js` e roda sem instalar nada; `--experimental-test-coverage` dá a cobertura. O `engines` do `package.json` pede Node 26 ou mais novo, e o CI usa a mesma versão.

**Por que este:** vem com o Node, não acrescenta dependência e roda os módulos ES sem configuração. Alternativas descartadas: Vitest e Jest, que trariam uma árvore grande de dependências. Trade-off: menos recursos de relatório e de mock.

**Estudar:** `describe`/`it`, `node:assert/strict`, tabelas de casos (um array de pares entrada/saída percorrido num laço).

**Docs:** [Node.js: test runner](https://nodejs.org/api/test.html).

### pnpm 12

O gerenciador de pacotes. A versão fica no campo `packageManager` do `package.json`, e o CI a lê de lá. A configuração mora em `pnpm-workspace.yaml`: `minimumReleaseAge` de uma semana, a mesma espera do Dependabot. Todas as dependências são de desenvolvimento; nenhuma vai ao navegador.

**Por que este:** lockfile estrito e o `minimumReleaseAge`, que dá ao `pnpm install` a mesma espera de uma semana do Dependabot: uma versão recém-publicada pode estar quebrada ou comprometida no dia em que sai.

**Estudar:** `pnpm install --frozen-lockfile` (o que o CI roda), `pnpm audit`, `minimumReleaseAge`.

**Docs:** [pnpm](https://pnpm.io/pt/).

### ESLint 10 e as guardas do navegador

Encontra erro de lógica no código (variável não definida, `==` no lugar de `===`, `var`). A configuração em `eslint.config.mjs` separa os globais do navegador (`public/`) dos do Node (o resto). Em `public/`, ela traz as guardas do navegador, feitas só com regras do próprio ESLint: `no-restricted-properties`, `no-restricted-globals` e `no-restricted-syntax` recusam montar HTML a partir de texto e abrir qualquer conexão de rede, e `no-eval`, `no-new-func` e `no-implied-eval` recusam executar código montado de texto. `Worker` fica permitido. `test/guardas-lint.test.js` confere cada regra pela API do ESLint.

**Por que este:** é o linter padrão do ecossistema, e as regras do núcleo falham no pre-commit, antes da revisão, sem acrescentar dependência. Alternativa descartada: um plugin de segurança de terceiros. Trade-off: o lint pega o uso direto, não o disfarçado (uma propriedade montada por texto); no navegador, quem barra o resto é a política de segurança de conteúdo (CSP).

**Estudar:** configuração flat (`eslint.config.mjs`), `globals`, `no-restricted-properties`, `no-restricted-globals` com `checkGlobalObject`, seletores AST no `no-restricted-syntax`.

**Docs:** [ESLint](https://eslint.org/docs/latest/).

### Prettier 3

Formata JavaScript, JSON, YAML e Markdown. O `pnpm format:check` falha se algum arquivo estiver fora do padrão e o `pnpm format` corrige.

**Por que este:** acaba com a discussão de estilo e deixa o diff do PR só com mudança de verdade.

**Estudar:** `.prettierrc.json`, `.prettierignore`, a diferença entre `--check` e `--write`.

**Docs:** [Prettier](https://prettier.io/docs/).

---

## Automação e segurança

### GitHub Actions

O CI tem o job `qualidade` (Prettier, ESLint, `tsc` e testes: a mesma sequência do pre-commit) e o job `seguranca` (`pnpm audit --audit-level high`: só severidade alta ou crítica reprova). Toda `uses:` é fixada por SHA de commit, com a versão no comentário, e o runner é `ubuntu-26.04`, nunca `ubuntu-latest`. Os dois jobs são checks exigidos para o merge na `main`.

**Por que este:** é grátis em repositório público e fica ao lado do código. Fixar por SHA impede que uma tag movida troque o código que roda no CI sem ninguém ver.

**Estudar:** `on: pull_request`, `permissions: contents: read`, `persist-credentials: false`, pin por SHA.

**Docs:** [GitHub Actions](https://docs.github.com/pt/actions).

### CodeQL e `dependency-review`

O CodeQL analisa o JavaScript e os próprios workflows em busca de padrões de vulnerabilidade, em todo PR e uma vez por semana. O `dependency-review` avisa no PR quando uma dependência nova traz vulnerabilidade conhecida de severidade alta ou crítica. Os dois informam e não são checks exigidos.

**Por que estes:** são as ferramentas de segurança do próprio GitHub, grátis em repositório público, e o resultado aparece no PR e na aba Security sem serviço externo. Ficam fora dos checks exigidos porque um alerta novo travaria até o PR que o conserta.

**Estudar:** a aba Security do GitHub, o que é um alerta de code scanning.

**Docs:** [CodeQL e code scanning](https://docs.github.com/pt/code-security/code-scanning).

### Dependabot

Abre um PR por semana (domingo, 09:00, horário de Brasília) para as dependências de desenvolvimento e outro para as Actions, com as atualizações minor e patch agrupadas. Versão nova espera sete dias antes de ser proposta; major vem em PR separado.

**Por que este:** os SHAs fixados das Actions envelhecem sozinhos; sem o Dependabot ninguém os atualiza. A espera dá tempo de uma versão quebrada ou comprometida ser retirada.

**Estudar:** `groups`, `cooldown`, a diferença entre atualização de versão e de segurança.

**Docs:** [Dependabot](https://docs.github.com/pt/code-security/dependabot).

---

## Peças menores

| Peça             | Para quê                                                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@eslint/js`     | Preset `recommended` do ESLint.                                                                                                                         |
| `globals`        | Lista dos globais do navegador e do Node para o `no-undef`.                                                                                             |
| `@types/node`    | Tipos do Node para o `tsc` entender `node:test` e `node:assert`.                                                                                        |
| `.githooks/`     | Hook de pre-commit versionado: o mesmo portão do CI. Ativa com `git config core.hooksPath .githooks`.                                                   |
| `.claude/`       | Hooks do Claude Code: formatam o arquivo editado, bloqueiam a edição manual do `pnpm-lock.yaml` e rodam ESLint e `tsc` no fim do turno.                 |
| `.gitattributes` | Fim de linha `LF` em todo arquivo de texto, no Windows e no Linux.                                                                                      |
| `docs/images/`   | O logo oficial em SVG (o ícone de 36 × 36 com o quadrado de fundo, conferido por `test/logo.test.js`) e a imagem de social preview feita a partir dele. |

---

## O que deliberadamente não está na stack

- **Empacotador (Vite, esbuild, webpack):** o site carrega os módulos como estão, e quem estuda lê no navegador o mesmo arquivo do repositório.
- **Framework de interface (React, Vue, Svelte):** exigiria build e peso que o projeto não tem.
- **Plugin de segurança para o ESLint:** as guardas do navegador cabem nas regras do núcleo, sem dependência a mais.
- **Vitest e Jest:** o `node:test` cobre os testes sem dependência.
- **OpenSSF Scorecard:** num site sem release, parte da nota não se aplica, e o ganho não paga o workflow.
- **CDN de terceiros:** nada do site vem de outro servidor; a guarda de rede do lint recusa o `import` de endereço externo.
