# A stack, e o porquê

Cada tecnologia que sustenta o Cofre de Vidro: o que faz, por que foi escolhida no lugar da alternativa e os poucos conceitos que valem estudar primeiro.

Este mapa não é exaustivo: o grafo completo de versões está no `pnpm-lock.yaml` e no `python/uv.lock`, e o raciocínio completo de cada decisão está nos ADRs das [specs](../specs/). Ele cobre o que existe hoje no repositório: a fundação, com o portão de qualidade, as guardas do navegador, o CI e a cadeia de suprimentos, a estrutura comum das páginas (o CSS, as fontes, o menu, a página inicial, a página de erro, a de licenças, o guia do gerenciador e os cinco níveis), com a Web Crypto e os testes no navegador, o Argon2id do nível 4, num Worker, os pares de código Python que as páginas dos níveis mostram e o deploy, com a conferência e a medição do que foi publicado.

O projeto é JavaScript sem build, mais ferramentas que rodam só na máquina de quem desenvolve:

```text
public/ (módulos ES, HTML e CSS)  ──►  o navegador carrega como está
        ▲
        │ os mesmos módulos
test/*.test.js (node:test, Node 26)       e2e/*.spec.js (Playwright + axe)
        ▲                                        ▲
        │ conferidos por                         │ as páginas servidas por e2e/servidor.mjs,
Prettier · ESLint (com as guardas) · tsc (JSDoc) │ no Chromium, no Firefox e no WebKit
        │                                        │
        ▼                                        ▼
pre-commit · job `qualidade` do CI · hook `Stop`   job `navegador` do CI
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

## Páginas

### HTML e CSS escritos à mão, com a CSP na própria página

Cada página de `public/` é um HTML completo, com o mesmo cabeçalho e o mesmo rodapé, e o CSS é dividido por papel (`site.css` para o que é comum, `cofre.css` para o cofre de vidro em 3D, uma folha por grupo de páginas). O tema claro ou escuro segue o do sistema pelo `light-dark()` dos tokens de cor. A política de segurança de conteúdo (CSP) vem num `<meta http-equiv>` logo depois do `charset`: só a própria origem, sem estilo nem script inline. Folhas, fontes, ícones e links usam caminho a partir da raiz (`/css/site.css`), porque a página de erro é servida em qualquer endereço. `test/paginas.test.js` lê cada HTML e confere a CSP, os caminhos, os metadados e o cabeçalho e o rodapé iguais. O menu também funciona sem JavaScript: no celular, o painel é um `popover` nativo; no desktop, o "Níveis" é um `<details>`. O módulo `js/paginas/site.js` só acrescenta fechar o suspenso com Esc, com um clique fora ou quando o foco sai dele.

**Por que este:** o arquivo do repositório é o que o navegador recebe, e a página funciona sem JavaScript. Alternativas descartadas: um gerador que monta as páginas a partir de partes, e o cabeçalho montado por JavaScript. Trade-off: mudar o cabeçalho é mudar todas as páginas; o teste diz qual ficou para trás.

**Estudar:** `Content-Security-Policy` e as diretivas `default-src` e `script-src`, `light-dark()` e `color-scheme`, o atributo `popover`, `prefers-reduced-motion` e `forced-colors`.

**Docs:** [MDN: Content Security Policy](https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Guides/CSP).

### Cabeçalhos de segurança no `_headers`

O `public/_headers` diz que cabeçalhos a hospedagem manda em cada resposta: a CSP das páginas mais `frame-ancestors 'none'` (que impede outro site de embutir a página e só vale como cabeçalho), HTTPS obrigatório por um ano, o tipo do arquivo sem adivinhação, nenhum `Referer`, os recursos do aparelho desligados e os arquivos fechados a outra origem. O `js/argon2-trabalhador.js` tem uma regra própria: um Worker segue a CSP da resposta do arquivo dele, e compilar WebAssembly pede `'wasm-unsafe-eval'`. A permissão fica só ali, e renomear o arquivo sem mudar a regra quebra o nível 4. O `scripts/hospedagem.mjs` lê o arquivo, e o `e2e/servidor.mjs` manda os mesmos cabeçalhos, então os testes no navegador rodam com a política que vai ao ar.

**Por que este:** os cabeçalhos ficam num arquivo do repositório, revisados por PR e testados antes do deploy. Alternativas descartadas: liberar o WebAssembly no site inteiro, que daria às páginas uma permissão que nenhuma usa, e só a `<meta>`, que não tem `frame-ancestors` nem alcança o Worker. Trade-off: o formato é da Cloudflare, e o leitor daqui aceita só a parte que o site usa; o resto ele recusa com erro.

**Estudar:** `frame-ancestors`, `'wasm-unsafe-eval'`, `Strict-Transport-Security`, `Permissions-Policy`, `Cross-Origin-Resource-Policy`.

**Docs:** [Cloudflare: `_headers` (em inglês)](https://developers.cloudflare.com/workers/static-assets/headers/), [MDN: cabeçalhos HTTP](https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Reference/Headers).

### Familjen Grotesk e Martian Mono, servidas pelo site

A Familjen Grotesk é a fonte do texto; a Martian Mono, a das senhas, do código e dos papéis do cofre. As duas são as versões variáveis do repositório google/fonts (licença OFL 1.1), convertidas para woff2 e reduzidas aos caracteres latinos com o `pyftsubset` do `fonttools`: um arquivo só cobre todos os pesos. O comando e a origem estão em [scripts/reduzir-fontes.md](../scripts/reduzir-fontes.md).

**Por que este:** a CSP recusa fonte de outra origem, e o arquivo reduzido pesa uma fração do original (18 KB e 37 KB). Alternativas descartadas: o TTF inteiro e a fonte do sistema. Trade-off: um caractere fora do recorte cai na fonte reserva.

**Estudar:** `@font-face` com `font-weight` e `font-stretch` em faixa (fonte variável), `font-display: swap`, woff2.

**Docs:** [MDN: fontes variáveis (em inglês)](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Fonts/Variable_fonts).

### Web Crypto

A criptografia dos cofres vem da `crypto.subtle` do navegador: o `js/logica/cifra.js` deriva a chave da senha mestra com PBKDF2-SHA-256 e cifra e decifra as contas com AES-GCM, e o ataque do nível 3 sabe que errou o palpite quando o AES-GCM recusa decifrar. No nível 4, a chave vem do Argon2id da `hash-wasm`, e a mesma `crypto.subtle` abre o cofre com ela; a adulteração cifra as contas também com AES-CTR, que não confere nada e abre o arquivo mudado sem aviso. A mesma interface existe no Node, então os testes trancam e abrem cofres com o mesmo arquivo que a página carrega. Os cofres são gerados em Python (`python/gerar_cofres.py`, com a `cryptography`) e abertos nos testes em JavaScript (`test/cofres.test.js`): os dois lados concordam ou o teste reprova.

**Por que esta:** o projeto nunca escreve um algoritmo criptográfico, e a Web Crypto já vem no navegador, sem nada a baixar nem a fixar. Alternativa descartada: uma biblioteca de PBKDF2 em JavaScript, que seria código de outra origem a mais. Trade-off: a interface é toda assíncrona, e um navegador sem ela não roda o ataque (o RF-03 mostra o erro).

**Estudar:** `importKey`, `deriveKey` e `decrypt` da `SubtleCrypto`, o sal e as iterações do PBKDF2, a etiqueta do AES-GCM e o contador do AES-CTR.

**Docs:** [MDN: SubtleCrypto](https://developer.mozilla.org/pt-BR/docs/Web/API/SubtleCrypto).

### `hash-wasm`, o Argon2id num Worker

A Web Crypto não tem Argon2id, e o nível 4 o usa: ele vem da `hash-wasm`, só o arquivo do Argon2id (`argon2.umd.min.js`, cerca de 30 KB, em WebAssembly). É a única dependência que vai ao navegador. Ela entra pelo pnpm, em `dependencies` com a versão exata, e o `pnpm vendor` (`scripts/vendor.mjs`) copia o arquivo e a licença do pacote instalado para `public/vendor/hash-wasm/`; o `test/vendor.test.js` compara o sha256 de cada cópia com o do pacote. O `public/js/argon2-trabalhador.js`, um Worker clássico, a carrega com `importScripts` e deriva uma chave por mensagem, medindo o tempo lá dentro, para a página continuar respondendo durante o ataque.

**Por que esta:** em WebAssembly, o Argon2id fica perto da velocidade nativa, e o tempo que a página mede é o custo real de um palpite. Alternativas descartadas: a `@noble/hashes`, em JavaScript puro, que a própria biblioteca diz rodar cerca de 5 vezes mais devagar que o nativo e que exageraria a proteção; a `argon2-browser`, sem versão nova desde 2021; e uma CDN, que o site não usa. Trade-off: um passo à mão, `pnpm vendor`, depois de cada atualização dela, que o teste cobra; e a licença dela e a do Argon2 do Go, em que o código dela se baseia, vão na `licencas.html`, com a versão que o `test/paginas.test.js` confere contra o `package.json`.

**Estudar:** os parâmetros do Argon2id (memória, passadas, vias), Worker clássico e `importScripts`, `postMessage`.

**Docs:** [hash-wasm (em inglês)](https://github.com/Daninet/hash-wasm), [MDN: Web Workers](https://developer.mozilla.org/pt-BR/docs/Web/API/Web_Workers_API).

---

## Ferramentas de desenvolvimento

### Node 26 e `node:test`

O Node só roda as ferramentas e os testes; ele não está no site. O executor nativo (`node --test`) acha os arquivos `test/*.test.js` e roda sem instalar nada; `--experimental-test-coverage` dá a cobertura. O `engines` do `package.json` pede Node 26 ou mais novo, e o CI usa a mesma versão.

**Por que este:** vem com o Node, não acrescenta dependência e roda os módulos ES sem configuração. Alternativas descartadas: Vitest e Jest, que trariam uma árvore grande de dependências. Trade-off: menos recursos de relatório e de mock.

**Estudar:** `describe`/`it`, `node:assert/strict`, tabelas de casos (um array de pares entrada/saída percorrido num laço).

**Docs:** [Node.js: test runner](https://nodejs.org/api/test.html).

### Playwright e axe-core

O Playwright abre as páginas num navegador de verdade e testa o que o `node:test` não alcança: a CSP aplicada, os pedidos de rede, o foco pelo teclado, a página sem JavaScript, a largura de 360 px e os links entre as páginas. O `playwright.config.mjs` sobe o `e2e/servidor.mjs`, que serve `public/` com os endereços da hospedagem (a página sem `.html`, o `404.html` a endereço desconhecido) e os cabeçalhos do `_headers`, e todo pedido a outra origem é cortado e reprova o teste. O `@axe-core/playwright` passa o axe nas regras da WCAG 2.2 AA, nos temas claro e escuro. No CI rodam o Chromium, o Firefox e o WebKit; localmente, `pnpm test:navegador` roda só o Chromium, e `NAVEGADORES=todos pnpm test:navegador`, os três.

**Por que este:** quase todo o código do site é ligação com a página, e um DOM simulado (jsdom) não tem Web Crypto, Worker, WebAssembly, CSP nem leiaute. O WebKit cobre o motor do Safari. Trade-off: o job do CI baixa três navegadores e leva minutos.

**Estudar:** `page.goto` e os localizadores (`getByRole`), `expect(...).toBeFocused()`, `page.route`, `emulateMedia`, o relatório do axe (`violations`).

**Docs:** [Playwright](https://playwright.dev/docs/intro), [axe-core](https://github.com/dequelabs/axe-core).

### pnpm 12

O gerenciador de pacotes. A versão fica no campo `packageManager` do `package.json`, e o CI a lê de lá. A configuração mora em `pnpm-workspace.yaml`: `minimumReleaseAge` de uma semana, a mesma espera do Dependabot. Só uma dependência vai ao navegador, a `hash-wasm`, copiada para `public/` pelo `pnpm vendor`; as outras são de desenvolvimento.

**Por que este:** lockfile estrito e o `minimumReleaseAge`, que dá ao `pnpm install` a mesma espera de uma semana do Dependabot: uma versão recém-publicada pode estar quebrada ou comprometida no dia em que sai.

**Estudar:** `pnpm install --frozen-lockfile` (o que o CI roda), `pnpm audit`, `minimumReleaseAge`.

**Docs:** [pnpm](https://pnpm.io/pt/).

### ESLint 10 e as guardas do navegador

Encontra erro de lógica no código (variável não definida, `==` no lugar de `===`, `var`). A configuração em `eslint.config.mjs` separa os globais do navegador (`public/`), os do Worker do Argon2id (`public/js/argon2-trabalhador.js`, um script clássico) e os do Node (o resto), e ignora a cópia da biblioteca em `public/vendor/`. Em `public/`, ela traz as guardas do navegador, feitas só com regras do próprio ESLint: `no-restricted-properties`, `no-restricted-globals` e `no-restricted-syntax` recusam montar HTML a partir de texto, abrir qualquer conexão de rede e guardar dado no navegador (`localStorage`, `sessionStorage`, IndexedDB e cookie), e `no-eval`, `no-new-func` e `no-implied-eval` recusam executar código montado de texto. `Worker` fica permitido. `test/guardas-lint.test.js` confere cada regra pela API do ESLint.

**Por que este:** é o linter padrão do ecossistema, e as regras do núcleo falham no pre-commit, antes da revisão, sem acrescentar dependência. Alternativa descartada: um plugin de segurança de terceiros. Trade-off: o lint pega o uso direto, não o disfarçado (uma propriedade montada por texto); no navegador, quem barra o resto é a política de segurança de conteúdo (CSP).

**Estudar:** configuração flat (`eslint.config.mjs`), `globals`, `no-restricted-properties`, `no-restricted-globals` com `checkGlobalObject`, seletores AST no `no-restricted-syntax`.

**Docs:** [ESLint](https://eslint.org/docs/latest/).

### Prettier 3

Formata JavaScript, JSON, YAML e Markdown. O `pnpm format:check` falha se algum arquivo estiver fora do padrão e o `pnpm format` corrige.

**Por que este:** acaba com a discussão de estilo e deixa o diff do PR só com mudança de verdade.

**Estudar:** `.prettierrc.json`, `.prettierignore`, a diferença entre `--check` e `--write`.

**Docs:** [Prettier](https://prettier.io/docs/).

---

## Os pares Python

### Python 3.15, uv, ruff e pytest

Cada nível mostra dois trechos de Python, um com o erro que o nível ataca e outro com a correção. Os trechos são arquivos de `python/codigos/` (`nivel_1/erro.py`, `nivel_1/correcao.py`…), iguais caractere por caractere ao que a página mostra. O `python/test_codigos.py` roda cada um com `runpy`, numa pasta temporária, e confere o que ele deixou, nos arquivos gravados ou nas variáveis: o erro deixa a senha legível, ou legível sem chave, a correção não. O `python/test_fontes.py` lê o mapa de caracteres das duas fontes de `public/fontes/` e confere que todo caractere do texto das páginas tem glifo. O `uv` instala o Python de `python/.python-version` e as dependências do `python/uv.lock`; o `ruff` faz o lint e a formatação. Nada de Python vai ao navegador: tudo roda no job `python` do CI.

**Por que este:** um trecho errado na tela é o defeito mais caro de um site que ensina; executado no CI, ele não fica errado em silêncio. A conferência mora no teste e não no trecho, porque um `assert` no código da página seria ruído na lição. Alternativas descartadas: um passo no job `qualidade`, que obrigaria quem só mexe no JavaScript a instalar Python, e trechos sem execução. Trade-off: dois ecossistemas no Dependabot e um check a mais. Sem mypy: anotação de tipo nos trechos atrapalharia a lição. O `exclude-newer` do `pyproject.toml` dá ao `uv lock` a mesma espera de uma semana do pnpm.

**Estudar:** `runpy.run_path` com `init_globals`, `tmp_path` e `monkeypatch.chdir` do pytest, `uv sync --locked`, `exclude-newer`.

**Docs:** [uv](https://docs.astral.sh/uv/), [ruff](https://docs.astral.sh/ruff/), [pytest](https://docs.pytest.org/).

### `cryptography`

A biblioteca que os trechos corrigidos importam: o AES-GCM dos níveis 1 a 4 vem do `AESGCM` dela, o Argon2id da correção do nível 3, do `Argon2id`, e o AES-CTR do erro do nível 4, do `Cipher`. O `python/gerar_cofres.py` também a usa para gerar os cofres. Ela não vai ao navegador; o site cifra pela Web Crypto.

**Por que este:** é a biblioteca de criptografia de referência do Python, mantida pela PyCA, e o projeto nunca escreve um algoritmo próprio. Alternativa descartada: PyCryptodome, menos usada e com uma API mais baixa.

**Estudar:** AES-GCM (o IV de 12 bytes que nunca se repete com a mesma chave e a etiqueta que recusa o arquivo adulterado), `os.urandom`.

**Docs:** [cryptography](https://cryptography.io/en/latest/hazmat/primitives/aead/).

---

## Automação e segurança

### GitHub Actions

O CI tem o job `qualidade` (Prettier, ESLint, `tsc` e testes: a mesma sequência do pre-commit), o job `seguranca` (`pnpm audit --audit-level high`: só severidade alta ou crítica reprova), o job `navegador` (os testes do Playwright nos três motores) e o job `python` (ruff e pytest em `python/`). Toda `uses:` é fixada por SHA de commit, com a versão no comentário, e o runner é `ubuntu-26.04`, nunca `ubuntu-latest`. Os jobs `qualidade`, `seguranca`, `navegador` e `python` são checks exigidos para o merge na `main`.

**Por que este:** é grátis em repositório público e fica ao lado do código. Fixar por SHA impede que uma tag movida troque o código que roda no CI sem ninguém ver.

**Estudar:** `on: pull_request`, `permissions: contents: read`, `persist-credentials: false`, pin por SHA.

**Docs:** [GitHub Actions](https://docs.github.com/pt/actions).

### Cloudflare Workers Static Assets e `wrangler`

A hospedagem: a Cloudflare serve a pasta `public/` como está, sem código de servidor, em [cofre-de-vidro.ryanmorais.com.br](https://cofre-de-vidro.ryanmorais.com.br). O `wrangler.json` diz o endereço, a pasta e a página de erro, e o `public/_headers`, os cabeçalhos. O `deploy.yml` publica com o `wrangler`, a ferramenta de linha de comando da plataforma, depois que o CI termina verde na `main`, e em seguida compara o site no ar com o repositório (`scripts/conferir-hospedagem.mjs`). Os segredos `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` ficam no ambiente `producao` do GitHub, restrito à `main`, e entram só no passo que publica.

A plataforma acrescenta os cabeçalhos `NEL` e `Report-To`: quando um pedido ao site falha na rede, o navegador de quem visita avisa a Cloudflare. Esse relatório fica ligado, para perceber quando quem visita não consegue chegar ao site, e não leva nada do que a pessoa faz nos níveis (ADR-11 da spec 003).

**Por que esta:** é gratuita para arquivo estático, e os cabeçalhos e a página de erro são configurados em arquivo. Alternativas descartadas: o GitHub Pages, que não deixa definir cabeçalhos, e a ação oficial do `wrangler`, mais um código de terceiros junto do segredo. Trade-off: o `wrangler` vem por `npx`, com versão fixa e carência de 7 dias, para a árvore dele não entrar nas dependências do projeto; o Dependabot não o vê, e a versão é revisada à mão.

**Estudar:** `on: workflow_run`, ambientes e segredos do GitHub Actions, `concurrency` com `queue`, `npx` com versão fixa.

**Docs:** [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/), [Wrangler](https://developers.cloudflare.com/workers/wrangler/), [ambientes do GitHub](https://docs.github.com/pt/actions/concepts/workflows-and-actions/deployment-environments).

### Lighthouse CI

Depois de cada deploy, mede a página inicial e a do nível 4 no endereço público, três vezes no celular e três no desktop. O run reprova se a acessibilidade ficar abaixo de 100 ou se a abertura da página passar de 150 kB; desempenho, boas práticas e SEO abaixo de 90 só avisam. Os limites estão em `.github/lighthouse/`, e os relatórios ficam no run por 14 dias.

**Por que este:** mede o que chega a quem visita, com a compressão e os cabeçalhos da hospedagem, que o servidor local não reproduz por inteiro. Reprova só pelas duas medidas que não variam de uma rodada para outra. Trade-off: cada versão traz um Lighthouse diferente, e subir pede conferir os limites.

**Estudar:** `median-run`, `total-byte-weight`, a diferença entre os formatos celular e desktop.

**Docs:** [Lighthouse CI](https://github.com/GoogleChrome/lighthouse-ci).

### CodeQL e `dependency-review`

O CodeQL analisa o JavaScript e os próprios workflows em busca de padrões de vulnerabilidade, em todo PR e uma vez por semana. O `dependency-review` avisa no PR quando uma dependência nova traz vulnerabilidade conhecida de severidade alta ou crítica. Os dois informam e não são checks exigidos.

**Por que estes:** são as ferramentas de segurança do próprio GitHub, grátis em repositório público, e o resultado aparece no PR e na aba Security sem serviço externo. Ficam fora dos checks exigidos porque um alerta novo travaria até o PR que o conserta.

**Estudar:** a aba Security do GitHub, o que é um alerta de code scanning.

**Docs:** [CodeQL e code scanning](https://docs.github.com/pt/code-security/code-scanning).

### `pip-audit` semanal

Toda segunda, 09:00 de São Paulo, o `pip-audit.yml` exporta o `python/uv.lock` e procura CVE conhecida em cada pacote. O `pip-audit` sai com erro em qualquer aviso e não informa a severidade; o `python/auditoria_severidade.py` lê o relatório, consulta a severidade de cada aviso no OSV e só reprova em alta, crítica ou desconhecida: a régua de alta e crítica do `pnpm audit` do job `seguranca`, com a desconhecida reprovando também. Um pacote que o `pip-audit` pula também reprova, porque ninguém o conferiu.

**Por que este:** o CI só roda em PR e em push, e o Dependabot nem sempre abre o PR de correção; sem a agenda, uma CVE publicada depois do último PR passaria sem aviso. Roda por `uvx`, fora do lock, com a mesma espera de 7 dias das dependências. Alternativa descartada: o `uv audit`, ainda novo. Trade-off: o filtro depende da API do OSV, e uma consulta que falha vira severidade desconhecida, que reprova.

**Estudar:** `uv export`, o formato JSON do `pip-audit`, os registros GHSA e PYSEC no OSV.

**Docs:** [pip-audit](https://github.com/pypa/pip-audit), [OSV](https://osv.dev/).

### Dependabot

Abre um PR por semana (domingo, 09:00, horário de Brasília) para as dependências do pnpm, outro para as do `uv` em `python/` e outro para as Actions, com as atualizações minor e patch agrupadas. Versão nova espera sete dias antes de ser proposta; major vem em PR separado.

**Por que este:** os SHAs fixados das Actions envelhecem sozinhos; sem o Dependabot ninguém os atualiza. A espera dá tempo de uma versão quebrada ou comprometida ser retirada.

**Estudar:** `groups`, `cooldown`, a diferença entre atualização de versão e de segurança.

**Docs:** [Dependabot](https://docs.github.com/pt/code-security/dependabot).

---

## Peças menores

| Peça                              | Para quê                                                                                                                                                            |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@eslint/js`                      | Preset `recommended` do ESLint.                                                                                                                                     |
| `globals`                         | Lista dos globais do navegador e do Node para o `no-undef`.                                                                                                         |
| `@types/node`                     | Tipos do Node para o `tsc` entender `node:test` e `node:assert`.                                                                                                    |
| `fonttools`                       | O `pyftsubset` que reduz as fontes ao latim ([scripts/reduzir-fontes.md](../scripts/reduzir-fontes.md)); em `python/`, lê o mapa de caracteres no `test_fontes.py`. |
| `scripts/conferir-hospedagem.mjs` | Compara cada arquivo do site no ar com `public/`: bytes, tipo, cabeçalhos e cache. Só usa o `fetch` e os módulos do Node. Roda com `pnpm hospedagem:conferir`.      |
| `.githooks/`                      | Hook de pre-commit versionado: o mesmo portão do CI. Ativa com `git config core.hooksPath .githooks`.                                                               |
| `.claude/`                        | Hooks do Claude Code: formatam o arquivo editado, bloqueiam a edição manual do `pnpm-lock.yaml` e rodam ESLint e `tsc` no fim do turno.                             |
| `.gitattributes`                  | Fim de linha `LF` em todo arquivo de texto, no Windows e no Linux; `public/vendor/` fica como o pacote, byte a byte.                                                |
| `docs/images/`                    | Logo oficial em SVG (conferido por `test/logo.test.js`), imagem de social preview e demonstração dos README (GIF do ataque do nível 3 e a tela parada dele).        |

---

## O que deliberadamente não está na stack

- **Empacotador (Vite, esbuild, webpack):** o site carrega os módulos como estão, e quem estuda lê no navegador o mesmo arquivo do repositório.
- **Framework de interface (React, Vue, Svelte):** exigiria build e peso que o projeto não tem.
- **Plugin de segurança para o ESLint:** as guardas do navegador cabem nas regras do núcleo, sem dependência a mais.
- **Vitest e Jest:** o `node:test` cobre os testes sem dependência.
- **OpenSSF Scorecard:** num site sem release, parte da nota não se aplica, e o ganho não paga o workflow.
- **CDN de terceiros e Google Fonts:** nada do site vem de outro servidor; a guarda de rede do lint recusa o `import` de endereço externo, e a CSP de cada página recusa fonte, estilo e script de fora.
- **jsdom:** um DOM simulado não tem Web Crypto, Worker, CSP nem leiaute; o Playwright testa num navegador de verdade.
