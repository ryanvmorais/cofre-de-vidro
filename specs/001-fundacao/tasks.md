---
feature: Fundação, com site sem build, guardas do navegador, portão de qualidade, CI e marca
status: concluído
date: 2026-12-18
related:
  - 001-fundacao/requirements.md
  - 001-fundacao/design.md
origin: concepção
---

# 001 — Fundação — Tasks

## Etapa 0 — Repositório no GitHub

Bloqueada por: nenhuma.

- [x] GitHub: repositório público `cofre-de-vidro` criado com a licença Apache-2.0 e o README gerados pelo próprio GitHub; esse commit é a base do primeiro PR. — RNF-06, RNF-08, ADR-9
- [x] Configurações do repositório: só o squash ligado, branch apagada depois do merge, relato privado de vulnerabilidade, secret scanning com push protection, alertas e atualizações de segurança do Dependabot, e Actions com permissão de leitura por padrão. — RF-08, ADR-8, RNF-07
- [x] Ruleset `proteger-main` na branch padrão: PR obrigatório com 0 aprovações, histórico linear, sem deleção nem force-push, ainda sem checks exigidos (eles entram na Etapa 7). — RF-08
- [x] Portão da etapa: cada configuração conferida por `gh api` (repositório, `private-vulnerability-reporting`, `rulesets`). — 2026-12-18: público, Apache-2.0, só squash, branch apagada no merge, relato privado, secret scanning e push protection, alertas e correções do Dependabot, `sha_pinning_required` e token só de leitura; ruleset `proteger-main` ativo com `deletion`, `non_fast_forward`, `required_linear_history` e `pull_request`.

## Etapa 1 — Portão local e impessoalidade

Bloqueada por: Etapa 0.

- [x] `package.json`: `type: module`, `private`, `license`, `author`, `engines.node >=26`, `packageManager pnpm@12.29.0`, os scripts da seção Interfaces do design e as `devDependencies` (`eslint`, `@eslint/js`, `globals`, `prettier`, `typescript`, `@types/node`), sem `dependencies`. — RF-01, RNF-01, RNF-05, ADR-1
- [x] `pnpm-workspace.yaml` com `minimumReleaseAge: 10080`, e o `pnpm-lock.yaml` gerado por `pnpm install`. — RF-02, RNF-04
- [x] `.gitignore` (`.env`, `.env.*`, `.wrangler/`, `node_modules/`, `coverage/`) e `.gitattributes`. — RNF-06, ADR-9
- [x] `.prettierrc.json`, `.prettierignore`, `tsconfig.json` e `eslint.config.mjs` com o bloco geral (`@eslint/js` recomendado, `globals.node` fora de `public/`). — RF-01, RNF-02, ADR-2
- [x] `.githooks/pre-commit`: `pnpm format:check`, `pnpm lint`, `pnpm typecheck` e `pnpm test`, nessa ordem, com `set -e`. — RF-01, ADR-3
- [x] `test/impessoalidade.test.js`: os padrões do RF-11 sobre `git ls-files`, as exceções de autoria, o controle positivo (lista com o `README.md`, cada padrão casando com um exemplo próprio) e o pulo com motivo sem `.git`; visto falhando com um padrão proibido num arquivo versionado temporário. — RF-11, RNF-03, ADR-4
- [x] Portão: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`, e um commit com erro de formatação abortado pelo hook. — 2026-12-18: Prettier, ESLint e `tsc` verdes; 24 testes, 24 passaram; um commit com um `.js` mal formatado abortado pelo hook no `prettier --check`, com o HEAD inalterado.

## Etapa 2 — Guardas do navegador

Bloqueada por: Etapa 1.

- [x] `eslint.config.mjs`: bloco `public/**/*.js` com `globals.browser` e as regras de HTML a partir de texto, cada uma com a mensagem que diz o que usar no lugar. — RF-03, ADR-5
- [x] `eslint.config.mjs`: no mesmo bloco, as regras de rede (globais, `navigator.sendBeacon`, `fetch` por `window`, `self` ou `globalThis`, `import`, `import()` e `importScripts` de URL externa) e `no-eval`, `no-new-func` e `no-implied-eval`. — RF-04, ADR-5
- [x] `test/guardas-lint.test.js`: pela API `ESLint` com `lintText`, um trecho que falha (conferindo o `ruleId`) e um que passa para cada regra; o `Worker` e o `import` relativo passam; a mesma chamada de rede em `test/` não dispara a regra; visto falhando com cada bloco de regras retirado. — RF-03, RF-04, RNF-03
- [x] Portão: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`. — 2026-12-18: Prettier, ESLint e `tsc` verdes; 58 testes, 58 passaram (34 novos das guardas); as 12 sabotagens do `eslint.config.mjs` derrubaram os casos esperados (notas de implementação do design).

## Etapa 3 — Hooks do assistente de código

Bloqueada por: Etapa 1.

