---
feature: A hospedagem, com o site no ar num endereço só, os cabeçalhos de segurança, o deploy da main e a conferência do que foi publicado
status: concluído
date: 2026-12-19
related:
  - 003-hospedagem/requirements.md
  - 002-site/design.md
origin: concepção
---

# 003 — A hospedagem — Design

## Visão geral da abordagem

O site é a pasta `public/` servida pelo Workers Static Assets da Cloudflare, sem código de servidor. Cinco peças versionadas descrevem tudo: o `wrangler.json` (projeto, endereço, pasta e página de erro), o `public/_headers` (cabeçalhos), o `deploy.yml` (publicação depois do CI verde), o `conferir-hospedagem.mjs` (o que está no ar contra o que está no repositório) e os limites do Lighthouse. Fora do repositório ficam só o token da plataforma e o ambiente do GitHub que o guarda.

O servidor local dos testes passa a responder como a hospedagem: mesmos endereços, mesmos redirecionamentos e mesmos cabeçalhos, lidos do próprio `public/_headers`. Assim, uma política que quebraria uma página reprova no PR, antes do deploy.

```text
PR ──▶ CI (qualidade, seguranca, navegador, python)
merge na main ──▶ CI verde ──▶ deploy.yml, no ambiente producao
                                 ├─ confere que o commit ainda é a ponta da main
                                 ├─ baixa o wrangler                 (sem segredo)
                                 ├─ publica public/                  (único passo com o segredo)
                                 ├─ confere o endereço público       (conferir-hospedagem.mjs)
                                 └─ mede com o Lighthouse            (celular e desktop)
```

Nenhuma tela muda. As páginas mudam só no destino dos links e no `<head>`.

## Layout de módulos / componentes

| Arquivo                                           | O que é                                                                                                                      |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `wrangler.json`                                   | Novo. Projeto, endereço, pasta servida, página de erro. Fonte única do endereço público (ADR-2)                              |
| `public/_headers`                                 | Novo. Cabeçalhos de toda resposta e a exceção do Worker (ADR-4). A plataforma o lê e não o serve                             |
| `public/robots.txt`, `public/sitemap.xml`         | Novos. Descoberta (ADR-9)                                                                                                    |
| `public/*.html`                                   | Links internos sem `.html` (ADR-3); `canonical`, `og:url` e `og:image` absolutos (ADR-9)                                     |
| `scripts/hospedagem.mjs`                          | Novo. As regras da hospedagem: os arquivos servidos, o endereço de cada um e os cabeçalhos de cada caminho (ADR-5)           |
| `scripts/conferir-hospedagem.mjs`                 | Novo. Compara o endereço público com `public/` (ADR-7)                                                                       |
| `e2e/servidor.mjs`                                | Responde com os endereços, os redirecionamentos e os cabeçalhos da hospedagem                                                |
| `.github/workflows/deploy.yml`                    | Novo. Publica, confere e mede (ADR-6)                                                                                        |
| `.github/lighthouse/celular.json`, `desktop.json` | Novos. Páginas medidas e limites (ADR-8)                                                                                     |
| `package.json`                                    | Ganha o script `hospedagem:conferir`. Nenhuma dependência nova                                                               |
| `test/` e `e2e/`                                  | Testes novos da configuração, dos cabeçalhos, do workflow e da conferência; os testes das páginas passam aos endereços novos |

## Modelo de dados

### `wrangler.json`

```json
{
  "name": "cofre-de-vidro",
  "compatibility_date": "<a data da implementação>",
  "workers_dev": false,
  "preview_urls": false,
  "routes": [{ "pattern": "cofre-de-vidro.ryanmorais.com.br", "custom_domain": true }],
  "assets": {
    "directory": "./public",
    "not_found_handling": "404-page",
    "html_handling": "auto-trailing-slash"
  },
  "observability": { "enabled": false }
}
```

Não há `main`: sem ele, o projeto é só arquivo. O `html_handling` repete o padrão da plataforma de propósito, porque os endereços do site dependem dele (ADR-3).

### `public/_headers`

```text
/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), accelerometer=(), gyroscope=(), magnetometer=()
  Cross-Origin-Resource-Policy: same-origin

/js/argon2-trabalhador.js
  ! Content-Security-Policy
  Content-Security-Policy: default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; frame-ancestors 'none'
```

