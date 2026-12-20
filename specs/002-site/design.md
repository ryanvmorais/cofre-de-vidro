---
feature: O site, com a página inicial, os cinco cofres, o guia do gerenciador, as licenças e a página de erro
status: concluído
date: 2026-12-18
related:
  - 002-site/requirements.md
  - 002-site/tasks.md
origin: concepção
---

# 002 — O site — Design

## Visão geral da abordagem

O site é um conjunto de páginas HTML estáticas em `public/`, cada uma com o seu CSS e um módulo ES próprio, carregados como estão. A lógica de cada nível (montar a lista de palpites, estimar o tempo, desfazer um disfarce, decidir o que uma proteção resolve) vive em módulos puros, sem DOM, que o `node:test` importa sem transformação. A ligação com a página (botões, visor, cofre, região de status) fica em módulos separados, testados num navegador de verdade pelo Playwright.

A criptografia vem de dois lugares. PBKDF2, AES-GCM e AES-CTR vêm da Web Crypto, igual no navegador e no Node. O Argon2id vem da `hash-wasm`, cujo arquivo do Argon2id é copiado do pacote para `public/vendor/` e roda num Worker. Os cofres fictícios são gerados por um script Python com a biblioteca `cryptography`, e os testes em JavaScript os abrem. Os trechos de Python mostrados nas páginas são arquivos de `python/`, executados no CI. Cada página declara uma CSP estrita por `<meta>`, e o site não faz conexão de rede, não carrega nada de outra origem e não guarda nada.

## Layout de módulos / componentes

```text
public/
  index.html  nivel-1.html … nivel-5.html  gerenciador.html  licencas.html  404.html
  favicon.svg  apple-touch-icon.png  social.png
  css/
    site.css                    cores, tipos, cabeçalho, menu, sala do cofre e rodapé
    cofre.css                   o cofre de vidro em 3D e os estados dele
    nivel.css                   o padrão dos níveis: etapas, visor, status, código
    inicio.css                  a página inicial e a faixa dos cinco cofrinhos
    cofres.css                  as portas dos níveis 1, 2, 4 e 5 e as peças que só eles usam
    paginas.css                 gerenciador, licenças e erro
  fontes/
    familjen-grotesk/           FamiljenGrotesk-latin.woff2 e OFL.txt
    martian-mono/               MartianMono-latin.woff2 e OFL.txt
  vendor/hash-wasm/             argon2.umd.min.js e LICENSE, copiados do pacote
  js/
    logica/                     módulos puros, sem DOM
      palavras.js               as 100 palavras e os finais de cada nível
      palpites.js               monta a lista de palpites e a conta que a descreve
      tempo.js                  formata e estima tempos a partir de medições
      cifra.js                  PBKDF2, AES-GCM e AES-CTR pela Web Crypto; troca de bytes
      esconderijo.js            nível 1: monta a pilha de arquivos e a busca pelo conteúdo
      disfarce.js               nível 2: Base64, hexadecimal, inversão, bits e o atacante
      protecoes.js              nível 5: o que cada proteção faz a cada problema
      perguntas.js              gerenciador: fichas, contagem e texto do status
    dados/
      cofres.js                 sal, IV e cifrado de cada cofre, em Base64 (gerado)
      arquivos.js               o conteúdo em texto dos níveis 1 e 2
    paginas/                    ligação com a página
      site.js                   menu: fecha o "Níveis" com Esc e clique fora
      nivel.js                  padrão comum: etapas, botão de ação, visor, status, rolagem
      cofre.js                  estados e animação do cofre (fase em body[data-fase])
      nivel-1.js … nivel-5.js  gerenciador.js
    argon2-trabalhador.js       Worker clássico: importScripts do vendor, uma derivação por mensagem
python/
  pyproject.toml  uv.lock  .python-version
  codigos/nivel_1/erro.py  codigos/nivel_1/correcao.py  …  nivel_5
  gerar_cofres.py               gera public/js/dados/cofres.js
  test_codigos.py               executa cada trecho e confere o resultado
  test_fontes.py                confere que as fontes cobrem os caracteres do site
scripts/
  vendor.mjs                    copia o Argon2id da hash-wasm para public/vendor/
  reduzir-fontes.md             o comando do fonttools que gera os .woff2
e2e/
  servidor.mjs                  servidor estático local de public/, com o 404
  *.spec.js                     uma por página, mais CSP, rede e acessibilidade
test/
  cifra.test.js  palpites.test.js  tempo.test.js  disfarce.test.js  esconderijo.test.js
  protecoes.test.js  perguntas.test.js  cofres.test.js  paginas.test.js  vendor.test.js
playwright.config.mjs
```

## Modelo de dados

| Dado              | Forma                                                                                                   | Onde                            |
| ----------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Conta             | `[servico, usuario, senha]`, três `string`                                                              | conteúdo de todo cofre          |
| Cofre PBKDF2      | `{ sal, iv, cifrado }` em Base64, `iteracoes: 1000`                                                     | `dados/cofres.js`, nível 3      |
| Cofre Argon2id    | `{ sal, iv, cifrado }` em Base64, `memoria: 19456`, `passadas: 2`, `vias: 1`, `bytes: 32`               | `dados/cofres.js`, níveis 4 e 5 |
| Lista de palpites | `{ palpites: string[], conta: string }`, a conta em texto ("100 palavras × (sem final + 4 finais) × 2") | `logica/palpites.js`            |
| Resultado         | `{ abriu: boolean, posicao: number \| null, total: number, ms: number, estimado: boolean }`             | retorno dos ataques             |
| Fase da página    | `fechado`, `atacando`, `aberto`, `resistiu`, `erro`, em `body[data-fase]`; `semjs` no carregar          | `paginas/cofre.js`              |
| Resposta do guia  | `"sim" \| "nao" \| "naosei" \| null`, uma por pergunta, seis no total                                   | `logica/perguntas.js`           |

Os cofres são os do desenho de referência: o da Dora (senha mestra `girassol123`) e o do Caio (`varanda-tijolo-neblina-garfo-apito`), quatro contas inventadas cada; o nível 3 tranca na hora um cofre novo com outras quatro. A lista do nível 4 tem 500 palpites (100 palavras × os finais `""`, `1`, `123`, `12`, `1234`), e a senha da Dora é o 237º.

## Componentes

### Páginas e estrutura comum

Cada página é um HTML completo, escrito à mão, com o mesmo cabeçalho e o mesmo rodapé (ADR-3). O `<head>` abre com o `<meta charset>` e a CSP (ADR-8), seguidos de título, descrição, `og:*` com a imagem social, ícones e as folhas de estilo. O código Python de cada nível é HTML estático (`<pre><code data-codigo="nivel-1/erro">`), visível sem JavaScript. O `<noscript>` de cada nível traz o aviso do RF-02, e o cofre começa com o conteúdo embaralhado e o botão desabilitado; o módulo da página habilita o botão quando carrega.

### Lógica pura (`public/js/logica/`)

Cada módulo exporta funções sem efeito colateral, com JSDoc completo. As que medem tempo recebem o relógio por parâmetro (`agora = () => performance.now()`), e os testes injetam um relógio falso. As que rodam um laço longo (os ataques do nível 3) recebem a função que cede a vez ao navegador, para a página passar `requestAnimationFrame` e o teste, uma promessa resolvida.

### Ataques e Worker

O nível 3 ataca na própria página: a cada palpite, `cifra.js` deriva a chave com PBKDF2 e tenta o AES-GCM, e a etiqueta que bate marca o palpite certo. Com 600.000 iterações, `tempo.js` mede três palpites e estima o total com a conta à vista, e o palpite certo é conferido de verdade (RF-08).

