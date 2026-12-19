---
feature: A hospedagem, com o site no ar num endereço só, os cabeçalhos de segurança, o deploy da main e a conferência do que foi publicado
status: concluído
date: 2026-12-19
related:
  - 003-hospedagem/requirements.md
  - 003-hospedagem/design.md
origin: concepção
---

# 003 — A hospedagem — Tasks

A linha `PR:` de cada etapa diz em quantos PRs ela é entregue: são 6 PRs de execução, mais os 2 do exercício de volta da Etapa 4. Todo teste novo é visto falhando uma vez antes de entrar, e a tarefa diz com qual sabotagem.

O portão de cada etapa:

```bash
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm test:navegador
```

E, na etapa que muda o HTML das páginas, também:

```bash
cd python && uv sync --locked && uv run ruff check && uv run ruff format --check && uv run pytest
```

## Etapa 0 — Endereços sem `.html`

Bloqueada por: nenhuma.
PR: 1 de 1 (#20).

- [x] `scripts/hospedagem.mjs`: `enderecoDe`, com `test/hospedagem.test.js` (a raiz, uma página, uma folha de estilo, um arquivo sem extensão). — RF-02, ADR-3
- [x] `e2e/servidor.mjs`: a página sem `.html`, o 307 do endereço com `.html` (com a busca mantida) e o 404 no resto; tipos `.xml` e arquivo sem extensão. `e2e/enderecos.spec.js` confere cada caso por HTTP, incluído um caminho com `//` e outro com `..`; visto falhando com o redirecionamento montado a partir do texto do pedido. — RF-02, RF-03, ADR-3
- [x] `public/*.html`: todo link interno sem `.html`. — RF-02
- [x] `e2e/links.spec.js`: pede cada destino sem seguir redirecionamento; o controle positivo ganha um link com `.html`; visto falhando com um link do rodapé de volta ao `.html`. — RF-02
- [x] `e2e/*.spec.js`: as páginas abertas pelos endereços novos, com a lista de páginas vinda de `enderecoDe`. — RF-02, RNF-04
- [x] As nove páginas iguais ao desenho de referência, a 390 e 1280 px, nos dois temas, elemento por elemento. — RNF-06
- [x] Os dois README, o `CLAUDE.md` e o `CONTRIBUTING.md`: os endereços novos e o servidor do repositório para ver o site localmente. — RF-13, ADR-3
- [x] Portão. — Prettier, ESLint e `tsc` verdes; 389 testes no `node:test`; 214 no navegador (Chromium local; os três motores no CI); 53 no `pytest`.

## Etapa 1 — Cabeçalhos de segurança

Bloqueada por: Etapa 0.
PR: 1 de 1 (#21).

- [x] `scripts/hospedagem.mjs`: `lerRegras` e `cabecalhosDe`, com testes do que o leitor aceita (`/*`, caminho exato, comentário, `!`) e do que recusa (outro padrão, cabeçalho que somaria, `!` sem espaço, cabeçalho fora de regra); visto falhando com o `!` ignorado. — RF-04, RF-05, ADR-5
- [x] `public/_headers`: a regra `/*` e a do `/js/argon2-trabalhador.js`. — RF-04, RF-05, RF-06, ADR-4
- [x] `test/cabecalhos.test.js`: a CSP do cabeçalho é a da `<meta>` de cada página mais `frame-ancestors 'none'`; só o arquivo do Worker recebe `'wasm-unsafe-eval'`; o HSTS sem `includeSubDomains` e sem `preload`; nenhum `Cache-Control`; visto falhando com uma diretiva a mais e com a permissão na regra `/*`. — RF-04, RF-05, RF-06
- [x] `e2e/servidor.mjs`: os cabeçalhos do `_headers` nas respostas 200 e 404, e 404 para `/_headers`. — RF-04, ADR-5
- [x] `e2e/nivel-4.spec.js` e `e2e/geral.spec.js` com os cabeçalhos aplicados, nos três motores; o ataque do nível 4 visto falhando sem a regra do Worker. — RF-05
- [x] O `CLAUDE.md` e o `docs/stack.md`: os cabeçalhos, a exceção do Worker e o que quebra se o arquivo dele mudar de nome. — RF-13, ADR-4
- [x] Portão. — Prettier, ESLint e `tsc` verdes; 422 testes no `node:test`; 220 no navegador (Chromium local; os três motores no CI); 53 no `pytest`.

## Etapa 2 — Configuração, prévia e buscador

Bloqueada por: Etapa 0.
PR: 1 de 1 (#22).

- [x] `wrangler.json`: só `public/`, um endereço, a página de erro, `workers_dev` e `preview_urls` desligados; `test/hospedagem.test.js` confere cada chave; visto falhando com o `workers_dev` ligado. — RF-01, RF-03, RNF-03, ADR-1, ADR-2
- [x] Na versão do `wrangler` que o workflow vai fixar, o `wrangler deploy --dry-run` aceita a configuração, e o `wrangler dev` aceita o `_headers`, que o `--dry-run` não lê. — RF-01, ADR-1
- [x] `public/*.html`: `canonical`, `og:url` e `og:image` absolutos nas oito páginas de conteúdo; só o `og:image` na de erro. — RF-12, ADR-9
- [x] `public/robots.txt` e `public/sitemap.xml`. — RF-12, ADR-9
- [x] `test/paginas.test.js` e `test/descoberta.test.js`: todo endereço absoluto é o da rota do `wrangler.json`; o mapa é igual à lista das páginas, menos a de erro; o teste de recurso externo aceita só o `canonical` exato da página; visto falhando com uma página fora do mapa, com um `canonical` de outra página e com um `<link>` externo que não é `canonical`. — RF-12, ADR-2, ADR-9
- [x] Portão. — Prettier, ESLint e `tsc` verdes; 443 testes no `node:test`; 220 no navegador (Chromium local; os três motores no CI); 53 no `pytest`.

## Etapa 3 — Deploy e conferência

Bloqueada por: Etapa 1, Etapa 2.
PR: 2 (3a: a conferência, #24; 3b: o workflow e o Lighthouse, #25).

- [x] `scripts/conferir-hospedagem.mjs` e o script `hospedagem:conferir`: as verificações do design, a repetição com a espera por parâmetro e a tabela no terminal e no resumo do run. — RF-10, ADR-7
- [x] `test/conferir-hospedagem.test.js`: passa com as respostas certas e falha com cada controle positivo do design; aceita o bloco gerenciado do `robots.txt`; a repetição sem relógio. — RF-10, RNF-04
- [x] `.github/workflows/deploy.yml`: disparo, ponta da `main`, `wrangler` baixado sem segredo, publicação, conferência, Lighthouse e relatórios. — RF-07, RF-08, RF-10, RNF-05, ADR-6, ADR-10
- [x] `.github/lighthouse/celular.json` e `desktop.json`: `/` e `/nivel-4`, com os dois limites que reprovam. — RF-11, ADR-8
- [x] `test/deploy.test.js`: as condições do disparo, o ambiente, o segredo só no passo que publica, ações por SHA, `persist-credentials: false`, as versões fixas, a carência igual à do `pnpm-workspace.yaml`, a fila dos deploys, e os limites e endereços do Lighthouse; visto falhando com cada condição retirada. — RF-07, RF-08, RF-11, RNF-05
- [x] O `CLAUDE.md` e o `docs/stack.md`: o deploy, a conferência, o ambiente e os nomes dos segredos. — RF-13
- [x] Antes do merge do 3b: o ambiente `producao` existe, restrito à `main`, com os dois segredos, e o token alcança só uma conta e uma zona. — RF-08, RNF-02, ADR-10
- [x] Portão. — Prettier, ESLint e `tsc` verdes; 516 testes no `node:test`; 220 no navegador (Chromium local; os três motores no CI); 53 no `pytest`.

## Etapa 4 — O site no ar

Bloqueada por: Etapa 3.
PR: 1 de 1 (#29), mais 2 pequenos do exercício de volta (uma mudança de texto, #27, e o revert dela, #28).

- [x] Primeiro deploy: o endereço público abre em HTTPS, e a conferência e o Lighthouse passam no run; as medidas vão para as "Notas de implementação" do `design.md`. — RF-01, RF-04, RF-06, RF-10, RF-11
- [x] O endereço `*.workers.dev` não serve o site. — RF-01
- [x] No navegador, no endereço público: os cinco níveis e o guia funcionam, sem erro de CSP no console e sem pedido a outra origem além do relatório de erro de rede. — RF-05, RNF-01, ADR-11
- [x] Os dois caminhos de volta exercitados, cada um conferido com `pnpm hospedagem:conferir`. — RF-09, ADR-10
- [x] Os dois README, o `CLAUDE.md` e o `docs/stack.md`: o endereço do site, o que o serve e o relatório de erro de rede. — RF-13, RNF-01, ADR-11
- [x] `status: concluído` nos três arquivos e no roadmap do `specs/README.md`. — RF-13
- [x] Portão. — Prettier, ESLint e `tsc` verdes; 516 testes no `node:test`; 220 no navegador (Chromium local; os três motores no CI); 53 no `pytest`.