A plataforma une com vírgula os valores de duas regras que definem o mesmo cabeçalho; a linha com `!` tira o valor herdado antes de definir o novo. Sem `Cache-Control`: todo arquivo fica com o padrão da plataforma, `public, max-age=0, must-revalidate`, que atende ao RF-06.

## Componentes

### Regras da hospedagem (`scripts/hospedagem.mjs`)

Usadas pelo servidor local, pela conferência e pelos testes. Só a primeira lê o disco; as outras são funções puras:

- **`arquivosServidos(pasta)`**: os arquivos de `public/`, menos o `_headers`.
- **`enderecoDe(arquivo)`**: o endereço de um arquivo de `public/`. `index.html` vira `/`, `nivel-1.html` vira `/nivel-1`, e o resto fica com o próprio caminho.
- **`origemPublica(configuracao)`**: a origem do site, montada da rota do `wrangler.json` (ADR-2). Com `enderecoDe`, dá o endereço absoluto de um arquivo.
- **`lerRegras(texto)`**: as regras do `_headers`, na ordem em que a plataforma as aplica. Recusa com erro o que não sabe interpretar (ADR-5).
- **`cabecalhosDe(regras, caminho)`**: os cabeçalhos que um caminho recebe, com o `!` aplicado.

### Servidor local (`e2e/servidor.mjs`)

Para cada pedido, na ordem:

1. O caminho é de uma página sem `.html`, da raiz ou de outro arquivo: responde 200.
2. O caminho termina em `.html` e o arquivo existe: responde 307 para o endereço sem `.html`, mantendo a busca. O destino é montado a partir do arquivo achado em `public/`, nunca do texto do pedido, para um caminho com `//` não virar um redirecionamento para fora.
3. Qualquer outro, inclusive `/_headers`: responde 404 com o `404.html`.

As respostas 200 e 404 levam os cabeçalhos do `_headers`. O servidor continua escutando só em 127.0.0.1 e não sai de `public/`.

### Workflow de deploy (`.github/workflows/deploy.yml`)

Dispara quando o workflow `CI` termina na `main` e à mão. O job `publicar` só roda se o disparo manual vier da `main`, ou se o run do CI terminou com sucesso, veio de `push` e é do próprio repositório. Passos:

1. Baixa o commit que o CI aprovou, sem deixar o token do GitHub no disco.
2. Confere que ele ainda é a ponta da `main`. Se não for, avisa e pula o resto (RF-07). No disparo à mão, confere também que o CI passou nele e, se não passou, falha sem publicar.
3. Instala o Node.
4. Baixa o `wrangler`, sem segredo no ambiente.
5. Publica, com os segredos `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` só neste passo e o commit na mensagem do deploy.
6. Roda a conferência.
7. Mede com o Lighthouse, no celular e no desktop.
8. Guarda os relatórios do Lighthouse por 14 dias.

Os passos 6 a 8 rodam sempre que o 5 deu certo, mesmo que um deles falhe, para o run mostrar tudo de uma vez. Os deploys esperam em fila (`queue: max`), e nenhum é cancelado no meio do envio.

### Conferência (`scripts/conferir-hospedagem.mjs`)

Lê o endereço do `wrangler.json`, lista `public/` e faz os pedidos sem seguir redirecionamento. Verifica:

| Verificação    | O que exige                                                                                                                                  |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Cada arquivo   | 200, os mesmos bytes do repositório, o `Content-Type` do tipo dele, os cabeçalhos de `cabecalhosDe` com o valor exato e o cache que revalida |
| Cada `.html`   | O endereço com `.html` redireciona para o sem `.html`                                                                                        |
| Página de erro | Um caminho inexistente, com subpastas, dá 404 com os bytes do `404.html` e os cabeçalhos                                                     |
| `_headers`     | Não é servido: dá 404                                                                                                                        |
| `http://`      | Redireciona para `https://`                                                                                                                  |

A plataforma pode pôr um bloco gerenciado na frente do `robots.txt`, terminado em `# END Cloudflare Managed Content`. A conferência o ignora e compara o resto.

Logo depois do deploy, um ponto da rede ainda pode servir a versão anterior. Por isso a conferência que falha se repete, até quatro vezes com 30 s entre elas, e só a última reprova. A tabela sai no terminal e no resumo do run, com a tentativa em que passou.