O nível 4 manda cada palpite ao `argon2-trabalhador.js`, que deriva a chave com a `hash-wasm`, mede o tempo da derivação e devolve a chave; a página tenta o AES-GCM. Um Worker só, um palpite por vez, para que "Pular para o fim" interrompa entre dois palpites (RNF-08). A primeira resposta de cada Worker tem um prazo de 20 s; vencido, a página encerra o Worker, avisa e cria outro na nova tentativa (RF-03).

### Cofre de vidro (`paginas/cofre.js`, `cofre.css`)

O cofre é CSS 3D sobre HTML, sem imagem. A fase da página, em `body[data-fase]`, decide o que o CSS mostra: a porta, os pinos, a barra, o visor e o papel. O aro do disco do nível 3 é montado com `createElementNS`, sem `innerHTML`.

### Pares Python (`python/`)

Cada nível tem `erro.py` e `correcao.py`, iguais caractere por caractere ao que a página mostra. O `test_codigos.py` roda cada trecho com `runpy` numa pasta temporária e confere o resultado: o erro guarda a senha legível ou aceita o arquivo adulterado, e a correção não guarda a senha legível ou recusa o arquivo adulterado (ADR-12). O `gerar_cofres.py` usa a mesma biblioteca para gerar os cofres.

### Desenho

O desenho de referência é um rascunho das páginas em HTML e CSS, feito antes do site, que cobre 390 e 1280 px, os temas claro e escuro e o alto contraste, estado por estado. Ele e o comparador, o script que mede cada página contra ele elemento por elemento, ficam fora do repositório. Para mudar uma página, valem as decisões abaixo e o CSS publicado em `public/css/`:

- **Ideia.** A sala do cofre ocupa o topo de cada página, sempre escura; abaixo dela a página é clara e quieta. O coral aparece num lugar só: no cofre que caiu.
- **Cofre.** De vidro, em 3D só com CSS: pinos redondos com guias, blocos de encaixe na lateral, dobradiças de barril, parafusos no visor e uma barra, vista pelo vidro, que liga os pinos e recua com eles antes de a porta girar. Os níveis 1 e 2 não têm tranca. Desktop: 584 × 412 px, 270 px de fundo, disco de 180 px. Abaixo de 1250 px: 316 × 404 px, 140 px de fundo, disco de 132 px.
- **Marca.** O cofre de frente, com papel à vista, disco de três hastes e pés (o ícone oficial da spec 001), a 34 px no cabeçalho.
- **Faixa dos níveis no início.** Cinco cofrinhos de vidro no mesmo traço: o 2 mostra Base64, o 4 tem porta grossa e pinos, o 5 tem a linha tracejada que leva a combinação até um papel de fora.
- **Gerenciador.** Uma ficha por pergunta no fundo do cofre: verde no sim, rachada no não, cinza no não sei. Sem resposta, a ficha fica só em relevo, de propósito: a cor chega com a resposta, e a pergunta está inteira ao lado. Quando as fichas saem de vista, uma barra presa no pé repete as fichas e o visor; no celular, na largura da tela, e no desktop, no pé da coluna das perguntas.
- **Menu.** Abaixo de 900 px, botão de três linhas que vira X e abre um `popover` nativo; a partir de 900 px, itens em linha, com "Níveis" num `<details>` suspenso.
- **Rodapé.** "Código aberto · Apache-2.0" à direita, sem link.
- **Cores** (claro / escuro): fundo `#fff` / `#061c1e`, texto `#0a2b2c` / `#dff3ee`, linha `#9fc9c0` / `#2b6664`, vidro `#d8f3ec` / `#0d3537`, código `#e6f3ef` / `#0c2c2e`, caiu `#ffe0d3` / `#57291c`, botão `#0b4a4b` / `#eafaf5`, foco `#0b7a6b` / `#6fe3cf`. A sala e o cabeçalho usam sempre as cores escuras, com foco `#8ff0de`.
- **Tipos.** Familjen Grotesk (400 a 700) no texto; Martian Mono (400 a 600, largura de 75% a 112,5%) nas senhas, no código e nos papéis, a 75% de largura nos dados. Tamanhos no desktop: cartaz 52 px, título 40, seção 32, bloco 22, corpo 16 com altura de linha 1,6, apoio 14. Abaixo de 900 px: 36, 30, 25, 20; entre 900 e 1100 px, o cartaz cai para 44.
- **Medidas.** Margem lateral `max(40px, 50vw − 600px)`, 20 px abaixo de 900 px. Cabeçalho de 72 px (60 no celular). Botão com 52 px de altura mínima e 196 px de largura mínima; alvos de toque de 44 px; foco em contorno de 3 px com 3 px de afastamento.
- **Quebra do texto.** Parágrafo, item e definição usam `text-wrap: pretty`, que não deixa uma palavra sozinha na última linha; onde o navegador não conhece o valor, a quebra é a comum. "e-mail" e "AES-GCM" do texto corrido, e o "AES-GCM" do resultado de uma etapa, levam a classe `inteira`, que não os parte no hífen.
- **Mouse.** Um sinal só, o sublinhado, no botão de ação, no menu e nas escolhas (etapa, opção, byte, palavra e "Testar"); a borda e o fundo ficam para o que está escolhido. Só com `hover: hover`.
- **Alto contraste.** O escolhido e a senha trocada levam borda ou contorno de 3 px em `Highlight`; a borda do chão toma a cor do fundo.

## Interfaces

**Endereços.** `/`, `/nivel-1.html` a `/nivel-5.html`, `/gerenciador.html`, `/licencas.html`; `404.html` para qualquer outro. Todo link, folha de estilo e script usa caminho a partir da raiz (ADR-10).

**CSP** (ADR-8), a mesma em todas as páginas:

```text
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'
```

**Worker do Argon2id.**

- Entrada: `{ id, senha, sal, memoria, passadas, vias, bytes }`, com `sal` em `Uint8Array`.
- Saída: `{ id, chave, ms }`, com `chave` em `Uint8Array` e `ms` medido dentro do Worker; ou `{ id, erro }`.

**Trechos de código.** O atributo `data-codigo="nivel-N/erro"` (ou `/correcao`) liga o bloco da página a `python/codigos/nivel_N/erro.py`.

**Scripts do `package.json`.** `vendor` (copia o Argon2id), `test:navegador` (Playwright). Os quatro do portão continuam os mesmos.

**Jobs do CI.** `qualidade` e `seguranca` continuam iguais. `python` instala o `uv` e roda `uv sync --locked`, `ruff check`, `ruff format --check` e `pytest`. `navegador` instala o Chromium, o Firefox e o WebKit do Playwright e roda `pnpm test:navegador`. Os dois novos entram como checks exigidos no ruleset `proteger-main`, depois de existirem na `main`.

## ADRs

### ADR-1 — Argon2id da `hash-wasm`

**Decisão.** O Argon2id vem da `hash-wasm` 4.13.0 (MIT), só o arquivo `argon2.umd.min.js` (cerca de 30 KB).
**Alternativas.** (a) `@noble/hashes`, em JavaScript puro, sem WebAssembly; (b) `argon2-browser`, sem versão nova desde 2021.
**Porquê.** O nível 4 mede o custo de um palpite. A própria `@noble/hashes` avisa que o Argon2id em JavaScript roda cerca de 5 vezes mais devagar que o nativo; com ela, o tempo mostrado exageraria a proteção (RNF-04). A `hash-wasm`, em WebAssembly, fica perto do nativo.
**Trade-off.** O WebAssembly exige que o contexto que o executa permita compilá-lo (ADR-8).

### ADR-2 — A biblioteca do navegador entra pelo pnpm e é copiada para `public/vendor/`

