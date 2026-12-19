---
feature: O site, com a página inicial, os cinco cofres, o guia do gerenciador, as licenças e a página de erro
status: concluído
date: 2026-12-18
related:
  - 002-site/requirements.md
  - 002-site/design.md
origin: concepção
---

# 002 — O site — Tasks

A linha `PR:` de cada etapa diz em quantos PRs ela é entregue: são 11 PRs de execução. Em toda página nova, o texto é revisado seção por seção no PR que a entrega (decisão resolvida 6), e a página é comparada ao desenho de referência antes do portão.

O portão de cada etapa:

```bash
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm test:navegador
```

E, a partir da Etapa 2, também:

```bash
cd python && uv sync --locked && uv run ruff check && uv run ruff format --check && uv run pytest
```

## Etapa 0 — Estrutura comum e a página de erro

Bloqueada por: nenhuma.
PR: 1 de 1 (#5).

- [x] `public/fontes/`: as duas fontes em woff2 reduzidas ao latim, com o `OFL.txt` de cada uma; `scripts/reduzir-fontes.md` com o comando do `fonttools` e a origem dos TTF. — RNF-01, ADR-4
- [x] `public/css/site.css`: cores, tipos, `@font-face` locais, cabeçalho, menu, sala do cofre e rodapé, transpostos do desenho de referência sem o tema forçado por atributo (o tema segue o sistema). — RNF-06, RNF-09
- [x] `public/404.html` e `public/css/paginas.css`: a página de erro com cabeçalho, rodapé, CSP por `<meta>`, título, descrição, `og:*`, ícones e caminhos a partir da raiz; `favicon.svg`, `apple-touch-icon.png` e `social.png` em `public/`. — RF-01, RF-13, ADR-3, ADR-8, ADR-10
- [x] `test/paginas.test.js`: para cada HTML de `public/`, CSP como primeiro elemento depois do `charset`, nenhum recurso de outra origem, `lang="pt-BR"`, metadados do RF-13 e cabeçalho e rodapé iguais aos da primeira página (a menos do `aria-current`), nenhum campo de texto, `<textarea>` ou envio de arquivo; controle positivo com uma página de exemplo que carrega script de outra origem; visto falhando com a CSP retirada do `404.html`. — RNF-01, RNF-02, RF-13, ADR-3
- [x] `eslint.config.mjs`: em `public/**`, recusa `localStorage`, `sessionStorage`, `indexedDB` e `document.cookie`; `test/guardas-lint.test.js` com um trecho que falha e um que passa para cada um; visto falhando com a regra retirada. — RNF-01
- [x] `playwright.config.mjs`, `e2e/servidor.mjs` (serve `public/` e devolve o `404.html` a endereço desconhecido) e o script `test:navegador`; `@playwright/test` e `@axe-core/playwright` em `devDependencies`. — ADR-7
- [x] `e2e/geral.spec.js`, sobre toda página de `public/`: nenhuma violação de CSP, nenhum pedido a outra origem, axe sem violação nos temas claro e escuro, sem rolagem horizontal a 360 px, foco visível, a página sem JavaScript; controles positivos com páginas de exemplo (script inline, recurso externo, imagem sem `alt`); visto falhando com um `<link>` para outra origem. — RNF-01, RNF-05, RNF-06, RNF-07, RF-02
- [x] `e2e/erro.spec.js`: endereço inexistente devolve a página de erro com os dois links; "Pular para o conteúdo" leva ao conteúdo. — RF-01, RF-13
- [x] `.github/workflows/ci.yml`: job `navegador` (Chromium, Firefox e WebKit), Actions fixadas por SHA, `runs-on: ubuntu-26.04`, `persist-credentials: false`; `.gitignore` com a saída do Playwright; `tsconfig.json` com `e2e/` e `scripts/`. — ADR-7
- [x] `404.html` igual ao desenho de referência, a 390 e 1280 px, nos dois temas, elemento por elemento. — RNF-09
- [x] `CLAUDE.md`, `docs/stack.md`, `CONTRIBUTING.md` e os dois README: as páginas em `public/`, o Playwright e o comando `pnpm test:navegador`. — ADR-7
- [x] Portão. — Prettier, ESLint e `tsc` verdes; 134 testes no `node:test`; 13 no navegador (Chromium local; os três motores no CI).

## Etapa 1 — Página inicial e menu

Bloqueada por: Etapa 0.
PR: 1 de 1 (#6).

- [x] Ruleset `proteger-main`: `navegador` como check exigido, depois do merge da Etapa 0. — ADR-7
- [x] `public/index.html`, com `site.css`, `inicio.css` e `cofre.css` da Etapa 0 (o `cofres.css` passa para a Etapa 2, Desvio 3): a sala com o cofre decorativo, a faixa dos cinco cofrinhos, "Como funciona cada nível", as perguntas do fim, "O que este site não faz" e a chamada ao gerenciador. — RF-01, RF-02
- [x] `public/js/paginas/site.js`, carregado também pelo `404.html`: o menu "Níveis" fecha com Esc, com clique fora e quando o foco sai dele; o menu do celular é `popover` nativo, sem JavaScript. — RF-01
- [x] `e2e/inicio.spec.js`: abaixo de 900 px, o botão abre o painel e vira X; a partir de 900 px, o "Níveis" abre e fecha com Esc e com clique fora; a marca leva ao início. — RF-01
- [x] `index.html` igual ao desenho de referência, a 390 e 1280 px, nos dois temas, com o menu fechado e aberto, elemento por elemento. — RNF-09
- [x] Portão. — Prettier, ESLint e `tsc` verdes; 141 testes no `node:test`; 28 no navegador (Chromium local; os três motores no CI).

## Etapa 2 — Nível 1, o padrão dos níveis e os pares Python

Bloqueada por: Etapa 0.
PR: 2 (2a, #7: `python/`, o job `python`, o Dependabot do `uv`, os pares do nível 1 e o teste das fontes; 2b, #9: o padrão dos níveis e a página do nível 1).

- [x] `python/`: `pyproject.toml`, `uv.lock` e `.python-version`, com `cryptography`, `pytest`, `ruff` e `fonttools[woff]`; `.gitignore` com `python/.venv/`. — RNF-10, ADR-5
- [x] `python/codigos/nivel_1/`: `erro.py` (texto puro) e `correcao.py` (AES-GCM); `python/test_codigos.py` os executa numa pasta temporária e confere que o erro deixa a senha legível e a correção não; visto falhando com a correção trocada pelo erro. — RF-04, ADR-12
- [x] `python/test_fontes.py`: todo caractere do texto de `public/**/*.html` tem glifo nas duas fontes; visto falhando com um caractere fora do recorte. — ADR-4
- [x] `.github/workflows/ci.yml`: job `python`; `.github/dependabot.yml`: ecossistema `uv` em `python/`, agrupado e com espera de 7 dias. — RNF-10, ADR-5
- [x] `public/js/logica/esconderijo.js` e `public/js/logica/tempo.js` (formato do tempo), com `test/esconderijo.test.js` e `test/tempo.test.js` e relógio injetado; `public/js/dados/arquivos.js` com os quatro arquivos. — RF-05, RNF-04, ADR-9
- [x] `public/css/nivel.css`, `public/css/cofres.css`, `public/js/paginas/nivel.js` e `public/js/paginas/cofre.js`: etapas, botão de ação, visor, região de status, fases em `body[data-fase]`, rolagem ao cofre abaixo de 900 px e o pulo da animação com `prefers-reduced-motion`. — RF-02, RNF-05
- [x] `public/nivel-1.html` e `public/js/paginas/nivel-1.js`: "Levar este arquivo" e "Esconder e deixar procurar"; o código Python em `<pre><code data-codigo>`; o `<noscript>` e o botão desabilitado até o módulo carregar. — RF-05, RF-02, RF-04
- [x] `test/paginas.test.js`: cada `data-codigo` é idêntico ao `.py` correspondente; visto falhando com um espaço a mais no trecho. — RF-04
- [x] `e2e/nivel-1.spec.js`: o arquivo das contas mostra as senhas e os outros não; cada disfarce é achado; nenhum disfarce dá o aviso; o status é anunciado. — RF-05, RNF-05
- [x] `nivel-1.html` igual ao desenho de referência, a 390 e 1280 px, nos dois temas, em cada estado, elemento por elemento. — RNF-09
- [x] `CLAUDE.md`, `docs/stack.md`, `CONTRIBUTING.md` e os dois README: o Python no CI e os comandos do `uv` (na 2a); o nível 1 no estado do projeto (na 2b). — RNF-10
- [x] Portão. — Prettier, ESLint e `tsc` verdes; 200 testes no `node:test`; 49 no navegador (Chromium local; os três motores no CI); 27 no `pytest`.

## Etapa 3 — Nível 2

Bloqueada por: Etapa 2.
PR: 1 de 1.

- [x] Ruleset `proteger-main`: `python` como check exigido, depois do merge da Etapa 2. — ADR-5
- [x] `public/js/logica/disfarce.js` com `test/disfarce.test.js`: Base64, hexadecimal, inversão, os bits de três letras em grupos de 8 e de 6, e o atacante que combina até três passos e para no texto legível. — RF-06
- [x] `python/codigos/nivel_2/`: `erro.py` (Base64) e `correcao.py` (AES-GCM), cobertos pelo `test_codigos.py`. — RF-04
- [x] `public/nivel-2.html` e `public/js/paginas/nivel-2.js`: "Abrir o cofre" nos dois modos, "Disfarçar e deixar atacar" e "Como três letras viram quatro". — RF-06, RF-02, RF-04
- [x] `e2e/nivel-2.spec.js`: testar senhas resiste sem chave; desfazer abre; cada disfarce é desfeito; cada palavra mostra os 24 bits. — RF-06
- [x] `nivel-2.html` igual ao desenho de referência, a 390 e 1280 px, nos dois temas, em cada estado, elemento por elemento. — RNF-09
- [x] Portão. — Prettier, ESLint e `tsc` verdes; 241 testes no `node:test`; 73 no navegador (Chromium local; os três motores no CI); 33 no `pytest`.

## Etapa 4 — Nível 3

Bloqueada por: Etapa 2.
PR: #11.

- [x] `public/js/logica/palavras.js` e `public/js/logica/palpites.js` com `test/palpites.test.js`: a lista e a conta de cada combinação de finais; a senha da Dora fica fora das palavras sozinhas e entra com os finais numéricos. — RF-07, RNF-04
- [x] `public/js/logica/cifra.js` com `test/cifra.test.js`: PBKDF2-SHA-256 e AES-GCM pela Web Crypto; o palpite certo abre e o errado não. — RF-07, RNF-03
- [x] `public/js/logica/tempo.js`: a estimativa a partir de palpites medidos, com a conta em texto, testada com relógio falso. — RF-08, RNF-04
- [x] `python/gerar_cofres.py` gera o cofre da Dora com PBKDF2 em `public/js/dados/cofres.js`; `test/cofres.test.js` o abre com a senha dele e confere as quatro contas. — RNF-02, ADR-6
- [x] `python/codigos/nivel_3/`: `erro.py` (PBKDF2 com 1.000 iterações) e `correcao.py` (Argon2id), cobertos pelo `test_codigos.py`. — RF-04
- [x] `public/nivel-3.html` e `public/js/paginas/nivel-3.js`: o ataque em câmera lenta com "Pular para o fim", o trancar com as três senhas e os dois custos, a tabela das seis combinações, o aro do disco que gira a cada palpite (escrito no HTML, Desvio 6) e o ataque que cede a vez a cada quadro. — RF-07, RF-08, RNF-08
- [x] `e2e/nivel-3.spec.js`: sem final, resiste; com os finais numéricos, abre e mostra a senha; "Pular para o fim" e movimento reduzido mostram o resultado sem a animação; cada célula da tabela roda e mostra o resultado; sem `crypto.subtle`, o erro do RF-03 e "Tentar de novo". — RF-07, RF-08, RF-03, RNF-05
- [x] `nivel-3.html` igual ao desenho de referência, a 390 e 1280 px, nos dois temas, em cada estado, elemento por elemento. — RNF-09
- [x] Portão. — Prettier, ESLint e `tsc` verdes; 281 testes no `node:test`; 96 no navegador (Chromium local; os três motores no CI); 38 no `pytest`.

## Etapa 5 — Nível 4 e licenças

Bloqueada por: Etapa 4.
PR: 2 (5a, #12: `hash-wasm`, `pnpm vendor`, Worker, cofres Argon2id, AES-CTR e os pares do nível 4; 5b: a página do nível 4 e a de licenças).

- [x] `package.json`: `hash-wasm` em `dependencies`, com versão exata, e o script `vendor`; `scripts/vendor.mjs` copia o Argon2id e a licença para `public/vendor/hash-wasm/`; `test/vendor.test.js` compara o sha256; visto falhando com um byte a mais na cópia. — RNF-03, ADR-1, ADR-2
- [x] `eslint.config.mjs` (globais de Worker, `public/vendor/` ignorado), `tsconfig.json` e `.prettierignore` sem `public/vendor/`. — ADR-2, ADR-11
- [x] `public/js/argon2-trabalhador.js`: uma derivação por mensagem, com o tempo medido dentro do Worker e o erro devolvido. — RF-09, RNF-08, ADR-11
- [x] `python/gerar_cofres.py`: os cofres da Dora e do Caio com Argon2id; `test/cofres.test.js` os abre pela `hash-wasm` e confere a senha da Dora no 237º palpite e a do Caio fora dos 500 (o controle positivo da ausência). — RF-09, ADR-6
- [x] `public/js/logica/cifra.js`: AES-CTR e a troca de um bit por byte escolhido; `test/cifra.test.js` confere que o AES-CTR abre o adulterado com a senha mudada, que o AES-GCM o recusa e que, sem troca, os dois abrem. — RF-10
- [x] `python/codigos/nivel_4/`: `erro.py` (AES-CTR sem conferência) e `correcao.py` (AES-GCM com `InvalidTag`), cobertos pelo `test_codigos.py`. — RF-04
- [x] `public/nivel-4.html` e `public/js/paginas/nivel-4.js`: o ataque aos dois cofres, "Pular para o fim" com a estimativa, "Medir neste aparelho" e a adulteração dos doze bytes. — RF-09, RF-10, RF-03
- [x] `public/licencas.html`: o código, a lista de palavras e as contas sob a Apache-2.0; a `hash-wasm` e as duas fontes com origem, versão, arquivo e licença completa. — RF-13, RNF-03
- [x] `e2e/nivel-4.spec.js`, nos três motores: a Dora cai no 237º palpite; "Pular" no cofre do Caio estima com a conta; a tabela de custos é preenchida; o AES-CTR abre o adulterado e o AES-GCM recusa; sem Worker, o erro do RF-03; nenhuma violação de CSP com o WebAssembly no Worker. — RF-09, RF-10, RF-03, ADR-8
- [x] `nivel-4.html` e `licencas.html` iguais ao desenho de referência, a 390 e 1280 px, nos dois temas, em cada estado, elemento por elemento. — RNF-09
- [x] `CLAUDE.md` e `docs/stack.md`: a primeira dependência que vai ao navegador e o `pnpm vendor` depois de cada atualização dela. — ADR-2
- [x] Portão.

## Etapa 6 — Nível 5

Bloqueada por: Etapa 2.
PR: 1 de 1.

- [x] `public/js/logica/protecoes.js` com `test/protecoes.test.js`: para cada problema e cada combinação de proteções, "Falha", "Ajuda" ou "Resolve", a contagem dos resolvidos e o texto do status; a senha mais longa não muda nada; visto falhando com uma regra invertida. — RF-11
- [x] `python/codigos/nivel_5/`: `erro.py` (preenche sem conferir o endereço) e `correcao.py` (recusa endereço diferente), cobertos pelo `test_codigos.py`. — RF-04
- [x] `public/nivel-5.html` e `public/js/paginas/nivel-5.js`: os três problemas encenados, o aviso de que nada roda de verdade, as cinco proteções e a tabela. — RF-11, RF-02
- [x] `e2e/nivel-5.spec.js`: cada problema mostra o resultado; sem proteção, nada se resolve; com todas, a tabela e o visor batem com `protecoes.js`. — RF-11
- [x] `nivel-5.html` igual ao desenho de referência, a 390 e 1280 px, nos dois temas, em cada estado, elemento por elemento. — RNF-09
- [x] Portão. — Prettier, ESLint e `tsc` verdes; 361 testes no `node:test`; 149 no navegador (Chromium local; os três motores no CI); 51 no `pytest`.

## Etapa 7 — Guia do gerenciador

Bloqueada por: Etapa 0.
PR: 1 de 1.

- [x] `public/js/logica/perguntas.js` com `test/perguntas.test.js`: as fichas, o "N de 6", as perguntas sem resposta e o texto do status em cada mistura de sim, não e não sei. — RF-12
- [x] `public/gerenciador.html` e `public/js/paginas/gerenciador.js`: as seis perguntas, o cofre das fichas, "Limpar as respostas" com o foco na primeira pergunta e a barra presa no pé quando as fichas saem de vista; sem JavaScript, as perguntas e o aviso da contagem. — RF-12, RF-02
- [x] `e2e/gerenciador.spec.js`: cada resposta muda a ficha e o visor; seis "sim" levam aos passos; limpar volta ao início; a barra aparece ao rolar, na largura da tela a 390 px e na coluna a 1280 px. — RF-12
- [x] `gerenciador.html` igual ao desenho de referência, a 390 e 1280 px, nos dois temas, em cada estado, elemento por elemento. — RNF-09
- [x] Portão. — Prettier, ESLint e `tsc` verdes; 383 testes no `node:test`; 164 no navegador (Chromium local; os três motores no CI); 53 no `pytest`.

## Etapa 8 — Fechamento

Bloqueada por: Etapas 1, 3, 5, 6 e 7.
PR: 1 de 1.

- [x] `e2e/links.spec.js`: todo link interno de toda página leva a uma página que existe, e cada nível liga ao seguinte e ao anterior (o 5 ao gerenciador, o 1 ao início, e o fim do 5 também volta ao início, Desvio 8). — RF-01
- [x] Os dois README: o que o site faz, as páginas e como rodá-lo localmente. — RF-01, RNF-01
- [x] Conferência da rastreabilidade (todo RF e ADR citado existe, todo RF tem tarefa) e conferência de aderência do site contra os requisitos (Desvios 8 a 11; a origem da `hash-wasm` na página de licenças corrigida). — RF-01 a RF-13
- [x] `status: concluído` nos três arquivos e no roadmap de `specs/README.md`. — RF-01 a RF-13
- [x] Portão.
