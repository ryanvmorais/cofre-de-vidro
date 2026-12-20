# CLAUDE.md

Este arquivo orienta o Claude Code (claude.ai/code) ao trabalhar neste repositório.

## Visão geral do projeto

**Cofre de Vidro** é um site estático para aprender segurança de senhas no papel de quem ataca: a pessoa abre cofres de senhas fictícios, do texto puro ao Argon2id, e vê no navegador o que protege uma senha guardada e o que não protege. Os cofres, o ataque e a criptografia rodam no navegador de quem visita: nada sai dele.

Stack: JavaScript puro (módulos ES, sem build), HTML e CSS, com o Argon2id da `hash-wasm` (WebAssembly) copiado para `public/vendor/`; Node 26 e pnpm 12 só para as ferramentas de desenvolvimento, com o Playwright para os testes no navegador; Python 3.15 com `uv` no CI e, para quem mexe em `python/`, na máquina local, para executar os trechos de código que as páginas mostram (`python/`). Público, Apache-2.0. Não tem versão numerada.

Estado atual: specs 002 (o site) e 003 (a hospedagem) concluídas. O site está no ar em [cofre-de-vidro.ryanmorais.com.br](https://cofre-de-vidro.ryanmorais.com.br), servido pela Cloudflare (Workers Static Assets). Em `public/` estão a estrutura comum das páginas (fontes, CSS, ícones, imagem social, o menu em `js/paginas/site.js`), a página inicial, `index.html`, a página de erro, `404.html`, a de licenças, `licencas.html`, o guia do gerenciador, `gerenciador.html`, e os cinco níveis, `nivel-1.html` a `nivel-5.html`, com o padrão dos níveis (`css/nivel.css`, `css/cofres.css`, `js/paginas/nivel.js` e `cofre.js`) e a lógica pura de cada um em `js/logica/`; os cofres (o da Dora do nível 3 e os dois Argon2id do nível 4) são gerados por `python/gerar_cofres.py` em `js/dados/cofres.js`, e o nível 4 deriva o Argon2id no Worker `js/argon2-trabalhador.js`. O que cada etapa entregou está no `specs/002-site/tasks.md`, e onde o site difere do texto dos requisitos, na seção "Desvios" do `specs/002-site/design.md`.

## Comandos comuns

```bash
# Instala as ferramentas de desenvolvimento
pnpm install

# Ativa o hook de pre-commit (uma vez por clone)
git config core.hooksPath .githooks

# Roda todos os testes
pnpm test

# Roda um arquivo de teste só
node --test test/guardas-lint.test.js

# Testes com cobertura
pnpm test:coverage

# Testes no navegador: só o Chromium localmente; os três motores com NAVEGADORES=todos
pnpm exec playwright install chromium   # uma vez, na versão do lockfile
pnpm test:navegador
NAVEGADORES=todos pnpm test:navegador

# Copia o Argon2id e a licença da hash-wasm para public/vendor/ (depois de cada bump dela)
pnpm vendor

# Serve public/ em http://127.0.0.1:4173/ (a página atende sem .html; o 404.html a endereço desconhecido; com os cabeçalhos do _headers)
node e2e/servidor.mjs

# Compara o site no ar com public/, byte a byte (usa a rede)
pnpm hospedagem:conferir
```

O portão de qualidade, na ordem do CI e do pre-commit:

```bash
# Confere a formatação (sem alterar arquivos)
pnpm format:check

# Lint
pnpm lint

# Checagem de tipos do JSDoc (nada é compilado)
pnpm typecheck

# Testes
pnpm test
```

```bash
# Corrige a formatação
pnpm format
```

Os testes no navegador (`pnpm test:navegador`) ficam fora do pre-commit, porque pesam: rodam no job `navegador` do CI e, antes do PR que toca `public/`, localmente.

Os pares Python (`python/`) também ficam fora do pre-commit, para quem só mexe no JavaScript não precisar de Python: rodam no job `python` do CI e, antes do PR que toca `python/` ou o texto de uma página (o `test_fontes.py` lê o HTML), localmente:

```bash
cd python && uv sync --locked && uv run ruff check && uv run ruff format --check && uv run pytest
```

## Arquitetura

O que vai ao navegador é o código de `public/`, carregado como está; nada é compilado. A lógica fica em módulos puros, sem DOM, para rodar igual no navegador e nos testes, e os testes (`node:test`) importam os mesmos arquivos que o navegador carrega. Detalhe da stack em [docs/stack.md](docs/stack.md); o porquê de cada decisão, nos ADRs das specs de [specs/](specs/).

| Vai mexer em…                                       | Leia antes                                                                                      |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| o que `public/**` pode fazer (DOM, rede, `eval`)    | o bloco de `public/**` em `eslint.config.mjs` e `test/guardas-lint.test.js`                     |
| uma página de `public/` (HTML, CSP, cabeçalho)      | `test/paginas.test.js`, `e2e/geral.spec.js`, `e2e/links.spec.js` e os ADR-3, 8 e 10 da spec 002 |
| o endereço de uma página ou um link interno         | `scripts/hospedagem.mjs`, `e2e/enderecos.spec.js`, `e2e/links.spec.js` e o ADR-3 da spec 003    |
| um cabeçalho de segurança (`public/_headers`)       | `scripts/hospedagem.mjs`, `test/cabecalhos.test.js` e os ADR-4 e 5 da spec 003                  |
| o endereço público (`wrangler.json`)                | `test/hospedagem.test.js`, `test/descoberta.test.js` e os ADR-1, 2 e 9 da spec 003              |
| a conferência do site no ar                         | `scripts/conferir-hospedagem.mjs`, `test/conferir-hospedagem.test.js` e o ADR-7 da spec 003     |
| o CSS ou o desenho de uma página                    | a seção "Desenho" de `specs/002-site/design.md`: mudança passa antes pela spec                  |
| o logo ou o título dos README                       | `test/logo.test.js` e o ADR-10 de `specs/001-fundacao/design.md`                                |
| um hook do Claude Code                              | `.claude/hooks/ferramentas.mjs` e `test/hooks.test.js`                                          |
| o CI                                                | `.github/workflows/ci.yml` e a armadilha do nome do job em "Qualidade e automação"              |
| o deploy ou os limites do Lighthouse                | `.github/workflows/deploy.yml`, `test/deploy.test.js` e os ADR-6, 8 e 10 da spec 003            |
| texto versionado (documentação, comentários, specs) | `test/impessoalidade.test.js`: o que ele recusa                                                 |
| a `hash-wasm`, `public/vendor/` ou o Worker         | `scripts/vendor.mjs`, `test/vendor.test.js` e os ADR-1, 2 e 11 da spec 002                      |
| os cofres (`python/gerar_cofres.py`)                | o docstring do gerador: regerar muda o papel embaralhado do `nivel-3.html`                      |
| um trecho Python de `python/codigos/`               | `python/test_codigos.py` e os ADR-5 e 12 da spec 002: o trecho é o que a página mostra          |
| uma spec                                            | [specs/README.md](specs/README.md): numeração, status, fases e como uma spec é testada          |

> ⚠️ **Não regredir: nada sai do navegador.** Em `public/**`, o lint recusa `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `WebTransport`, `RTCPeerConnection` (também por `window`, `self` e `globalThis`), `navigator.sendBeacon`, e `import`, `import()`, reexport e `importScripts` de URL externa (`test/guardas-lint.test.js`). `Worker` local é permitido. Cada página declara a mesma CSP por `<meta>`, logo depois do `charset`, só com a própria origem (`test/paginas.test.js`), e o `e2e/geral.spec.js` reprova qualquer pedido a outra origem. A exceção é o relatório de erro de rede da Cloudflare (NEL), que o navegador manda sozinho quando um pedido ao site falha: fica ligado e está declarado nos README (ADR-11 da spec 003). O `public/_headers` manda a mesma CSP como cabeçalho, mais `frame-ancestors 'none'` (`test/cabecalhos.test.js`): mudar uma pede mudar a outra. Liberar uma conexão exige mudar a regra numa spec, com o motivo.

> ⚠️ **Não regredir: nada fica guardado.** Em `public/**`, o lint recusa `localStorage`, `sessionStorage`, `indexedDB` e `document.cookie` (`test/guardas-lint.test.js`).

> ⚠️ **Não regredir: texto é dado, não marcação.** Em `public/**`, texto vira nó só por `createElement` e `textContent`: o lint recusa `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `document.writeln`, `eval`, `new Function` e o `setTimeout`/`setInterval` com texto (`test/guardas-lint.test.js`).

> Cuidado: página nova em `public/` pede uma linha no `public/sitemap.xml`, escrito à mão, e o `canonical`, o `og:url` e o `og:image` com o endereço absoluto, na origem da rota do `wrangler.json` (`test/descoberta.test.js` e `test/paginas.test.js`).

> Cuidado: o `public/js/argon2-trabalhador.js` tem uma regra própria no `public/_headers`, presa ao caminho dele, que libera o WebAssembly (`'wasm-unsafe-eval'`) só ali. Se o arquivo mudar de nome ou de pasta sem a regra mudar junto, o navegador recusa compilar o Argon2id e o ataque do nível 4 para com erro.

## Convenções

- **Idioma do código, comentários, commits e specs: português** (projeto público e educativo). Strings visíveis, em português. Nomes técnicos universais (`hash`, `salt`, `token`) ficam como são.
- **Estilo dos arquivos:** siga o do restante do repositório: cabeçalho `@file` e JSDoc completo nas funções exportadas, `// @ts-check`, comentários que explicam o porquê, formatação pelo Prettier (`pnpm format`).
- **Senhas, contas e nomes de exemplo são inventados**, em teste, documentação e na página. O site nunca pede uma senha em uso.
- **Criptografia só de biblioteca consolidada ou da Web Crypto do navegador**, nunca um algoritmo escrito no projeto.
- **Nenhum número inventado:** o tempo de ataque que a página mostra é medido ou calculado com a conta à vista.
- **Interface:** mudança de interface passa antes pela spec da página, não começa pelo código.

## Qualidade e automação

- **CI** (`.github/workflows/ci.yml`): job `qualidade` (Prettier, ESLint, `tsc`, testes) e job `seguranca` (`pnpm audit --audit-level high`: só alta e crítica reprovam) e job `navegador` (Playwright no Chromium, no Firefox e no WebKit) e job `python` (ruff e pytest em `python/`). Mais CodeQL (`codeql.yml`, JavaScript e Actions) e `dependency-review` (`dependency-review.yml`), que informam e não bloqueiam, e o `pip-audit` semanal do `python/uv.lock` (`pip-audit.yml`, segunda às 09:00 de São Paulo), que reprova só em severidade alta, crítica ou desconhecida, ou com pacote que o `pip-audit` não conferiu (`python/auditoria_severidade.py`). Toda `uses:` fixada por SHA com a versão no comentário, `runs-on: ubuntu-26.04`, todo `actions/checkout` com `persist-credentials: false`.
- **Deploy** (`.github/workflows/deploy.yml`): depois do CI verde na `main`, ou à mão (também só com o CI verde na ponta), publica `public/` na Cloudflare, roda a conferência (`pnpm hospedagem:conferir`) e mede `/` e `/nivel-4` com o Lighthouse, que reprova só por acessibilidade abaixo de 100 ou peso acima de 150 kB (`.github/lighthouse/`). Usa o ambiente `producao` do GitHub, restrito à `main`, com os segredos `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`. Uma falha depois de publicar deixa o run vermelho e não desfaz o deploy.

  > Cuidado: o deploy exige o run do `CI` inteiro verde, inclusive um job que não seja check exigido. E o `workflow_run` usa o `deploy.yml` da `main`: uma mudança nele só se prova depois do merge.

- **Ruleset `proteger-main`:** PR obrigatório, histórico linear, checks `qualidade`, `seguranca`, `navegador` e `python` exigidos; o repositório só aceita squash. Nada de commit direto na `main`.

  > Cuidado: o check exigido é preso ao nome do job. Renomear o job `qualidade`, o `seguranca`, o `navegador` ou o `python` do `ci.yml` trava todo PR até o ruleset ser atualizado.

- **Pre-commit** (`.githooks/pre-commit`): o mesmo portão do job `qualidade` em modo verificação.
- **Hooks do Claude** em `.claude/` (scripts `.mjs` em `.claude/hooks/`, ligados por `.claude/settings.json`, com comando que parte de `$CLAUDE_PROJECT_DIR` para rodar com a sessão em qualquer pasta): `proteger-gerados` (PreToolUse, bloqueia a edição manual do `pnpm-lock.yaml`), `formatar` (PostToolUse, Prettier no arquivo editado) e `validar` (Stop, ESLint e `tsc` se há `.js`/`.mjs` alterado; testes ficam no pre-commit); `ferramentas.mjs` guarda os utilitários que os três usam. Os dois primeiros só agem em arquivo do projeto; o `test/hooks.test.js` confere isso e os comandos.

  > Cuidado: o teste do hook `formatar` cria `test/tmp-hook-*` dentro do projeto e apaga no fim. Se o teste for interrompido, a pasta sobra no `git status`: apague-a. Ela não pode entrar no `.gitignore`, porque o Prettier deixaria de formatar o arquivo que o teste usa.

> Cuidado: fora do CI, o Playwright reaproveita um servidor que já esteja na porta 4173. Um `node e2e/servidor.mjs` esquecido de outra cópia do repositório serve outra `public/`, e o teste passa ou falha sobre o arquivo errado: pare-o antes de rodar.

> Cuidado: no Windows, o WebKit do Playwright atende a Web Crypto com um relógio de 15 ms, e o ataque do nível 3, que leva menos de 0,5 s no Linux, passa de 7 s: testes do `e2e/nivel-3.spec.js` falham por tempo só ali. Três testes de foco pelo Tab (um do `e2e/erro.spec.js` e dois do `e2e/inicio.spec.js`) também falham só no WebKit do Windows. Para o WebKit, vale o job `navegador` do CI.

> Cuidado: um `toBeHidden` logo depois do `goto` passa antes de a página decidir, se o elemento já nasce escondido no HTML. Espere a decisão primeiro, como o `esperarDecisao` do `e2e/gerenciador.spec.js`.

> Cuidado: o navegador do Playwright é baixado à parte, na versão que o `@playwright/test` do lockfile pede. Depois de um bump dele, rode `pnpm exec playwright install chromium` de novo.

## Fluxo de trabalho

Desenvolvimento guiado por specs: requirements, design e tasks, cada um aprovado antes do seguinte, numa pasta `specs/NNN-nome/` por marco. Convenções de numeração e status em [specs/README.md](specs/README.md). Uma branch por PR; o PR é mesclado pelo mantenedor depois da revisão. Uma spec vira um PR com os três documentos e os PRs de execução que a linha `PR:` de cada etapa do `tasks.md` planeja (detalhe em [specs/README.md](specs/README.md)). Antes de abrir o PR, rode o portão de qualidade e confira se o README (nas duas línguas), este arquivo e `docs/stack.md` refletem a mudança.

**Issue, PR ou spec, conforme o tamanho da mudança:**

- **Simples** (escopo evidente pelo diff, sem decisão a discutir: texto, docs, dependência, CI, correção pontual): direto num PR.
- **Complexa** (pede contexto, tem mais de uma solução, muda comportamento visível ou cabe em mais de um PR): uma issue antes, e o PR a fecha com `Closes #N`.
- **Grande** (funcionalidade nova, arquitetura, contrato público, migração): uma spec em `specs/` (requirements → design → tasks, cada fase aprovada antes da seguinte), acompanhada por uma issue.

Na dúvida, o nível de cima.

## Gestão de dependências

pnpm 12 (campo `packageManager` do `package.json`); `package.json` e `pnpm-lock.yaml` sempre juntos no commit. Uma só dependência vai ao navegador: a `hash-wasm`, em `dependencies` com a versão exata, da qual o site usa só o Argon2id. As `devDependencies` (ESLint, Prettier, TypeScript como verificador de JSDoc, `@types/node`, Playwright e axe) não vão.

> Cuidado: depois de instalar ou atualizar a `hash-wasm` (também por um PR do Dependabot), rode `pnpm vendor` e commite `public/vendor/hash-wasm/` junto. O `test/vendor.test.js` compara o sha256 da cópia com o do pacote e reprova a cópia velha.

Em `python/`, `uv` com `pyproject.toml` e `uv.lock` sempre juntos no commit: `cryptography`, que os trechos importam, e `pytest`, `ruff` e `fonttools[woff]` em dev. O `exclude-newer` de 7 dias do `pyproject.toml` é a mesma espera do pnpm; o Dependabot tem um bloco `uv` para `/python`.

> Cuidado: `pnpm-workspace.yaml` guarda a configuração do pnpm 12 (o campo `pnpm` do `package.json` é ignorado): `minimumReleaseAge` de uma semana. Uma versão publicada há menos de 7 dias não é instalada.

> Cuidado: o Dependabot agrupa minor e patch num PR por ecossistema (`npm`, `uv` e `github-actions`), com espera de 7 dias. Ele não vê as versões do `wrangler` e do `@lhci/cli`, que o `deploy.yml` baixa por `npx`: a revisão delas é manual. Ao fixar uma Action ou uma dessas versões à mão, escolha uma versão publicada há pelo menos 7 dias e fixe a Action pelo SHA do commit da tag. Revise cada PR pelo diff e pelo changelog.