**Decisão.** A `hash-wasm` fica em `dependencies`, com versão exata. `pnpm vendor` copia o `dist/argon2.umd.min.js` e a licença do pacote instalado para `public/vendor/hash-wasm/`, e um teste compara o sha256 da cópia com o do pacote.
**Alternativas.** (a) Baixar o arquivo e guardá-lo à mão; (b) importar de uma CDN.
**Porquê.** A biblioteca continua sob Dependabot, `pnpm audit` e a espera de 7 dias; um bump sem a cópia reprova o CI. A CDN fica proibida pelo RNF-01.
**Trade-off.** Um passo manual (`pnpm vendor`) depois de cada bump, que o teste cobra.

### ADR-3 — Cabeçalho e rodapé escritos à mão em cada página

**Decisão.** Cada HTML traz o cabeçalho e o rodapé completos. Um teste confere que são iguais em todas as páginas, a menos do `aria-current` do item da página.
**Alternativas.** (a) Um gerador que monta as páginas a partir de partes, com o resultado versionado; (b) montar o cabeçalho por JavaScript.
**Porquê.** O arquivo versionado continua sendo o que o navegador recebe (RNF-01 da spec 001), e o site funciona sem JavaScript (RF-02).
**Trade-off.** Mudar o cabeçalho é mudar nove arquivos; o teste diz qual ficou para trás.

### ADR-4 — Fontes em woff2 reduzidas ao latim, servidas pelo site

**Decisão.** As fontes variáveis do repositório google/fonts (`FamiljenGrotesk[wght].ttf` e `MartianMono[wdth,wght].ttf`, OFL 1.1) são convertidas uma vez para woff2, reduzidas ao Latim Básico, Latim-1, pontuação geral e os símbolos que o site usa (`×`, `÷`, `−`, `→`, `·`). O comando do `fonttools` fica em `scripts/reduzir-fontes.md`.
**Alternativas.** (a) Servir o TTF inteiro; (b) usar a fonte do sistema.
**Porquê.** O RNF-01 proíbe a fonte de outra origem, e o TTF completo pesa várias vezes o necessário. As duas licenças não reservam nome de fonte, então a versão reduzida mantém o nome.
**Trade-off.** Um caractere novo fora do recorte cai na fonte reserva; o `test_fontes.py` cobra.

### ADR-5 — Pares Python em `python/`, com `uv`, num job próprio

**Decisão.** `python/` tem `pyproject.toml`, `uv.lock` e `.python-version` (a versão estável mais nova), com `cryptography` em dependência e `pytest`, `ruff` e `fonttools[woff]` em dev. O job `python` roda ruff e pytest. Sem mypy: os trechos são código para ler na tela, e anotação de tipo neles atrapalha a lição.
**Alternativas.** (a) Um passo no job `qualidade`; (b) não executar os trechos.
**Porquê.** Quem só mexe no JavaScript não precisa de Python; e um trecho errado na tela é o defeito mais caro de um site educativo (decisão resolvida 5).
**Trade-off.** Dois ecossistemas no Dependabot (`npm` e `uv`) e um check exigido a mais.

### ADR-6 — Cofres gerados em Python e abertos nos testes em JavaScript

**Decisão.** `python/gerar_cofres.py` gera sal, IV e cifrado de cada cofre com a `cryptography` e escreve `public/js/dados/cofres.js`. O `test/cofres.test.js` abre cada cofre com a senha dele (PBKDF2 pela Web Crypto do Node; Argon2id pela `hash-wasm`) e confere as contas, a posição da senha da Dora e a ausência da do Caio na lista.
**Alternativas.** (a) Gerar os cofres em JavaScript; (b) guardar os cofres sem o gerador.
**Porquê.** Um cofre feito em Python e aberto pelo navegador prova que os dois lados concordam, que é o que o código na tela ensina.
**Trade-off.** Regerar os cofres muda o arquivo inteiro, porque sal e IV são sorteados.

### ADR-7 — Playwright e axe num job `navegador`

**Decisão.** `@playwright/test` e `@axe-core/playwright` em `devDependencies`. As specs de `e2e/` sobem o `e2e/servidor.mjs` e testam cada página e cada estado. No CI, Chromium, Firefox e WebKit; localmente, só o Chromium, salvo pedido.
**Alternativas.** (a) Só `node:test`, com a ligação da página conferida à mão; (b) um DOM simulado (jsdom).
**Porquê.** A maior parte do código é ligação com a página, e o DOM simulado não tem Web Crypto, Worker, WebAssembly, CSP nem leiaute. O WebKit cobre o motor do Safari (RNF-07).
**Trade-off.** O job baixa três navegadores e leva minutos; o ataque do nível 4 roda em velocidade real.

### ADR-8 — CSP estrita por `<meta>`, sem exceção nas páginas

**Decisão.** Todas as páginas declaram a mesma CSP (seção "Interfaces"), sem `'unsafe-inline'` nem `'wasm-unsafe-eval'`. O WebAssembly roda só no Worker, que, carregado por URL, segue a política que vem com o próprio arquivo, não a da página.
**Alternativas.** (a) `'wasm-unsafe-eval'` na página do nível 4, como o RNF-01 permite; (b) CSP só por cabeçalho HTTP.
**Porquê.** É a política mais estrita que o desenho comporta: o desenho de referência não tem estilo, script nem atributo de evento inline. O cabeçalho HTTP depende da hospedagem, que está fora desta spec.
**Trade-off.** Por `<meta>`, `frame-ancestors` não vale; e o Worker fica sem política própria até a hospedagem enviar cabeçalhos.

### ADR-9 — Lógica pura separada da página, com relógio injetado

**Decisão.** Toda regra fica em `public/js/logica/`, sem DOM, com o tempo e a cessão de vez recebidos por parâmetro; `public/js/paginas/` só liga a lógica aos elementos.
**Alternativas.** (a) O código do desenho de referência como está, um arquivo por página, lógica e DOM juntos.
**Porquê.** A lógica fica testável no `node:test`, sem relógio de verdade (RNF-03 da spec 001), e cada página fica fina.
**Trade-off.** A transposição reorganiza o JavaScript do desenho; a aparência e o comportamento não mudam, e a comparação por página o confirma.

### ADR-10 — Caminhos a partir da raiz

**Decisão.** Links, folhas de estilo, scripts, fontes e o Worker usam caminhos a partir da raiz (`/css/site.css`).
**Alternativas.** (a) Caminhos relativos.
**Porquê.** A página de erro é servida em qualquer endereço, inclusive em pastas que não existem, e o caminho relativo quebraria nela; com todos iguais, o cabeçalho é o mesmo em todas as páginas (ADR-3).
**Trade-off.** O site precisa ser servido na raiz do domínio, e o arquivo aberto direto do disco não carrega os estilos.

### ADR-11 — Worker clássico com `importScripts`

**Decisão.** O `argon2-trabalhador.js` é um Worker clássico que carrega `/vendor/hash-wasm/argon2.umd.min.js` com `importScripts`.
**Alternativas.** (a) Worker de módulo com o ESM da `hash-wasm`, que só existe para o pacote inteiro (cerca de 211 KB).
**Porquê.** O UMD só do Argon2id tem cerca de 30 KB, e o Worker clássico roda em todo navegador do RNF-07.
**Trade-off.** O Worker não é módulo ES; o `tsc` o confere como script.

### ADR-12 — A conferência dos trechos Python fica num teste ao lado

**Decisão.** O RF-04 pede que cada trecho seja executado e confira o próprio resultado; a conferência fica no `test_codigos.py`, que executa o trecho e inspeciona o que ele produziu.
**Alternativas.** (a) `assert` no fim de cada trecho.
**Porquê.** O trecho é o que a página mostra; um `assert` nele seria ruído na lição.
**Trade-off.** O trecho sozinho não falha; quem o roda fora do teste não vê a conferência.