- [x] `.claude/hooks/ferramentas.mjs`, `proteger-gerados.mjs`, `formatar.mjs` e `validar.mjs`, criados antes do `settings.json`. — RF-12, ADR-3
- [x] `.claude/settings.json`: `PreToolUse` e `PostToolUse` com o matcher `Edit|Write`, e `Stop`. — RF-12
- [x] Conferência: uma edição do `pnpm-lock.yaml` recusada, um arquivo mal formatado corrigido depois da edição e um erro de lint apontado no `Stop`. — RF-12
- [x] Portão: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`. — 2026-12-18: Prettier, ESLint e `tsc` verdes; 82 testes, 82 passaram (24 novos dos hooks, desvio 6); as 8 sabotagens dos hooks derrubaram os casos esperados (notas de implementação do design).

## Etapa 4 — Marca

Bloqueada por: Etapa 1.

- [x] `docs/images/cofre-de-vidro-seguranca-de-senhas-logo.svg`: o ícone de 36 × 36 com o quadrado, igual ao favicon da página, com `role="img"`, `aria-label` e `<title>`. — RF-09, ADR-10
- [x] `docs/images/cofre-de-vidro-seguranca-de-senhas-social-preview.png`: 1280 × 640 px, capturado com o Chrome headless de uma composição com o ícone e o nome, com menos de 1 MB. — RF-09
- [x] `test/logo.test.js`: `viewBox`, `role`, `aria-label`, `<title>`, só as cores da paleta e nenhum elemento ou atributo inseguro, com o controle positivo do arquivo existente; visto falhando com uma cor trocada. — RF-09, RNF-03
- [x] Portão: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`. — 2026-12-18: Prettier, ESLint e `tsc` verdes; 93 testes, 93 passaram (11 novos do logo, desvio 7); as 14 sabotagens derrubaram os casos esperados, e nenhum dos 11 ficou sem ser visto falhando (notas de implementação do design).

## Etapa 5 — CI e cadeia de suprimentos

Bloqueada por: Etapa 1.

- [x] `.github/workflows/ci.yml`: jobs `qualidade` (o portão depois de `pnpm install --frozen-lockfile`) e `seguranca` (`pnpm audit --audit-level high`), em PR, push na `main` e disparo manual, `ubuntu-26.04`, `contents: read`, Actions por SHA com a versão em comentário. — RF-05, RF-02, ADR-3, ADR-7
- [x] `.github/workflows/codeql.yml` (`javascript-typescript` e `actions`, `build-mode: none`, push, PR e agenda semanal) e `.github/workflows/dependency-review.yml` (PR, `fail-on-severity: high`). — RF-06, ADR-6
- [x] `.github/dependabot.yml`: `npm` e `github-actions`, domingo às 09:00 (`America/Sao_Paulo`), `cooldown` de 7 dias, minor e patch agrupados, prefixos `chore(deps)`, `chore(deps-dev)` e `chore(ci)`. — RF-07, RNF-04
- [x] Cada SHA das Actions conferido contra a tag e com pelo menos 7 dias de publicação. — RNF-04
- [x] Portão: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`. — 2026-12-18: verde, 93 testes; `pnpm audit --audit-level high` sem vulnerabilidade conhecida.

## Etapa 6 — Documentação

Bloqueada por: Etapa 2, Etapa 3, Etapa 4, Etapa 5.

- [x] `README.md` e `README.en.md`: as mesmas seções na mesma ordem, a linha de idioma abaixo do título e o logo no título com `width="30"`; `test/logo.test.js` passa a conferir a linha do título dos dois. — RF-10, RF-09
- [x] `CONTRIBUTING.md` (portão, ativação do hook, testes vistos falhando), `SECURITY.md` (relato privado de vulnerabilidade) e `CODE_OF_CONDUCT.md`. — RF-10
- [x] `docs/stack.md`, `CLAUDE.md` e `specs/README.md` (convenções, fluxo e roadmap com a 001). — RF-10
- [x] `.github/pull_request_template.md`. — RF-10
- [x] Portão: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`, com o teste de impessoalidade passando sobre a documentação nova. — 2026-12-18: Prettier, ESLint e `tsc` verdes; 98 testes, 98 passaram (5 novos do título e da linha de idioma, desvio 8); as 11 sabotagens do trecho novo derrubaram os casos esperados, e o teste de impessoalidade falhou com um nome posto de propósito em cada um dos quatro arquivos novos sondados (notas de implementação do design); selos conferidos pelo `conferir-badges.mjs`.

## Etapa 7 — Revisão de segurança, primeiro push e checks exigidos

Bloqueada por: Etapa 6.

- [x] Revisão de segurança do esqueleto na máquina, antes do primeiro push: nenhum segredo, dado real ou arquivo privado, `.gitignore` conferido e commits com o endereço noreply do GitHub. — RNF-06, ADR-9 — 2026-12-18: nenhum padrão de chave, token ou senha nos arquivos do índice; caminho pessoal só nos padrões de propósito do teste de impessoalidade; PNG sem bloco de texto e SVG sem metadado de editor; autor e e-mail noreply; `.gitignore` passa a cobrir o `.claude/settings.local.json`.
- [x] Branch de trabalho enviada e PR aberto contra a `main`; `qualidade`, `seguranca`, CodeQL e `dependency-review` rodam no PR. — RF-05, RF-06 — 2026-12-18: PR #1; `qualidade`, `seguranca`, `Analyze (actions)`, `Analyze (javascript-typescript)`, `CodeQL` e `dependency-review` verdes.
- [x] Ruleset `proteger-main` com os checks `qualidade` e `seguranca` exigidos, com os nomes conferidos nos check-runs do PR. — RF-08, ADR-6 — 2026-12-18: os dois nomes conferidos nos check-runs do PR #1 e exigidos presos ao app do GitHub Actions, sem exigir a branch em dia com a `main`.
- [x] Portão: o mesmo portão num clone limpo (`pnpm install --frozen-lockfile && pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`) e o CI verde no PR. — 2026-12-18: verde num clone limpo da branch, 98 testes, 98 passaram; CI verde no PR #1.