## Interfaces

**Endereços públicos.** `/`, `/nivel-1` a `/nivel-5`, `/gerenciador` e `/licencas`. Os mesmos com `.html` redirecionam.

**O que o workflow espera do GitHub.** O ambiente `producao`, restrito à `main`, com os segredos `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`.

**Comando.** `pnpm hospedagem:conferir` roda a conferência à mão, contra o endereço público.

**`<head>` das páginas de conteúdo:**

```html
<link rel="canonical" href="https://cofre-de-vidro.ryanmorais.com.br/nivel-1" />
<meta property="og:url" content="https://cofre-de-vidro.ryanmorais.com.br/nivel-1" />
<meta property="og:image" content="https://cofre-de-vidro.ryanmorais.com.br/social.png" />
```

## ADRs

### ADR-1 — Workers Static Assets, sem código de servidor

**Decisão.** O projeto da Cloudflare só tem arquivos: `wrangler.json` sem `main`. Atende: RF-01, RF-03, RNF-02, RNF-03.
**Alternativas.** (a) GitHub Pages, que não deixa definir cabeçalhos; (b) Cloudflare Pages, que tem o mesmo `_headers`, mas cuja documentação indica o Workers para projeto novo.
**Porquê.** O pedido a arquivo estático é gratuito e sem limite, os cabeçalhos e a página de erro são configurados em arquivo, e o site cabe com folga nos limites do plano gratuito (20.000 arquivos, 25 MiB por arquivo).
**Trade-off.** O `_headers` e o `wrangler.json` são formatos desta plataforma: mudar de hospedagem pede traduzi-los.

### ADR-2 — O endereço público tem uma fonte só

**Decisão.** A rota do `wrangler.json` é o endereço. A conferência o lê de lá, e um teste compara com ela os `canonical`, os `og:url`, os `og:image`, o `robots.txt`, o `sitemap.xml` e os endereços medidos pelo Lighthouse. Atende: RF-01, RF-12.
**Alternativas.** (a) Uma constante em `public/js/`, código no navegador só para servir a um teste; (b) gerar os arquivos a partir da rota, o que criaria um passo de build.
**Porquê.** É o arquivo que de fato põe o site no ar. Se ele mudar, o teste aponta cada lugar que ficou para trás.
**Trade-off.** O endereço fica repetido nos HTML, e a troca é feita em cada um.

### ADR-3 — Links sem `.html`, e o servidor local responde igual

**Decisão.** Todo link interno usa o endereço sem `.html`, e o `e2e/servidor.mjs` passa a atendê-lo e a redirecionar o antigo. Atende: RF-02, RNF-06.
**Alternativas.** (a) Manter os links com `.html` e pagar um redirecionamento por clique; (b) desligar o tratamento de HTML da plataforma, o que deixa sem garantia documentada a raiz servir o `index.html`; (c) uma pasta por página (`nivel-1/index.html`), que deixa o endereço com barra no fim e move todos os arquivos.
**Porquê.** O endereço curto é o que se dita em aula e o que aparece na barra do navegador. Com o servidor local igual à hospedagem, os testes acusam um link que redireciona.
**Trade-off.** Um servidor estático simples, que só entrega o arquivo com o nome exato, não segue mais os links do site. O README aponta o servidor do repositório.

### ADR-4 — Uma política para o site e uma exceção para o arquivo do Worker