## Impacto no código existente

- `package.json`: `hash-wasm` em `dependencies`; `@playwright/test` e `@axe-core/playwright` em `devDependencies`; scripts `vendor` e `test:navegador`.
- `eslint.config.mjs`: o bloco de `public/**` ganha os globais de Worker para o `argon2-trabalhador.js` e ignora `public/vendor/`; as guardas não mudam.
- `tsconfig.json`: exclui `public/vendor/`; inclui `e2e/` e `scripts/`.
- `.prettierignore`: `public/vendor/`.
- `.gitignore`: `python/.venv/`, `test-results/`, `playwright-report/`.
- `.github/workflows/ci.yml`: jobs `python` e `navegador`, com as mesmas regras de SHA, `runs-on` e `persist-credentials`.
- `.github/dependabot.yml`: ecossistema `uv` em `python/`, agrupado como os outros.
- Ruleset `proteger-main`: `python` e `navegador` como checks exigidos.
- `README.md`, `README.en.md`, `CLAUDE.md`, `docs/stack.md`, `CONTRIBUTING.md`: as páginas, o Python no CI, o Playwright e a dependência que vai ao navegador.

## Riscos

- **O Firefox ou o Safari aplicam a CSP da página ao Worker.** O WebAssembly seria bloqueado no nível 4. Mitigação: o teste no navegador roda nos três motores; se um bloquear, o nível 4 ganha `'wasm-unsafe-eval'`, que o RNF-01 permite, registrado em "Desvios".
- **O Prettier muda espaço em branco do HTML ou do CSS e altera o leiaute.** Mitigação: a comparação com o desenho de referência, página a página; se mudar, o arquivo ganha a regra do Prettier que preserva o espaço, registrada em "Desvios".
- **O Argon2id é lento num celular fraco.** Quinhentos palpites podem passar de um minuto. Mitigação: "Pular para o fim" estima o total depois de poucos palpites, com a conta à vista.
- **A cópia da `hash-wasm` fica velha depois de um bump.** Mitigação: `test/vendor.test.js` compara o sha256.
- **O ruleset exige um check que ainda não existe na `main`.** Todo PR travaria. Mitigação: o check entra no ruleset depois do merge do PR que cria o job.
- **Um caractere novo no texto fica fora do recorte da fonte.** Mitigação: `test_fontes.py` varre o texto das páginas.

## Estratégia de testes

Pontos de encaixe:

| Ponto                                                                    | O que pega                                                                                                                                                                                         | O que deixa passar                                         |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Funções exportadas de `public/js/logica/*.js`                            | lista de palpites, conta, estimativa, formato do tempo, disfarces, bits, regras do nível 5 e do gerenciador                                                                                        | a ligação com a página                                     |
| `cifra.js` e `dados/cofres.js`, com a Web Crypto do Node e a `hash-wasm` | cofre que não abre, parâmetro errado, posição da senha, troca de bytes que o AES-GCM não recusa                                                                                                    | diferença entre a Web Crypto do Node e a do navegador      |
| Os HTML de `public/`, lidos como texto (`test/paginas.test.js`)          | CSP ausente ou fora do lugar, recurso de outra origem, cabeçalho ou rodapé divergente, trecho Python diferente do `.py`, metadado ausente, `lang` errado                                           | comportamento que depende do JavaScript                    |
| `public/vendor/` contra `node_modules/hash-wasm` (`test/vendor.test.js`) | cópia velha ou alterada                                                                                                                                                                            | falha da própria biblioteca                                |
| Os trechos e as fontes, pelo `pytest`                                    | trecho que não roda, erro que não mostra o erro, correção que não corrige, caractere sem glifo                                                                                                     | trecho correto que a página explica mal                    |
| As páginas no navegador, pelo Playwright                                 | botão quebrado, estado errado, status não anunciado, violação de CSP, pedido de rede, violação do axe nos dois temas, rolagem horizontal a 360 px, página sem JavaScript, navegador sem Web Crypto | diferença visual fina, que a comparação com o desenho pega |

- **Unidade no `node:test`, ponta a ponta no Playwright.** Nada é simulado além do relógio e da cessão de vez, injetados na lógica. Senhas, contas e cofres são os inventados do site ou escritos no teste.
- **Nenhum teste usa a rede.** O Playwright fala só com o servidor local e falha a qualquer pedido para outra origem. O nível 3 usa o custo real de 1.000 iterações; o de 600.000 é testado pela estimativa, com relógio falso.
- **Controle positivo de cada teste negativo:**
  - "nenhum recurso de outra origem": uma página de exemplo, escrita no teste, com um `<script src="https://…">` é recusada;
  - "nenhuma violação de CSP": uma página de exemplo com script inline dispara o detector;
  - "nenhuma violação do axe": uma página de exemplo com imagem sem `alt` é apontada;
  - "o AES-GCM recusa o adulterado": o mesmo cofre sem byte trocado abre;
  - "a senha do Caio não está na lista": a da Dora está, na posição 237.
- **Visto falhando:** cada guarda é sabotada uma vez antes de entrar (um byte a mais na cópia do vendor, um espaço a mais num trecho Python, uma `<link>` para outra origem, um botão sem rótulo, a regra do nível 5 invertida), e o PR registra a sabotagem e o resultado.
- **Comparação com o desenho de referência:** em cada etapa, a página nova é comparada estado por estado, a 390 e 1280 px, nos dois temas, até não restar diferença; o resultado vai no PR da etapa.

## Desvios

