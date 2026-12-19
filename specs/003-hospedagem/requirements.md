---
feature: A hospedagem, com o site no ar num endereço só, os cabeçalhos de segurança, o deploy da main e a conferência do que foi publicado
status: em andamento
date: 2026-12-19
related: [001-fundacao/requirements.md, 002-site/requirements.md]
origin: concepção
---

# 003 — A hospedagem — Requisitos

Issue de acompanhamento: [#18](https://github.com/ryanvmorais/cofre-de-vidro/issues/18).

## Contexto e problema

A spec 002 entregou o site completo em `public/`: a página inicial, os cinco níveis, o guia do gerenciador, as licenças e a página de erro, com 44 arquivos e 1,3 MB ao todo. Ele só abre para quem clona o repositório e roda o servidor local. Esta spec o põe num endereço público, `https://cofre-de-vidro.ryanmorais.com.br`.

Quatro pontos do site atual dependem da hospedagem:

- **A CSP vai só por `<meta>`** (ADR-8 da spec 002). Por esse caminho, `frame-ancestors` não vale, e os outros cabeçalhos de segurança não existem.
- **O Worker do Argon2id está sem política própria.** Um Worker carregado por endereço segue a política que vem na resposta do arquivo dele, não a da página. Quando o servidor passar a mandar a CSP em todas as respostas, a política das páginas, que não libera WebAssembly, impediria o ataque do nível 4.
- **Os links internos terminam em `.html`.** A plataforma escolhida serve a página em `/nivel-1` e redireciona `/nivel-1.html` para lá, então cada clique custaria um redirecionamento.
- **A imagem social é um caminho relativo** (`/social.png`), e quem monta a prévia de um link espera um endereço absoluto. As páginas também não declaram `canonical`.

## Objetivos

- **Site no ar** em HTTPS, num endereço só, com o conteúdo de `public/` da `main`.
- **Deploy automático e auditável**: o que está no ar é o commit da `main` que passou no CI.
- **Cabeçalhos de segurança** do servidor em toda resposta, com a permissão de WebAssembly só onde ela é usada.
- **Endereços curtos**, sem `.html`, iguais nos links, no `canonical` e no mapa do site.
- **O site no ar igual ao do repositório**, conferido depois de cada deploy.
- **Prévia e buscador** com endereço absoluto desde o primeiro deploy.

## Não-objetivos

- Estatística de visita, Web Analytics ou qualquer coleta.
- Função, API ou código de servidor: o site é só arquivo.
- Endereço público de pré-visualização por PR.
- Lighthouse nos PRs: a medição desta spec é a do endereço público.
- Mudar o texto, o desenho ou o comportamento das páginas, além dos endereços dos links e do que o buscador e a prévia leem no `<head>`.
- Outros endereços do mesmo domínio.

## Personas

- Como **pessoa que estuda**, quero abrir o site por um link, no celular ou no computador, e fazer os cinco ataques sem instalar nada.
- Como **professor**, quero um endereço curto para projetar e ditar em aula (`/nivel-3`), para a turma chegar à mesma página.
- Como **quem recebe o link**, quero ver o título, a descrição e a imagem do site na prévia, para saber o que vou abrir.
- Como **mantenedor**, quero que o merge na `main` publique sozinho, que um deploy ruim se desfaça em minutos e que um segredo vazado alcance o mínimo possível.

## Requisitos funcionais

### RF-01 — Servir o site num endereço só

- **Given** o deploy feito
  **When** se abre `https://cofre-de-vidro.ryanmorais.com.br/`
  **Then** a resposta tem status 200, HTTPS válido e o conteúdo do `index.html`.
- **Given** um pedido por `http://`
  **When** ele chega ao domínio
  **Then** é redirecionado para `https://`, nunca respondido com o site em texto claro.
- **Given** o endereço `*.workers.dev` do projeto ou uma pré-visualização da plataforma
  **When** se abre
  **Then** não serve o site.
- **Given** a configuração da hospedagem
  **When** é lida
  **Then** envia só `public/`, e nada fora dela.

### RF-02 — Abrir cada página sem `.html`

- **Given** uma página de conteúdo que não é a inicial (`nivel-1` a `nivel-5`, `gerenciador`, `licencas`)
  **When** se abre o endereço sem `.html` (`/nivel-1`)
  **Then** a resposta tem status 200 e o conteúdo da página.
- **Given** o mesmo endereço com `.html` (`/nivel-1.html`)
  **When** se abre
  **Then** redireciona para o endereço sem `.html`.
- **Given** qualquer página
  **When** se segue um link interno
  **Then** ele leva direto ao destino, sem passar por redirecionamento.
- **Given** o servidor local do repositório
  **When** recebe os mesmos endereços
  **Then** responde como a hospedagem: a página sem `.html`, o redirecionamento com `.html` e a página de erro com status 404 no resto.

### RF-03 — Responder 404 com a página de erro

- **Given** um endereço que não existe, inclusive em pasta que não existe (`/nada`, `/a/b/c`)
  **When** se abre
  **Then** a resposta tem status 404 e o conteúdo do `404.html`, com estilo, ícone e links funcionando.

### RF-04 — Mandar os cabeçalhos de segurança

- **Given** qualquer resposta com um arquivo de `public/`, ou com a página de erro
  **When** os cabeçalhos são examinados
  **Then** trazem `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` desligando o que o site não usa e `Cross-Origin-Resource-Policy`, que impede outra origem de embutir os arquivos.
- **Given** a CSP do cabeçalho e a da `<meta>` de cada página
  **When** são comparadas
  **Then** têm as mesmas diretivas, e o cabeçalho acrescenta `frame-ancestors 'none'`.
- **Given** o `Strict-Transport-Security`
  **When** é examinado
  **Then** vale por um ano, sem `includeSubDomains` e sem `preload`.

### RF-05 — Liberar WebAssembly só no Worker do Argon2id

- **Given** a resposta do arquivo do Worker (`/js/argon2-trabalhador.js`)
  **When** a CSP é examinada
  **Then** há uma política só, que permite scripts da própria origem e `'wasm-unsafe-eval'`, e nada além disso.
- **Given** qualquer outra resposta do site
  **When** a CSP é examinada
  **Then** não contém `'wasm-unsafe-eval'`.
- **Given** o nível 4 servido com os cabeçalhos da hospedagem
  **When** se ativa o ataque
  **Then** o Argon2id roda e o ataque termina como na spec 002, sem violação da CSP.

### RF-06 — Entregar a versão nova a quem volta

- **Given** qualquer arquivo do site
  **When** o cabeçalho de cache é examinado
  **Then** o navegador revalida antes de reusar a cópia, para um deploy novo nunca misturar arquivos de versões diferentes.

### RF-07 — Publicar a `main` depois do CI verde

- **Given** um merge na `main`
  **When** todos os jobs do CI terminam com sucesso
  **Then** o deploy publica aquele commit, e o registro do deploy guarda qual foi.
- **Given** um CI que falhou, um PR aberto ou um fork
  **When** o workflow do CI termina
  **Then** nada é publicado, e o segredo do deploy não é entregue.
- **Given** dois merges seguidos
  **When** o deploy do mais antigo começa depois de a `main` avançar
  **Then** ele é pulado, e o do mais novo publica.
- **Given** a `main` sem commit novo
  **When** quem mantém o projeto dispara o workflow à mão
  **Then** a ponta da `main` é publicada de novo.

### RF-08 — Guardar o segredo do deploy com o menor alcance

- **Given** o workflow de deploy
  **When** é lido
  **Then** o segredo vem de um ambiente do GitHub restrito à `main` e entra só no passo que publica.
- **Given** a ferramenta de deploy
  **When** é usada
  **Then** tem versão fixa, não entra no `package.json` e foi instalada num passo anterior, sem o segredo.

### RF-09 — Desfazer um deploy ruim

- **Given** um site quebrado no ar
  **When** o commit é revertido na `main`
  **Then** o deploy republica o estado anterior, sem passo manual.
- **Given** uma emergência
  **When** se usa o retorno de versão da plataforma
  **Then** a versão anterior volta ao ar sem esperar o CI.

### RF-10 — Conferir o que está no ar depois de cada deploy

- **Given** o site recém-publicado
  **When** a conferência roda
  **Then** compara cada arquivo de `public/` com o que o endereço público responde, e falha se algum byte diferir, se faltar um cabeçalho do RF-04, do RF-05 ou do RF-06, se um redirecionamento do RF-02 não acontecer ou se a página de erro não vier com status 404.
- **Given** um recurso da plataforma que injeta ou reescreve conteúdo
  **When** ele altera uma resposta
  **Then** a comparação acusa a diferença e o arquivo.
- **Given** o bloco gerenciado que a plataforma pode pôr na frente do `robots.txt`
  **When** o arquivo é comparado
  **Then** o bloco é ignorado, e o resto tem de ser idêntico ao do repositório.
- **Given** uma falha da conferência
  **When** ela persiste depois das novas tentativas
  **Then** o run fica vermelho, com a tabela do que falhou, e o deploy não é desfeito sozinho.

### RF-11 — Medir o endereço público com o Lighthouse

- **Given** o site recém-publicado
  **When** o Lighthouse mede a página inicial e a do nível 4, no celular e no desktop
  **Then** o run falha se a nota de acessibilidade ficar abaixo de 100 ou se a abertura da página transferir mais de 150 kB.
- **Given** as notas de desempenho, boas práticas e SEO
  **When** a medição termina
  **Then** ficam registradas no run, sem reprovar.

### RF-12 — Dar o endereço absoluto à prévia e ao buscador

- **Given** uma página de conteúdo
  **When** o `<head>` é examinado
  **Then** tem `canonical` e `og:url` com o endereço absoluto dela, sem `.html`, e `og:image` com o endereço absoluto da imagem social.
- **Given** a página de erro
  **When** o `<head>` é examinado
  **Then** tem a imagem social com endereço absoluto, continua com `robots: noindex` e não declara `canonical` nem `og:url`.
- **Given** `/robots.txt` e `/sitemap.xml`
  **When** são pedidos
  **Then** respondem 200: o primeiro permite todo o site e aponta o segundo, e o segundo lista as oito páginas de conteúdo, nos mesmos endereços dos `canonical`.
- **Given** o endereço público
  **When** aparece em qualquer arquivo de `public/`
  **Then** é o mesmo da configuração da hospedagem, e um teste compara todos com ela.

### RF-13 — Dizer onde o site está

- **Given** os README nas duas línguas, o `CLAUDE.md` e o `docs/stack.md`
  **When** a spec é concluída
  **Then** dizem o endereço do site e o que o serve, e os README dizem que o navegador avisa a Cloudflare quando um pedido ao site falha, sem nada do que a pessoa faz nos níveis.
- **Given** o repositório
  **When** é lido
  **Then** tem a configuração, o workflow e os nomes do ambiente e dos segredos esperados, nunca os valores.

## Requisitos não-funcionais

### RNF-01 — O que a pessoa faz não sai do navegador

A hospedagem não acrescenta script nem imagem às páginas. O servidor recebe só o pedido de cada arquivo: o que a pessoa faz nos níveis continua no navegador dela (RNF-01 da spec 002). A única conexão a outra origem é o relatório de erro de rede da plataforma (Network Error Logging, NEL), que o próprio navegador envia à Cloudflare quando um pedido ao site falha. A documentação do projeto diz que ele existe (RF-13).

### RNF-02 — Custo zero

O site e o deploy cabem nos planos gratuitos da plataforma e do GitHub, sem meio de pagamento cadastrado para isso.

### RNF-03 — Configuração em arquivo

Endereço, pasta servida, página de erro, cabeçalhos, deploy e conferência ficam versionados no repositório.

### RNF-04 — Testes sem rede

O `pnpm test` e o `pnpm test:navegador` não acessam a rede nem a plataforma. A conferência do endereço público roda só no deploy ou à mão.

### RNF-05 — Ferramentas com carência

As ferramentas que o deploy baixa têm versão fixa, publicada há pelo menos 7 dias quando entra, e as dependências indiretas delas respeitam o mesmo prazo, como no `pnpm-workspace.yaml`.

### RNF-06 — Igual ao desenho de referência

Trocar os endereços dos links não muda a aparência de nenhuma página (RNF-09 da spec 002).

## Perguntas em aberto

Nenhuma.

## Decisões resolvidas

1. O endereço é `cofre-de-vidro.ryanmorais.com.br`, igual ao nome do repositório, e a plataforma é o Workers Static Assets da Cloudflare: só arquivos, gratuito, com cabeçalhos e página de erro configurados em arquivo.
2. O deploy é automático depois do CI verde. O que está no ar é sempre a `main`, e a revisão do PR já é a aprovação.
3. Os endereços não têm `.html`: são mais curtos para ditar em aula e são os que a plataforma serve sem redirecionar. Isso muda a decisão 3 da spec 002 num ponto: quem servir `public/` por conta própria precisa de um servidor que aceite o endereço sem `.html`, como o do repositório.
4. Os buscadores podem indexar o site desde o primeiro deploy, porque as páginas estão completas.
5. O Lighthouse reprova só pela acessibilidade abaixo de 100 e pelo peso. O limite de 150 kB parte da medida local de 2026-12-19: a página mais pesada, a do nível 4, abre com cerca de 99 kB (texto comprimido em brotli de nível 4), e a inicial, com 73 kB. As outras notas variam de uma medição para outra e ficam só registradas.
6. O Lighthouse mede a página inicial, que é a porta de entrada, e a do nível 4, a mais pesada.
7. O `Strict-Transport-Security` não leva `includeSubDomains` nem `preload`: os dois alcançariam outros endereços, e o `preload` é difícil de desfazer.
8. O relatório de erro de rede da plataforma (NEL) fica ligado, porque ajuda a perceber que quem visita não está conseguindo chegar ao site (DNS, conexão ou certificado). Ele não leva nada do que a pessoa faz nos níveis.
9. O site não manda `Cross-Origin-Opener-Policy`. Com ela, o WebKit às vezes não abre a página e deixa a tela em branco ([bug 325840](https://bugs.webkit.org/show_bug.cgi?id=325840)). Ela separa a página da janela que a abriu, e o site não tem login nem dado que essa separação proteja.

## Testes

- Um teste confere a configuração da hospedagem: só `public/`, um endereço, a página de erro e os endereços alternativos desligados (RF-01, RF-03).
- Um teste compara a CSP do cabeçalho com a `<meta>` de cada página e confere que só o arquivo do Worker recebe `'wasm-unsafe-eval'` (RF-04, RF-05).
- Os testes no navegador rodam com os cabeçalhos da hospedagem aplicados pelo servidor local. O ataque do nível 4 é visto falhando sem a permissão do RF-05.
- Um teste confere que nenhum link interno termina em `.html` e que todos respondem 200 sem redirecionamento (RF-02).
- Um teste compara os endereços absolutos de `public/` com o da configuração, e o `sitemap.xml` com os `canonical` (RF-12).
- Um teste lê o workflow de deploy: as condições de disparo, o ambiente, o passo que recebe o segredo, as versões fixas e a carência (RF-07, RF-08, RNF-05).
- A conferência do endereço público é testada sem rede, contra respostas montadas: passa com a resposta certa e falha com cada defeito que promete acusar (RF-10).
- Cada teste é visto falhando uma vez antes de entrar.