**Decisão.** A regra `/*` manda a CSP da `<meta>` das páginas, mais `frame-ancestors 'none'`. A regra do `/js/argon2-trabalhador.js` troca a CSP por outra, com scripts da própria origem e `'wasm-unsafe-eval'`. Atende: RF-04, RF-05.
**Alternativas.** (a) `'wasm-unsafe-eval'` em todas as respostas, que daria às nove páginas uma permissão que nenhuma usa; (b) tirar a CSP do arquivo do Worker, que o deixaria sem política; (c) só a `<meta>`, sem `frame-ancestors` nem política no Worker.
**Porquê.** Um Worker carregado por endereço segue a CSP da resposta do arquivo dele. Medido em 2026-12-19 no Chromium, no Firefox e no WebKit, com cabeçalhos de verdade: com a política das páginas em tudo, os três recusam compilar o WebAssembly; com a exceção, os três derivam a chave.
**Sem `Cross-Origin-Opener-Policy`.** Ela faz o navegador trocar de processo ao receber a página, e o WebKit às vezes cancela a própria navegação nessa troca ([bug 325840](https://bugs.webkit.org/show_bug.cgi?id=325840)). Alternativa descartada: mantê-la no site e tirá-la só do servidor dos testes, que deixaria o risco com quem visita e o teste sem ver o que vai ao ar.
**Trade-off.** Sem ela, a página que abriu o site por `window.open` mantém a referência da janela e pode levá-la a outro endereço. A exceção é presa ao caminho do arquivo: renomear o Worker sem mudar o `_headers` quebra o nível 4. Os testes do nível 4 rodam com os cabeçalhos aplicados e acusam isso.

### ADR-5 — Um leitor do `_headers` para o servidor, a conferência e os testes

**Decisão.** O `scripts/hospedagem.mjs` interpreta o `_headers` e aceita só o que o arquivo usa: o padrão `/*`, caminhos exatos, comentários, cabeçalhos e a remoção com `!`. Outro padrão (`/js/*`, `:nome`), duas regras que somariam o mesmo cabeçalho e `!` sem o espaço são erro. Atende: RF-04, RF-05, RNF-04.
**Alternativas.** (a) Os testes rodarem com o `wrangler dev`, fiel à plataforma, mas com a árvore dele dentro das dependências do projeto e do `pnpm audit`; (b) cabeçalhos repetidos no servidor local, que divergiriam do arquivo sem ninguém notar.
**Porquê.** O teste no navegador roda com o mesmo arquivo que vai ao ar. Recusar o que não entende impede que o leitor interprete errado em silêncio.
**Trade-off.** É uma imitação pequena da plataforma. A conferência do ADR-7 compara cada resposta de verdade com o que este leitor espera e acusa a diferença.

### ADR-6 — Deploy encadeado no CI, com o `wrangler` por `npx` e sem instalar dependências

**Decisão.** O `deploy.yml` dispara por `workflow_run` do `CI`. O job não roda `pnpm install`: o `public/vendor/` é versionado, e a conferência só usa módulos do Node. O `wrangler` vem por `npx`, com a versão numa variável e `npm_config_min_release_age` de 7 dias para a árvore dele. Atende: RF-07, RF-08, RNF-05.
**Alternativas.** (a) `push` com um job que repete o portão, duplicando o CI; (b) o `wrangler` em `devDependencies`, com a árvore dele na auditoria obrigatória; (c) a ação oficial do `wrangler`, mais um código de terceiros junto do segredo; (d) a integração da própria Cloudflare com o GitHub, sem segredo no GitHub, mas que publica sem esperar o CI nem rodar a conferência.
**Porquê.** CI vermelho, PR e fork nunca chegam ao passo que publica, nem pelo disparo à mão. Sem instalar dependências, o único código de terceiros no job que recebe o segredo é o das ações fixadas, o do `wrangler` e, depois de publicar, o do Lighthouse.
**Trade-off.** O Dependabot não vê o que vem por `npx`: as duas versões são revisadas à mão. O `workflow_run` usa o arquivo da `main`, então uma mudança no workflow só se prova depois do merge.

### ADR-7 — A conferência compara todos os arquivos

**Decisão.** A cada deploy, cada arquivo de `public/` é pedido ao endereço público e comparado byte a byte. A falha deixa o run vermelho e não desfaz o deploy. Atende: RF-10, RNF-01.
**Alternativas.** (a) Uma amostra, que deixa passar o arquivo que não foi escolhido; (b) desfazer sozinho na falha, quando uma queda de rede passageira derrubaria um deploy bom.
**Porquê.** São menos de 50 arquivos e 1,3 MB, então conferir tudo custa segundos. A igualdade transforma "a hospedagem não injeta nada" em fato verificado.
**Trade-off.** Quem visita já recebe o deploy ruim enquanto o run avisa; a volta é a do ADR-10. A conferência vê o que o servidor do GitHub recebe, que pode diferir do que chega a um navegador.

### ADR-8 — Lighthouse em duas páginas, com dois limites

**Decisão.** O `@lhci/cli`, por `npx`, mede `/` e `/nivel-4` três vezes em cada formato, pela medida mediana. Reprovam a acessibilidade abaixo de 100 e o peso acima de 150.000 bytes. Desempenho, boas práticas e SEO abaixo de 90 viram aviso. Atende: RF-11.
**Alternativas.** (a) As oito páginas, 48 medidas por deploy, quando a acessibilidade de todas já é conferida no CI pelo axe; (b) limite também nas outras notas, que variam entre medidas sem mudança no site.
**Porquê.** A inicial é a porta de entrada, e a do nível 4, a mais pesada. O que elas têm de comum (fontes, folhas, cabeçalho) cobre as outras.
**Trade-off.** Um peso novo só na página do gerenciador passa sem aviso.

### ADR-9 — Descoberta sem passo de build

**Decisão.** `canonical`, `og:url` e `og:image` ficam escritos em cada página, e o `sitemap.xml` é escrito à mão, sem `<lastmod>`. Um teste compara o mapa com as páginas de `public/`, menos a de erro. Atende: RF-12.
**Alternativas.** (a) Gerar o mapa no deploy, e o que vai ao ar deixaria de ser o que está no repositório; (b) `<lastmod>` à mão, que envelhece sem ninguém notar.
**Porquê.** São oito endereços estáveis. O teste garante que uma página nova não fique de fora.
**Trade-off.** O teste que recusa recurso de outra origem ganha uma exceção: o `<link rel="canonical">` com o endereço exato da página, que o navegador não carrega.

### ADR-10 — Segredo mínimo e dois caminhos de volta

**Decisão.** O token da plataforma alcança só uma conta e uma zona, com as permissões que o deploy usa, e vive no ambiente `producao`. Para desfazer: reverter o commit por PR, e o deploy republica; numa emergência, `wrangler rollback`, e depois o revert. Os dois são exercitados uma vez depois do primeiro deploy. Atende: RF-08, RF-09.
**Alternativas.** (a) Segredo do repositório, que qualquer workflow de qualquer branch leria; (b) só o revert, que espera o CI inteiro, de 7 a 9 minutos.
**Porquê.** Um segredo vazado alcança o mínimo, e um caminho de volta nunca exercitado é só uma esperança.
**Trade-off.** Depois de um `rollback`, a `main` e o ar ficam diferentes até o revert entrar.

### ADR-11 — O relatório de erro de rede da plataforma fica ligado

**Decisão.** O Network Error Logging (NEL) fica como a plataforma o entrega, nos cabeçalhos `NEL` e `Report-To`, e os README dizem que ele existe. Atende: RNF-01, RF-13.
**Alternativas.** (a) Desligá-lo, o que vale para o domínio inteiro, e não só para este site; (b) tirar os dois cabeçalhos pelo `_headers`, o que a documentação não garante para cabeçalho posto na borda.
**Porquê.** O navegador de quem visita avisa a Cloudflare quando um pedido ao site falha na rede (DNS, conexão ou certificado), e isso ajuda a perceber uma falha que a conferência do deploy não vê. O relatório fala do pedido que falhou, não do que a pessoa faz nos níveis.
**Trade-off.** O relatório não aponta erro dentro de uma página nem arquivo faltando: isso fica com os testes e com a conferência. E é uma conexão a outra origem que a CSP não controla. Por isso a documentação a declara, em vez de prometer que nenhuma existe.

## Impacto no código existente

- **As nove páginas:** o destino dos links do cabeçalho, do rodapé, da sequência dos níveis e do texto, e o `<head>`. Os testes que exigem cabeçalho e rodapé iguais em todas continuam valendo.
- **`e2e/servidor.mjs`:** endereços, redirecionamento e cabeçalhos novos; tipos `.xml` e arquivo sem extensão.
- **`e2e/*.spec.js`:** abrem as páginas pelos endereços novos. A lista de páginas, repetida em dois arquivos, passa a usar `enderecoDe`.
- **`e2e/links.spec.js`:** pede cada destino sem seguir redirecionamento, então um link com `.html` reprova.
- **`test/paginas.test.js`:** a imagem social absoluta, o `canonical` e o `og:url`, e a exceção do ADR-9.
- **Documentação (RF-13):** os dois README, o `CLAUDE.md` e o `docs/stack.md` passam a dizer o endereço do site, o que o serve e os comandos novos.
- **Spec 002:** os endereços com `.html` da seção "Interfaces" dela e a frase "funciona em qualquer servidor estático" (decisão 3) dão lugar ao ADR-3 daqui. O ADR-8 dela continua valendo: a CSP por `<meta>` fica nas páginas.

## Riscos

- **O primeiro deploy cria o domínio e o certificado**, e isso pode levar minutos. A conferência pode reprovar esse run; ela roda de novo à mão, sem publicar outra vez.
- **Uma configuração da zona pode reescrever conteúdo** (injeção de estatística, ofuscação de e-mail). A comparação byte a byte acusa o arquivo.
- **A página de erro pode vir sem os cabeçalhos**, que a documentação da plataforma não garante para ela. A conferência verifica, e a `<meta>` da página continua valendo.
- **O Lighthouse pode contar mais bytes que a medida local.** Os 150 kB deixam metade de folga sobre os 99 kB medidos.

## Estratégia de testes

**Pontos de encaixe:**

| Ponto                                                    | O que pega                                                                                                                | O que deixa passar                                      |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `enderecoDe`, `lerRegras` e `cabecalhosDe`               | Endereço errado, `!` ignorado, regra que o leitor não entende                                                             | O que a plataforma faz de diferente                     |
| Os arquivos `wrangler.json`, `_headers`, mapa e páginas  | Endereço divergente, CSP do cabeçalho diferente da `<meta>`, permissão de WebAssembly fora do Worker, página fora do mapa | O efeito no navegador                                   |
| O servidor local, por HTTP                               | Status, redirecionamento, cabeçalhos e saída de `public/`                                                                 | O que a plataforma faz de diferente                     |
| As páginas no navegador, com os cabeçalhos               | Violação da CSP, o nível 4 bloqueado, link que redireciona                                                                | O que só acontece no endereço público                   |
| `conferir(…)`, com o buscador de respostas por parâmetro | Cada defeito que a conferência promete acusar                                                                             | Um defeito que ela não procura                          |
| O texto do `deploy.yml`                                  | Disparo aberto demais, segredo fora do passo, versão solta, ação sem SHA                                                  | Um erro que só aparece ao rodar; o disparo manual cobre |

**Rede.** Nenhum teste sai da máquina: a conferência recebe respostas montadas a partir de `public/`, e o servidor local só escuta em 127.0.0.1.

**Controles positivos.** A conferência passa com as respostas certas e falha com cada uma destas: um byte trocado, um cabeçalho a menos, a CSP das páginas no arquivo do Worker, a permissão de WebAssembly numa página, cache longo, `.html` que responde 200, página de erro com status 200, `_headers` servido e `http://` respondido sem redirecionar. A repetição é testada com a espera injetada, sem relógio: falha na primeira e passa na segunda; falha em todas e reprova.

**Vistos falhando.** Sem a regra do Worker no `_headers`, o ataque do nível 4 tem de falhar no navegador. Com um link de volta ao `.html`, o `e2e/links.spec.js` tem de acusar. Com uma página a menos no mapa, o teste do mapa tem de acusar. Cada condição do `deploy.yml` é retirada uma vez.

**Antes do primeiro deploy.** Na versão fixada no workflow, o `wrangler deploy --dry-run` confere localmente o `wrangler.json`, e o `wrangler dev` confere o `_headers`, que o `--dry-run` não lê.

## Notas de implementação

- **Servidor local (Etapa 0):** compara o caminho pedido, só decodificado, com a lista de arquivos de `public/`, sem normalizar `..` nem `//`. Por isso um caminho que sairia da pasta, ou que começa com `//`, não casa com nada e recebe o 404. O nome também diferencia maiúsculas de minúsculas em qualquer sistema.
- **Comparação da Etapa 0:** as nove páginas ficaram iguais ao desenho de referência em 40 pares (390 e 1280 px, temas claro e escuro, e o menu aberto da inicial), elemento por elemento. Os controles positivos reprovaram: um link do rodapé deslocado 7 px e um link do texto com outra cor.
- **Vistos falhando na Etapa 0:** 25 sabotagens, cada uma reprovou o teste que a guarda, e nenhum teste do `e2e/enderecos.spec.js` ficou sem falhar uma vez. Entre elas: a raiz e o `.html` no meio do nome em `enderecoDe`, o redirecionamento montado a partir do texto do pedido, a busca perdida, o 404 com status 200, o `..` que sai de `public/`, um link do rodapé de volta ao `.html` e o detector de links seguindo o redirecionamento.
- **Leitor do `_headers` (Etapa 1):** segue o código público do `workers-sdk`, conferido em 2026-12-19. A plataforma aplica as regras na ordem dos bytes do caminho, e não na do arquivo, e ignora a linha que não entende, só com um aviso no log do deploy. O leitor usa a mesma ordem e recusa com erro o que ela ignoraria. Recusa também o caminho repetido, o cabeçalho repetido na regra e a remoção de um cabeçalho que nenhuma regra anterior define.
- **Servidor com cabeçalhos (Etapa 1):** o `_headers` é lido a cada pedido, e um erro nele derruba o servidor com a mensagem. O redirecionamento 307 sai sem esses cabeçalhos.
- **Duas políticas na página (Etapa 1):** a CSP da `<meta>` e a do cabeçalho valem juntas, e cada uma avisa da mesma violação. O detector do `e2e/geral.spec.js` passou a copiar a lista no primeiro aviso da sentinela, porque o segundo chega ao documento, medido nos três motores.
- **Vistos falhando na Etapa 1:** 37 sabotagens, 32 nos testes de unidade e 5 nos do navegador, e nenhum teste novo ou mudado ficou sem falhar uma vez. Entre elas: o `!` ignorado, uma diretiva a mais, a permissão de WebAssembly na regra `/*`, o HSTS com `includeSubDomains` e com `preload`, um `Cache-Control` e as respostas 200 e 404 sem os cabeçalhos. Sem a regra do Worker, o ataque do nível 4 falha no Chromium, no Firefox e no WebKit.
- **Versão do `wrangler` (Etapa 2):** 4.173.1, publicada em 2026-12-10, a mais nova com mais de 7 dias em 2026-12-19. O `--dry-run` dela aceita o `wrangler.json` e recusa um valor errado nele, mas não lê o `_headers`: uma linha inválida passou sem aviso. O `wrangler dev` lê, aceitou as duas regras do site e acusou a linha inválida.
- **A plataforma, conferida no `wrangler dev` (Etapa 2):** a página sem `.html`, o 307 com a busca mantida, o 404 com os bytes do `404.html` (também para `/_headers` e em subpasta) e os cabeçalhos respondem como no servidor local. Duas diferenças contam para a conferência da Etapa 3: o 307 também leva os cabeçalhos do `_headers`, e o arquivo sem extensão sai sem `Content-Type`.
- **Vistos falhando na Etapa 2:** 41 sabotagens, e nenhum teste novo ou mudado ficou sem falhar uma vez. Entre elas: o `workers_dev` ligado, um `main` a mais, a rota trocada, o `canonical` e o `og:url` de outra página, um `<link>` externo que não é `canonical`, o `noindex` retirado da página de erro, uma página fora do mapa, a de erro dentro dele e um `Disallow` no `robots.txt`.
- **Os tipos que a plataforma manda (Etapa 3):** conferidos em 2026-12-19 num site já publicado nela. As páginas, as folhas e os módulos saem sem `charset`; o `robots.txt` com o bloco gerenciado sai com `charset=utf-8`; o arquivo sem extensão sai sem `Content-Type`. A conferência aceita o tipo com ou sem `charset=utf-8` e recusa outro `charset`. Um arquivo de extensão nova em `public/` para a conferência com erro até o tipo dele entrar na lista.
- **Conferência contra o código da plataforma (Etapa 3):** com o `wrangler dev` 4.173.1 no lugar do endereço público, 57 dos 58 pedidos passaram. O que reprovou foi o `http://`, porque o servidor local não tem HTTPS. O comando de verdade, rodado antes do primeiro deploy, reprovou nas quatro tentativas com o motivo (o domínio ainda não existe) e saiu com código 1.
- **Vistos falhando na conferência (Etapa 3):** 47 sabotagens, e nenhum dos 40 testes novos ficou sem falhar uma vez. Entre elas: o corpo comparado só pelo tamanho, o cabeçalho comparado por trecho, o `charset` ignorado, o destino comparado só pelo caminho, o `http://` que redireciona para ele mesmo, a falha de conexão engolida, a repetição desligada, o código de saída sempre 0 e o redirecionamento seguido.
- **Versão do Lighthouse CI (Etapa 3):** `@lhci/cli` 0.17.0, publicada em 2026-12-09, com o Lighthouse 13.8.0. Instala com a carência de 7 dias na árvore.
- **Medida local do Lighthouse (Etapa 3):** em 2026-12-19, com o servidor local atrás de brotli de nível 4, a inicial pesou 79 kB e a do nível 4, 113 kB, iguais no celular e no desktop, com 100 em acessibilidade, desempenho e boas práticas. Sem compressão, a do nível 4 tem 220 kB e reprova: foi assim que o limite de peso foi visto falhando.
- **SEO em 92 (Etapa 3):** o Lighthouse busca o `robots.txt` de dentro da página, e a CSP (`default-src 'none'`) recusa essa conexão. A auditoria `robots-txt` sai como inválida com o arquivo certo. Liberar a conexão abriria a regra de que nada sai do navegador, então a nota fica em 92, acima do aviso de 90.
- **`npx --no-install` no passo com segredo (Etapa 3):** usa o `wrangler` que o passo anterior baixou e sai com código 1 se ele faltar, conferido nos dois casos. O `npx --no`, parecido, toma o nome do pacote como valor dele, imprime a versão do npm e sai com código 0: o deploy ficaria verde sem publicar.
- **Vistos falhando no deploy (Etapa 3):** 67 sabotagens, e nenhum dos 27 testes do `test/deploy.test.js` ficou sem falhar uma vez. Entre elas: cada termo da condição do job retirado, o segredo e o token do GitHub no `env:` do job, a carência zerada e a versão solta num `env:` de dentro, o CI não conferido no disparo à mão, a ação por tag, a fila retirada, a ponta da `main` invertida e a conferência com `|| true`.
- **WebKit e a `Cross-Origin-Opener-Policy` (2026-12-19):** um teste do WebKit no CI parou 30 s abrindo o nível 4, com a resposta já entregue pelo servidor e a página em `about:blank`. Medido no runner do CI (WebKit do Playwright 1.66.0), abrindo a página em contexto novo: com o cabeçalho, 95 travamentos em 59.426 aberturas, inclusive numa página mínima só com ele; sem o cabeçalho, nenhum em 66.708. O cabeçalho, da Etapa 1, saiu do site (decisão 9 dos requisitos).
- **Primeiro deploy (Etapa 4):** em 2026-12-19, do commit 87f67f0. A conferência passou na terceira tentativa de quatro: nas duas primeiras, o domínio recém-criado ainda não respondia no DNS.
- **Medida do Lighthouse no endereço público (Etapa 4):** Lighthouse 13.8.0, a rodada representativa de três. A inicial pesou 80,7 kB no celular e 80,8 kB no desktop; a do nível 4, 116,3 kB e 116,1 kB. Nas quatro medições, acessibilidade e boas práticas em 100 e SEO em 92; desempenho em 99 na inicial no celular e em 100 no resto. O maior elemento da tela aparece em 0,9 s no celular e em 0,3 s no desktop.
- **O site no ar, no navegador (Etapa 4):** os testes de `e2e/` rodaram contra o endereço público, num Windows, menos o `e2e/enderecos.spec.js`, que fala HTTP sem TLS com o servidor local (a conferência cobre os mesmos endereços). No Chromium e no Firefox, todos passaram: os cinco níveis, o guia, nenhum erro de CSP no console e nenhum pedido a outra origem. No WebKit, falharam 12: nove do nível 3, por tempo, e três de foco pelo Tab, que falham igual no servidor local do Windows e passam no CI, no Linux.
- **O `workers.dev` (Etapa 4):** o endereço de produção e o das versões prévias estão desligados e respondem 404 com um erro da própria plataforma, sem nada do site.
- **Os dois caminhos de volta (Etapa 4):** exercitados em 2026-12-19 com uma palavra a mais na descrição do `404.html` (#27). O retorno de versão da plataforma pôs a versão anterior no ar em segundos: a conferência passou contra o commit dela e reprovou contra o do #27, pelos bytes da página de erro. Com a versão do #27 de volta ao ar, o revert (#28) entrou na `main`, o deploy republicou o estado anterior e a conferência passou contra a `main`.