1. **ADR-3, RNF-09: o `inicio.css`, o `cofre.css` e o `paginas.css` inteiro entram na Etapa 0.** A página de erro usa a apresentação da página inicial e o cofre aberto, então as duas folhas vêm do desenho de referência já na primeira etapa, inteiras, e o `paginas.css` traz também as regras do gerenciador e das licenças. As Etapas 1, 2, 5 e 7 usam essas folhas sem criá-las.
2. **RF-13: a imagem social tem 1280 × 640 px, não 1200 × 630.** É a imagem do desenho de referência, na proporção 2:1 do cartão grande; o `og:image:width` e o `og:image:height` declaram o tamanho real.
3. **Layout: o `cofres.css` é das portas dos níveis, não da página inicial.** No desenho de referência, a faixa dos cinco cofrinhos está no `inicio.css`, e o `cofres.css` guarda as portas dos níveis 1, 2, 4 e 5 (o furo, o adesivo, a cinta de aço, o papel que vaza) e as peças que só eles usam. A página inicial carrega `site.css`, `inicio.css` e `cofre.css`; o `cofres.css` entra na Etapa 2, com o nível 1.
4. **Impacto no código existente: um workflow semanal de `pip-audit` sobre o `python/uv.lock`.** O design previa só o job `python` e o Dependabot do `uv`. O CI roda em PR e em push, e o Dependabot nem sempre abre o PR de correção, então uma CVE publicada depois do último PR passaria sem aviso; o lado do pnpm já tem o `pnpm audit` em todo PR. O `.github/workflows/pip-audit.yml` roda toda segunda, 09:00 de São Paulo, exporta o lock e passa o relatório do `pip-audit` pelo `python/auditoria_severidade.py`, que só reprova em severidade alta, crítica ou desconhecida (a régua de alta e crítica do job `seguranca`, com a desconhecida reprovando também) ou com pacote que o `pip-audit` pulou, com `python/test_auditoria_severidade.py`. Não é check exigido: só roda na agenda e à mão.
5. **RF-02 e "Páginas e estrutura comum": sem JavaScript, o papel do nível 1 aparece legível, não embaralhado.** O cofre do nível 1 não tem tranca, e ler o papel pelo vidro é a lição: o desenho de referência mostra o `mercado.txt` legível no estado sem JavaScript, como em todos os outros. O botão desabilitado e o aviso do `<noscript>` seguem o RF-02. Nos níveis que têm tranca, o papel começa embaralhado.
6. **"Cofre de vidro" e a Etapa 4: o aro do disco do nível 3 vem escrito no HTML, e não montado com `createElementNS`.** É como já estão o disco da página inicial e o da página de erro: o aro aparece também sem JavaScript, como o desenho de referência mostra no estado sem JavaScript, e nada passa por `innerHTML`. O `nivel-3.js` só muda o `transform` do aro a cada palpite.
7. **RF-13: a página de licenças tem também o Argon2 do Go.** O `argon2.c` da `hash-wasm` diz ser baseado no Argon2 do pacote `golang.org/x/crypto`, sob a BSD-3-Clause, que pede manter o aviso em quem redistribui; o código vai ao navegador dentro do `argon2.umd.min.js`, e a página ganha um cartão com a licença completa, que o site não serve como arquivo. O BLAKE2b embutido no mesmo arquivo é CC0, OpenSSL ou Apache-2.0, à escolha, e não pede aviso. O desenho de referência mudou junto.
8. **RF-01: o fim do nível 5 volta ao início, e não ao nível 4.** O nível 5 fecha a sequência: o link para a frente leva ao guia do gerenciador e o de volta, ao início, como no desenho de referência. O nível 4 continua a um clique, no menu "Níveis" do cabeçalho. O `e2e/links.spec.js` confere os dois links de cada nível.
9. **RF-03: o erro aparece no status, e não no visor.** Quando o navegador não roda a criptografia, o ataque para, a região de status diz o erro e pede um navegador atualizado, e o botão vira "Tentar de novo"; o visor fica com o que mostrava, como no desenho de referência. A mensagem aparece uma vez só, na região que o leitor de tela anuncia.
10. **RF-09: a linha "Memória por palpite" da tabela de custos é o parâmetro, não uma medida.** O navegador não informa a memória que um cálculo usa (o `performance.memory` só existe no Chromium e mede a página inteira). A tabela mostra os 19 MiB com que o Argon2id é configurado e "quase nenhuma" para o PBKDF2; os tempos, de um palpite e de 237, são medidos no aparelho, como o RF-09 pede.
11. **RF-13: o Argon2 do Go aparece com a origem e sem versão.** O `argon2.c` da `hash-wasm` diz ser baseado no Argon2 do pacote `golang.org/x/crypto`, sem dizer de qual versão ou commit, e a página não inventa uma. A `hash-wasm` aparece com a origem completa: o pacote do npm, a versão e o arquivo usado.

## Notas de implementação

- **Fontes:** os TTF vêm do commit `f8656d9` do google/fonts (Familjen Grotesk 2.002, Martian Mono 1.000), reduzidos pelo `fonttools` 4.69.1 com os eixos variáveis inteiros: 17.764 e 36.652 bytes. O comando de `scripts/reduzir-fontes.md`, rodado de novo, gera arquivos idênticos byte a byte.
- **Comparação com o desenho de referência:** o `404.html` ficou igual em 6 pares (390, 1024 e 1280 px, temas claro e escuro), elemento por elemento. Os controles positivos reprovaram: um parágrafo deslocado 3 px e a borda do chão com outra cor. O comparador recusa página com status 404 e por isso mede o `/404.html`; o endereço fundo inexistente fica com o `e2e/erro.spec.js`, que confere o estilo e as duas fontes carregadas.
- **"Código no GitHub"** leva ao repositório, em nova aba, com "(abre em nova aba)" só para leitor de tela, como os links de "Outras ferramentas". A página de erro declara `robots: noindex`.
- **Servidor dos testes:** o Playwright espera o servidor pela raiz, `/`, desde a Etapa 1; antes dela, sem `index.html`, esperava pelo `/404.html`.
- **Menu:** o `site.js` é um módulo ES carregado no fim do `<body>` de toda página, também da de erro, como no desenho de referência. Os links da faixa dos cinco níveis passam o contorno de foco ao cartão inteiro (`li:has(:focus-visible)`); o teste de foco do `e2e/geral.spec.js` aceita o contorno de um ancestral, desde que nenhum elemento tenha contorno antes do primeiro Tab.
- **Vistos falhando:** sem a CSP no `404.html`, o `test/paginas.test.js` acusou a CSP fora do lugar; sem as regras de armazenamento no `eslint.config.mjs`, os 8 casos do `test/guardas-lint.test.js` falharam; com um `<link>` para outra origem, o CSS por caminho relativo e o "Pular" apontando para uma âncora inexistente, o `e2e/` reprovou a CSP, o estilo e as fontes, e o salto ao conteúdo.
- **Resultado da Etapa 0:** 134 testes no `node:test` e 13 no navegador (Chromium local; os três motores no CI).
- **Comparação da Etapa 1:** o `index.html` ficou igual em 16 pares (390, 900, 1024 e 1280 px, temas claro e escuro, menu fechado e aberto), elemento por elemento, e o `404.html` continuou igual nos 6 pares da Etapa 0 com o script do menu. Os controles positivos reprovaram: um título de pergunta deslocado 3 px, o suspenso aberto com outro fundo e um cofrinho com a porta deslocada.
- **Vistos falhando na Etapa 1:** cada guarda do `site.js` retirada ou invertida (os níveis abertos no painel, o fechamento ao passar de 900 px, o Esc, a volta do foco, o clique fora e dentro, o Tab que sai e o que anda pelos níveis), o X sem o deslocamento do traço, a marca do 404 apontando para outra página, um link da faixa trocado, o cartão sem contorno e o contorno fixo: 14 sabotagens, cada uma reprovou o teste que a guarda.
- **Resultado da Etapa 1:** 141 testes no `node:test` e 28 no navegador (Chromium local; os três motores no CI).
- **Pares Python (Etapa 2a):** Python 3.15, `cryptography` 51, `pytest` 9.2, `ruff` 0.17 e `fonttools` 4.69, sem empacotar (`package = false`). Os trechos seguem a PEP 8, com uma linha em branco entre os imports da biblioteca padrão e os da `cryptography`, e o desenho de referência mudou junto (níveis 1 e 2); o ruff dispensa neles só a docstring (D100) e os nomes que a página já apresentou e o teste injeta (F821, `contas` e `chave`). O `test_fontes.py` lê os nós de texto fora de `<head>`, `<script>` e `<style>`; o texto que o JavaScript escreve fica de fora.
- **Vistos falhando na Etapa 2a:** com a correção do nível 1 trocada pelo erro, os dois testes da correção reprovaram (senha legível e cofre que a chave não abre); com um `&#9731;` no `index.html`, o `test_fontes.py` reprovou a página nas duas fontes.
- **Padrão dos níveis (Etapa 2b):** o JavaScript do desenho de referência, um objeto global por página, virou módulos ES (ADR-9): `logica/esconderijo.js` e `logica/tempo.js` sem DOM, com o sorteio da posição e o relógio por parâmetro; `paginas/cofre.js` com a fase e o papel; `paginas/nivel.js` com as etapas, o botão, o status e a câmera lenta. O papel é escrito por `createElement` e `textContent`. O cabeçalho dos níveis marca o "Níveis" do menu com a classe `aqui`, que o `test/paginas.test.js` ignora como o `aria-current`. Com o JavaScript desligado por emulação, o Chromium do Playwright desenha o `<noscript>`, mas o deixa fora do `textContent` do parágrafo: o teste lê o texto desenhado (`useInnerText`).
- **Comparação da Etapa 2b:** o `nivel-1.html` ficou igual em 40 pares (390, 900, 1024 e 1280 px, temas claro e escuro, e os estados fechado, aberto, procurando, achado e sem JavaScript), elemento por elemento, com o mesmo preparo nos dois lados: o sorteio e o relógio fixos no achado, a câmera lenta congelada no 9º arquivo no procurando e a página real com o JavaScript desligado no sem JavaScript. Os controles positivos reprovaram: outra posição sorteada, o status deslocado 3 px, a barra do celular com outro fundo, outro arquivo levado e a página com o JavaScript ligado no estado sem JavaScript.
- **Vistos falhando na Etapa 2b:** um espaço a mais no trecho do erro e a correção sem `data-codigo` (`test/paginas.test.js`); o recorte do cabeçalho sem tirar a classe `aqui`; a busca pelo nome em vez do conteúdo, o plural sem as dez pastas e o relógio lido uma vez só (`test/esconderijo.test.js`); os milissegundos até 100 inclusive e o espaço comum no lugar do sem quebra (`test/tempo.test.js`); o status das contas trocado pelo dos outros, o botão que nunca é habilitado, o pulo que não pula, o status sem a região anunciada e o visor que não mostra o nome novo do arquivo (`e2e/nivel-1.spec.js`): 13 sabotagens, cada uma reprovou o teste que a guarda. A última passou na primeira rodada, porque o teste só conferia o visor no fim da busca, e o teste ganhou a conferência em repouso.
- **Textos do nível 1:** revisados seção por seção. A página ganhou a descrição, a introdução da etapa "Esconder" põe a pessoa no lugar da Dora, e o status do fim da busca termina em "esconder não é trancar", como pede o RF-05; o desenho de referência mudou junto, e os 40 pares continuaram iguais. As aspas tipográficas de “senha” ficam, de propósito: são a tipografia do texto da página, e o `e2e/nivel-1.spec.js` confere a frase por escape. Os testes do texto novo foram vistos falhando contra o texto antigo (2 no `node:test`, 6 no navegador).
- **Resultado da Etapa 2b:** 200 testes no `node:test`, 49 no navegador (Chromium local; os três motores no CI) e 27 no `pytest`.
- **Nível 2 (Etapa 3):** o texto do `contas.txt` passou a ser o `TEXTO_DAS_CONTAS` de `dados/arquivos.js`, que o nível 1 esconde e o nível 2 disfarça. O `logica/disfarce.js` tem as ferramentas, os quatro disfarces, o atacante (busca em largura de até três passos, que para no primeiro texto com "senha:") e o corte dos bits, com o relógio por parâmetro. O `paginas/cofre.js` ganhou o papel embaralhado com as letras do cofre e a revelação letra a letra, e o `semMovimento`, que saiu do `nivel.js`; o resultado de um ataque ganhou o `depois`, que revela o papel. O papel embaralhado e os bits de "Sol" vêm escritos no HTML, para a página sem JavaScript se ler como no desenho de referência. A página tem duas regiões de status, a do cofre e a dos bits. Os trechos Python do nível 2 não gravam arquivo: o `test_codigos.py` inspeciona as variáveis que o trecho deixa, e o `contas` injetado é de bytes, como o `b64encode` pede.
- **`aria-current` no rodapé:** o `nivel-1.html` saiu da Etapa 2b com o "Início" do rodapé marcado como página atual, copiado da página inicial; o teste do cabeçalho e do rodapé ignora o `aria-current` e não via. A Etapa 3 o tirou, e o `test/paginas.test.js` passou a conferir que o `aria-current` de cada página aponta só para ela.
- **Comparação da Etapa 3:** o `nivel-2.html` ficou igual em 44 pares (390, 900, 1024 e 1280 px, temas claro e escuro, e os estados fechado, engano, aberto, disfarce e sem JavaScript, mais a palavra "Mar" a 390 e 1280 px), elemento por elemento, com o relógio fixo nos dois lados e o movimento reduzido no disfarce. Os controles positivos reprovaram: o visor com outra letra, o status deslocado 3 px, um bit com a cor de outra letra, outro disfarce, outra linha no papel e a página com o JavaScript ligado no estado sem JavaScript.
- **Vistos falhando na Etapa 3:** as ferramentas noutra ordem, o quarto passo permitido, o hexadecimal com maiúscula, o UTF-8 sem `fatal`, a origem dos bits de 6 em 6, a média sem dividir, o relógio lido uma vez e o atacante que não para no primeiro texto legível (`test/disfarce.test.js`); o `aria-current` de volta no rodapé do nível 1 (`test/paginas.test.js`); a correção do nível 2 trocada pelo erro (`test_codigos.py`); testar senhas que abre, o resultado sem o `depois`, a revelação sem esperar a porta, o botão da palavra que não marca, o pulo ignorado nos passos, o visor sem "invertendo", uma senha no papel sem JavaScript e a introdução antiga (`e2e/nivel-2.spec.js`): 18 sabotagens, cada uma reprovou o teste que a guarda.
- **Textos do nível 2:** revisados seção por seção. A página ganhou a descrição; a introdução diz que a Dora "guardou o arquivo em Base64", e não que o embaralhou, porque o Base64 não embaralha nada; cada pedaço de 6 bits vira "um dos 64 sinais de uma tabela pública, daí o nome"; "entrou na conta" virou "entrou no cálculo", porque no site "conta" já quer dizer as contas da Dora; e o sinal de = aparece "às vezes", não "quase sempre", porque só sobra quando o tamanho não é múltiplo de 3. O desenho de referência mudou junto, e os 44 pares continuaram iguais.
- **Resultado da Etapa 3:** 241 testes no `node:test`, 73 no navegador (Chromium local; os três motores no CI) e 33 no `pytest`.
- **Nível 3 (Etapa 4):** as 100 palavras e os finais ficam em `logica/palavras.js`; o `logica/palpites.js` monta a lista e a conta e roda o ataque, com a tentativa, o relógio, a cessão de vez e o sinal de parada por parâmetro. O ataque cede a vez ao navegador depois de cada quadro de trabalho (16 ms), não a cada palpite, que levaria 2.000 quadros, e o tempo da pausa fica fora do tempo medido. O `logica/cifra.js` tem o PBKDF2 e o AES-GCM da Web Crypto, e o `tempo.js` ganhou a estimativa do RF-08: três palpites medidos, a conta em texto e o palpite certo tentado de verdade, de modo que o cofre só "cai" se abrir. O `python/gerar_cofres.py` escreve o `dados/cofres.js` já no formato do Prettier. O `iniciarNivel` passou a devolver `irPara` e `agir`, para os botões da tabela dispararem o ataque da etapa 2. As três senhas de exemplo e as linhas da tabela vêm escritas no HTML; a tabela fica `hidden` até o JavaScript carregar, porque cada botão dela dispara um ataque. Os trechos Python do nível 3 estão na forma do `ruff format`.
- **Comparação da Etapa 4:** o `nivel-3.html` ficou igual em 56 pares (390, 900, 1024 e 1280 px, temas claro e escuro, e os estados fechado, atacando, resistiu, aberto, trancar, erro e sem JavaScript), elemento por elemento. O desenho de referência foi servido com o cofre da Dora que o site gerou, para os dois lados embaralharem o papel com as mesmas letras, e o mesmo preparo nos dois lados: relógio constante, sorteio do sal e do IV fixo no trancar e o `requestAnimationFrame` parado no atacando. Os controles positivos reprovaram: outro palpite no visor, o status deslocado 3 px, uma célula com o fundo de outro resultado, outra linha no papel, a conta antiga e a página com o JavaScript ligado no estado sem JavaScript. O comparador não lê o `transform` do aro; ele foi conferido à parte, igual nos seis estados com JavaScript, e o controle com o aro em −30° reprovou nos seis.
- **Textos do nível 3:** revisados. A página ganhou a descrição; a conta diz "(sem final + 4 finais)", e não "5 finais", porque quem marca os quatro números não marcou cinco; "o mínimo que o OWASP recomenda" virou "o que o OWASP recomenda para o PBKDF2", que é o que o guia diz das 600.000 iterações; o tempo usa o formato dos outros níveis; e os rótulos e o aviso sem JavaScript são os dos níveis 1 e 2. Sem JavaScript, a página não mostra a conta nem a tabela. O desenho de referência mudou junto.
- **Vistos falhando na Etapa 4:** os finais numéricos noutra ordem, as palavras sozinhas já com os números, a conta sem o fator da maiúscula, a pausa do navegador contada no tempo e o ataque que ignora o sinal de parada (`test/palpites.test.js`); a derivação com iterações fixas e o IV fixo (`test/cifra.test.js`); o cofre da Dora com outro número de iterações (`test/cofres.test.js`); a estimativa que confia na lista, não no cofre, e a que usa o tempo total no lugar do de um palpite (`test/tempo.test.js`); um espaço a mais no trecho do erro (`test/paginas.test.js`); a correção do nível 3 trocada pelo erro (`test_codigos.py`); a célula da tabela sem o resultado, as 600.000 iterações sem estimar, o pulo ignorado, o movimento reduzido ignorado, o aro parado, uma letra trocada e uma senha no papel sem JavaScript, e o erro da Web Crypto engolido (`e2e/nivel-3.spec.js`): 20 sabotagens, cada uma reprovou o teste que a guarda.
- **Resultado da Etapa 4:** 281 testes no `node:test`, 96 no navegador (Chromium local; os três motores no CI) e 38 no `pytest`.
- **Base do nível 4 (Etapa 5a):** a `hash-wasm` 4.13.0 entrou em `dependencies`, e o `pnpm vendor` copia o `argon2.umd.min.js` e o `LICENSE` para `public/vendor/hash-wasm/`; o `.gitattributes` marca essa pasta como `-text`, para nenhuma conversão de fim de linha mexer na cópia, e o `test/vendor.test.js` confere também que o pacote instalado é a versão do `package.json`. O `tsconfig.json` não mudou: o `include` já cobre só `public/js/`. O ESLint separa os globais da página dos do Worker, que é conferido como script clássico, e as guardas valem para os dois. O `argon2-trabalhador.js` descreve no typedef `Escopo` o pouco que usa do escopo do Worker, porque o `tsc` o confere com os tipos do DOM, e é testado no `node:vm` (`test/argon2-trabalhador.test.js`), com a cópia de `public/vendor/` e um relógio falso; no Chromium, ele derivou a chave sob a CSP da página, sem violação. A primeira derivação inclui a compilação do WebAssembly, e por isso a página do nível 4 deve aquecer o Worker antes de medir, como o desenho de referência faz. O `cifra.js` ganhou a abertura com a chave pronta (`abrirComChave`) e a adulteração: `cifrarArquivo` (AES-GCM com IV de 12 bytes; AES-CTR com 8 bytes sorteados e um contador de 64 bits a partir de zero), `trocarBits`, que troca o último bit de cada byte escolhido, `abrirArquivo` e `posicaoDaSenha`, contada em bytes por causa do "â" de "Girândola". O `gerar_cofres.py` gera os três cofres, e regerá-los muda também o papel embaralhado que o `nivel-3.html` traz escrito para quem está sem JavaScript: o papel foi refeito com as letras do cofre novo, e o `e2e/nivel-3.spec.js`, que reprovou o papel velho, voltou a passar. Os trechos Python do nível 4 são os do desenho de referência, já na forma do `ruff format`.
- **Vistos falhando na Etapa 5a:** um byte a mais na cópia, um arquivo a mais em `public/vendor/` e outra versão no `package.json` (`test/vendor.test.js`); a troca que não mexe no AES-GCM, a troca do segundo bit, a posição contada em letras e o IV zerado na abertura (`test/cifra.test.js`); o cofre do Caio com outra memória (`test/cofres.test.js`); o Worker com os globais da página e `public/vendor/` conferido pelo lint (`test/guardas-lint.test.js`); o tempo sem descontar o início, o tempo com uma leitura a mais do relógio e o erro sem o `id` (`test/argon2-trabalhador.test.js`); a correção do nível 4 que aceita o arquivo e o erro com outro contador (`test_codigos.py`): 15 sabotagens, cada uma reprovou o teste que a guarda.
- **Nível 4 e licenças (Etapa 5b):** o `logica/palpites.js` ganhou `atacarEmVelocidadeReal`, que soma o tempo medido dentro do Worker, e não o relógio da página, e só aceita "Pular para o fim" depois de 5 palpites medidos; a estimativa usa a média desses palpites e, quando a senha está na lista, deriva a chave dela de verdade para abrir o cofre. O `logica/tempo.js` ganhou `contaDoAtaque` e `medirPorPalpite`, que o `estimarAtaque` do nível 3 passou a usar. A primeira derivação aquece o Worker antes de medir, porque inclui a compilação do WebAssembly. Com movimento reduzido, o nível 4 roda o ataque inteiro: ele é em velocidade real, e não em câmera lenta, que o RNF manda pular; o visor e o aro mudam só a cada 25 palpites. O `nivel.js` ganhou para isso a opção `velocidadeReal` do lado, e o desenho de referência mudou junto. A tabela de custos se preenche no fim do ataque ou por "Medir neste aparelho", que fica escondido sem JavaScript (o desenho de referência também mudou); o PBKDF2 é medido em 60 palpites com as 1.000 iterações do nível 3. Na adulteração, o contador do AES-CTR do site (8 bytes sorteados e 64 bits de contador) não é o do desenho de referência (12 bytes e 32 bits), e por isso os valores dos bytes diferem dos dele; o `cofre.js` ganhou o `aoFim` no `revelarPapel`, que marca a senha trocada. O papel escrito no HTML para quem está sem JavaScript é o do cofre Argon2id da Dora. O `licencas.html` tem a `hash-wasm`, o Argon2 do Go e as duas fontes, com a versão de cada fonte, e o `test/paginas.test.js` confere cada texto contra o arquivo servido e a versão da `hash-wasm` contra o `package.json`.
- **Comparação da Etapa 5b:** o `nivel-4.html` ficou igual em 80 pares (390, 900, 1024 e 1280 px, temas claro e escuro, e os estados fechado, atacando, aberto, resistiu, medido, adulterar, enganado, recusado, erro e sem JavaScript), elemento por elemento, com o relógio parado, o tempo do Worker zerado, o ataque congelado no 13º palpite e, nos estados da adulteração, os bytes e o papel normalizados, por causa do contador do AES-CTR. O comparador não lê o `transform` de um `<g>` do SVG, e o aro foi conferido à parte nos 9 estados com JavaScript: igual. O `licencas.html` ficou igual em 16 pares (as quatro larguras, os dois temas, as licenças fechadas e abertas). Os 9 controles (outro palpite no visor, o status 3 px fora, outra cor na cinta, no byte marcado e no selo, a senha sem destaque, outro tempo numa célula, a página com JavaScript no estado sem ele e outra linha numa licença) e o aro girado 30° reprovaram.
- **Vistos falhando na Etapa 5b:** a soma com 1 ms a mais por palpite, o pulo antes do mínimo medido, a estimativa que confia na lista sem derivar, o ataque que ignora o `vale`, a média dividida por n − 1 e a conta em milissegundos crus (`test/palpites.test.js` e `test/tempo.test.js`); uma palavra trocada na licença de uma fonte, o resumo com uma linha a mais, outra versão da `hash-wasm` e a Martian Mono sem `data-licenca` (`test/paginas.test.js`); o movimento reduzido que pula para a estimativa, o byte trocado um depois da senha, a senha trocada sem destaque, o Worker que não abre sem rejeitar, a resposta de erro do Worker ignorada, "Medir neste aparelho" à vista depois do ataque, uma letra trocada no papel escrito no HTML e o status sem byte trocado com o texto de antes da revisão (`e2e/nivel-4.spec.js`): 18 sabotagens, cada uma reprovou o teste que a guarda.
- **Textos do nível 4:** revisados. A página ganhou a descrição; a abertura diz que a lista "é a mesma que abriu o cofre da Dora no nível 3", e não "sua lista"; a linha da tabela diz de onde vem o 237 ("a lista até a senha da Dora"); o texto do fim fala em "cinco palavras sorteadas", como o status do Caio, e não em "uma frase sorteada"; a conta da placa de vídeo diz quantos palpites cabem; a dica dos bytes diz "escolha", e não "clique", porque também se troca o byte pelo teclado; o status sem troca repete o nome do botão ("deixe a Dora abrir"); e o botão em andamento diz "Medindo…". O desenho de referência mudou junto.
- **Resultado da Etapa 5b:** 339 testes no `node:test`, 129 no navegador (Chromium local; os três motores no CI) e 46 no `pytest`.
- **Links (Etapa 8):** o `e2e/links.spec.js` lê os `<a>` e os `<link>` de cada página de `public/` e da página de erro servida num endereço inexistente, pede cada destino da própria origem e confere o status 200 e, se houver âncora, o `id` no HTML do destino; a âncora da própria página é procurada na página aberta, porque a de erro chega com status 404 de propósito. Os links para outra origem ficam de fora. A sequência dos níveis confere o nome e o destino dos dois links do fim de cada nível e segue o da frente.
- **Conferência da Etapa 8:** todo RF, RNF e ADR citado nos três arquivos existe, e todo RF e RNF tem tarefa. A conferência de aderência leu cada critério dos requisitos contra o HTML e o JavaScript de `public/`: quatro diferenças viraram os Desvios 8 a 11, e a origem da `hash-wasm` na página de licenças passou a dizer o pacote do npm, mudada antes no desenho de referência. O `forced-colors` das fichas do guia foi conferido por emulação no Chromium: o sim, o não e o não sei seguem distintos pelo visto, pelo X com a rachadura e pelo "?" com a borda tracejada.
- **Comparação da Etapa 8:** o `licencas.html` continuou igual nos 16 pares da Etapa 5b (390, 900, 1024 e 1280 px, temas claro e escuro, licenças fechadas e abertas). Os controles positivos reprovaram: uma linha a mais numa licença, o selo com outra cor e a página com o texto antigo da origem.
- **Vistos falhando na Etapa 8:** um link do rodapé para `/licenca.html`, a âncora do "Pular para o conteúdo" trocada por `#conteudos` e o "Voltar ao nível 2" do nível 3 levando ao nível 1 (`e2e/links.spec.js`); a página de licenças com o texto antigo da origem (`test/paginas.test.js`). A página de exemplo do controle tem um arquivo que não existe, uma âncora sem destino na própria página e outra na página de destino, e o detector acusa as três e ignora o link para outra origem.
- **Resultado da Etapa 8:** 383 testes no `node:test`, 180 no navegador (Chromium local; o `e2e/links.spec.js` também no Firefox e no WebKit; os três motores no CI) e 53 no `pytest`.
- **Câmera lenta e barra do gerenciador (depois da conclusão):** o meio da câmera lenta avança pelo relógio, e não um salto por quadro: contado em quadros, ele durava o dobro ou o triplo num navegador que desenha devagar e a metade numa tela de 120 Hz. A 60 quadros por segundo, nada mudou. A barra presa no pé do gerenciador mede as fichas pela caixa desenhada (`getBoundingClientRect`), e não pelo `IntersectionObserver`: no WebKit, ele dá 0,87 para as fichas, recuadas em 3D, mesmo inteiras na tela, e a barra aparecia com o cofre à vista.
- **Prazo do Worker do nível 4 (depois da conclusão):** num teste repetido no CI, o WebKit deixou 4 de 22.098 ataques parados em "atacando", porque o Worker não respondeu ao primeiro pedido. O prazo de 20 s sai de uma medida da primeira resposta, que inclui baixar os dois scripts e compilar o WebAssembly: até 0,2 s a frio num notebook, nos três motores, e 4,8 s numa rede 3G lenta simulada (400 kbps, 2 s de ida e volta). Pela conta, um aparelho 20 vezes mais lento nessa rede levaria uns 7 s. Depois da primeira resposta não há prazo.
- **Aspas do gerenciador e tema antes do CSS (depois da conclusão):** as aspas tipográficas do que procurar no site do gerenciador (“auditoria”, “conhecimento zero”) ficam, pela mesma razão das de “senha” no nível 1, e o `e2e/gerenciador.spec.js` confere as frases por escape. Cada página declara `<meta name="color-scheme" content="light dark">`, para o navegador saber dos dois temas antes de o `site.css` carregar; o desenho não muda.
- **Teclado e leitor de tela (depois da conclusão):** conferidos com o NVDA 2026.3.2 e o Chrome. O painel do celular fecha quando o foco sai dele, porque cobria o botão seguinte. O "Níveis" recebe o foco de volta 150 ms depois do Esc: sem a espera, o leitor lia o botão ainda como expandido. Depois de um erro, a nova tentativa deixa o status vazio pelo mesmo tempo, para um erro igual ser anunciado de novo. Os `<pre>` de código e de licença têm `role="region"`: sem papel, o leitor ignora o `aria-label`; com `role="group"`, ou com o nome na `<figure>`, ele também não o disse. O papel do cofre leva, na classe `oculto`, "usuário:" e "senha:" nas contas e uma vírgula nos outros arquivos: um espaço entre os campos não os separava, e o `white-space: pre` guarda o espaço depois do rótulo, que o `nowrap` da classe tiraria. O "Medir neste aparelho" usa `aria-disabled` enquanto mede, para não perder o foco, e ao sumir o entrega à tabela; os tempos vão a uma região `aria-live` só para o leitor. O desenho não mudou: 56 pares de capturas iguais, pixel a pixel (390 e 1280 px, temas claro e escuro), e o controle com a vírgula à vista reprovou.
- **Alto contraste, quebra do texto e mouse (depois da conclusão):** mudados antes no desenho de referência. Com `forced-colors`, a borda de 10 px do chão virava uma faixa preta por trás do que estivesse na altura dela: a 1024 px, um texto ou um controle em cada uma das oito páginas com cofre. Com 1 px, ela ainda encostava numa pergunta do guia; por isso some. Na senha trocada do nível 4, o contorno venceu o fundo em `Mark`, que o navegador cobre com a placa que põe atrás do texto. O `text-wrap: pretty` zerou as palavras sozinhas a 360, 390, 430, 768, 1024 e 1280 px (a 390 px, eram 20 em 96 blocos de mais de uma linha), sem mudar a altura das páginas; o Firefox 162 não o conhece. O "AES-GCM" inteiro custa uma linha a mais no nível 4 a 430 px; no resultado da adulteração, que o `nivel.js` escreve, não custa nenhuma. O `e2e/desenho.spec.js` e o `e2e/nivel-4.spec.js` guardam as quatro mudanças.
