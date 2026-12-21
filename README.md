# <img align="absmiddle" alt="Logotipo do Cofre de Vidro: um cofre de vidro com uma folha de papel à vista" src="docs/images/cofre-de-vidro-seguranca-de-senhas-logo.svg" width="30"> Cofre de Vidro

**Português (Brasil)** · [English](README.en.md)

![JavaScript](https://img.shields.io/badge/JavaScript-ES2024-F7DF1E?logo=javascript&logoColor=black)
[![CI](https://img.shields.io/github/actions/workflow/status/ryanvmorais/cofre-de-vidro/ci.yml?label=CI&logo=githubactions&logoColor=white)](https://github.com/ryanvmorais/cofre-de-vidro/actions/workflows/ci.yml)
![license](https://img.shields.io/badge/license-Apache%202.0-blue?logo=apache&logoColor=white)

**O Cofre de Vidro é um site para aprender segurança de senhas no papel de quem ataca: você abre cofres de senhas fictícios, do texto puro ao Argon2id, e vê no navegador o que protege uma senha guardada e o que não protege.**

**Use agora:** [cofre-de-vidro.ryanmorais.com.br](https://cofre-de-vidro.ryanmorais.com.br). Não precisa instalar nada nem criar conta.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/cofre-de-vidro-ataque-de-dicionario-senha-mestra-parada.png">
  <img alt="Cinco passos do nível 3 do Cofre de Vidro: o cofre de vidro trancado com as contas embaralhadas, a lista de 100 palavras que não abre, a escolha de juntar 1, 12, 123 e 1234 a cada palavra, os palpites passando no visor enquanto o disco gira e a porta aberta no palpite 237, com a senha girassol123 e as quatro contas fictícias à vista" src="docs/images/cofre-de-vidro-ataque-de-dicionario-senha-mestra-demo.gif">
</picture>

_Prints reais do nível 3 no site no ar. O ataque roda de verdade e depois se repete em câmera lenta._

Quem estuda como guardar senhas lê que codificar não é criptografar e que uma senha mestra fraca derruba uma criptografia boa, mas raramente vê isso acontecer. Aqui cada cofre guarda as senhas de um jeito, e o ataque roda na sua frente: o arquivo em texto puro se lê, o Base64 se desfaz com um clique e a senha mestra fraca cai num ataque de dicionário.

Ele é feito para quem estuda programação e segurança e para quem guarda senhas num sistema e quer saber o que o algoritmo escolhido segura. Também serve a quem usa um gerenciador de senhas e quer entender o que ele protege e o que não protege. É um site estático em JavaScript puro, sem build e sem código de servidor: os cofres, o ataque e a criptografia rodam no seu navegador.

> **Status:** no ar, com os cinco níveis e o guia do gerenciador. Cada merge na `main` com o CI verde publica o site de novo.

## O que ele faz

Uma senha guardada está protegida? Depende de como ela foi guardada. Cada nível abre um cofre que guarda as senhas de um jeito e responde a uma parte dessa pergunta:

| Página                                 | A pergunta                                    | O que você faz nela                                                                                                                                  |
| -------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nível 1: texto puro                    | Esconder o arquivo protege as senhas?         | Lê as senhas de um cofre sem tranca, tenta esconder o arquivo e vê uma busca achá-lo.                                                                |
| Nível 2: Base64                        | Um arquivo embaralhado está trancado?         | Desfaz o Base64 sem senha nenhuma, testa outros disfarces e vê três letras virarem quatro, bit a bit.                                                |
| Nível 3: senha mestra fraca            | Uma cifra boa salva uma senha mestra fraca?   | Ataca um cofre cuja senha mestra é uma palavra comum e descobre, pela conta dos palpites, o que segura o ataque: a senha ou o custo de cada palpite. |
| Nível 4: Argon2id                      | Quanto um algoritmo lento atrasa o ataque?    | Ataca, em velocidade real, dois cofres em Argon2id e troca bytes de um arquivo cifrado para ver qual cifra percebe a adulteração.                    |
| Nível 5: computador infectado          | O que a criptografia não resolve?             | Vê as senhas de um cofre intacto vazarem por um vírus, por uma página falsa e pela senha mestra esquecida, e escolhe a proteção de cada caso.        |
| Como escolher um gerenciador de senhas | Qual gerenciador usar, e como mudar para ele? | Responde seis perguntas, descobre onde achar cada resposta no site do gerenciador e segue os passos para mudar sem perder nada.                      |

A página inicial leva a cada nível, e a de licenças traz a licença do projeto e as de terceiros: a biblioteca do Argon2id e as duas fontes, com origem e versão.

Cada nível mostra também o código Python que guarda as senhas daquele jeito e o que o corrige. Os níveis 3 e 4 rodam o ataque de verdade, com a conta do tempo à vista; sem JavaScript, o texto e o código aparecem e o ataque fica desligado.

### O que ele garante

Cada garantia abaixo tem teste: as regras de lint valem para o código do site, em `public/`, e os testes no navegador conferem cada página.

- **Nada sai do navegador.** O código do site não abre conexão de rede: o lint recusa `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `WebTransport`, `RTCPeerConnection`, `navigator.sendBeacon` e o `import` de um endereço externo. Cada página declara uma política de segurança de conteúdo (CSP) que só aceita a própria origem, e o teste no navegador reprova qualquer pedido para fora. A hospedagem acrescenta uma exceção, descrita abaixo.
- **Nada fica guardado.** O lint recusa `localStorage`, `sessionStorage`, IndexedDB e `document.cookie`: o que a página mostra some ao fechá-la.
- **Texto vira texto, não marcação.** O lint recusa montar HTML a partir de texto (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`) e executar código montado de texto (`eval`, `new Function`).
- **Criptografia de biblioteca.** O AES-GCM e o PBKDF2 vêm da Web Crypto do navegador, e o Argon2id, da biblioteca hash-wasm, numa cópia que o teste confere pelo sha256 do pacote.
- **Acessível nos dois temas.** O teste no navegador passa cada página pelo axe (WCAG 2.2 AA), no tema claro e no escuro, e o deploy reprova o site se a página inicial ou o nível 4 tiverem menos de 100 de acessibilidade no Lighthouse.

O site no ar é servido pela Cloudflare, que recebe o pedido de cada arquivo, como qualquer hospedagem. Quando um pedido ao site falha na rede (DNS, conexão ou certificado), o navegador pode avisar a Cloudflare por conta própria, pelo [Network Error Logging](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Network_Error_Logging) (em inglês). O aviso fala do pedido que falhou, com o endereço dele, e não leva nada do que você faz nos níveis.

## Rodar localmente

O site é estático e só pede o Node 26 ou mais novo para ser servido; nenhuma dependência precisa ser instalada:

```bash
git clone https://github.com/ryanvmorais/cofre-de-vidro.git
cd cofre-de-vidro
node e2e/servidor.mjs
```

Depois, abra [http://127.0.0.1:4173/](http://127.0.0.1:4173/) no navegador. O servidor só escuta no próprio computador e atende como o site no ar: cada página sem `.html` (`/nivel-1`, e o endereço com `.html` redireciona para ele), a página de erro a um endereço desconhecido e os cabeçalhos de segurança do `public/_headers`. Use este servidor, e não um servidor estático qualquer: o que só entrega o arquivo com o nome exato não segue os links entre as páginas.

## Cofre de Vidro e o Cofre de Senhas em Python

Os mesmos cofres existem também como programa de terminal: o [Cofre de Senhas em Python](https://github.com/ryanvmorais/aprenda-com-ryan-morais/tree/main/mini_projetos/cofre_de_senhas), um miniprojeto de estudo com a mesma Dora, a mesma senha `girassol123` e o mesmo palpite 237.

|               | Cofre de Vidro                                                                                      | Cofre de Senhas em Python                                                                         |
| ------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Onde roda     | No navegador, sem instalar nada                                                                     | No terminal, com o uv e o Python 3.12 ou mais novo                                                |
| Seu papel     | Quem ataca: abre os cofres e vê o ataque rodar                                                      | Quem constrói: lê, roda e muda o código de cada cofre                                             |
| O percurso    | Texto puro, Base64, senha mestra fraca, Argon2id e computador infectado, mais o guia do gerenciador | Texto puro, Base64, AES-GCM com PBKDF2 e Argon2id, mais a adulteração do AES-CTR contra o AES-GCM |
| Para praticar | Escolhe o disfarce, os finais da lista e a proteção de cada caso                                    | Uma dica de estudo e três desafios que mudam o código, com a suíte de testes                      |
| Linguagem     | JavaScript no site, com o código Python de cada nível à vista                                       | Python, com a biblioteca `cryptography`                                                           |
| Licença       | Apache-2.0                                                                                          | MIT                                                                                               |

_Comparação conferida nos dois repositórios em dezembro de 2026._

Use o Cofre de Vidro para ver o ataque acontecer, sem instalar nada. Use o Cofre de Senhas em Python para montar cada cofre linha a linha, rodar os testes e resolver os desafios.

## Escopo e limitações

O Cofre de Vidro ensina abrindo cofres de exemplo, e só eles. Para cada limite, o que usar no lugar.

- **Ele não é um gerenciador de senhas.** Os cofres guardam as senhas de pessoas inventadas, e nada do que você faz na página fica guardado. _Em vez disso:_ o guia [Como escolher um gerenciador de senhas](https://cofre-de-vidro.ryanmorais.com.br/gerenciador) ajuda a escolher um e a mudar para ele sem perder nada.
- **Ele não ataca a sua senha nem o seu arquivo.** A página não tem campo para digitar senha e não recebe arquivo: os ataques rodam só contra os cofres que vêm com ela. _Em vez disso:_ crie a senha mestra como o guia do gerenciador ensina, com cinco palavras sorteadas, como as do cofre do Caio, que resiste no nível 4.
- **O código Python fica à vista, mas não roda na página.** Cada nível mostra o trecho que guarda as senhas e o que o corrige, sem executá-lo. _Em vez disso:_ o [Cofre de Senhas em Python](#cofre-de-vidro-e-o-cofre-de-senhas-em-python) roda os mesmos cofres no seu terminal.

## Desenvolvimento

Pré-requisitos: Node 26 ou mais novo e pnpm 12.

```bash
# Clone o repositório
git clone https://github.com/ryanvmorais/cofre-de-vidro.git
cd cofre-de-vidro

# Instale as ferramentas de desenvolvimento
pnpm install

# Ative o hook de pre-commit (uma vez por clone)
git config core.hooksPath .githooks

# Instale o Chromium dos testes no navegador
pnpm exec playwright install chromium

# Rode os testes
pnpm test
```

O portão de qualidade é o mesmo no hook e no CI:

```bash
# Confira a formatação
pnpm format:check

# Lint
pnpm lint

# Checagem de tipos do JSDoc
pnpm typecheck

# Testes
pnpm test
```

Outros comandos:

```bash
# Corrija a formatação
pnpm format

# Rode os testes com cobertura
pnpm test:coverage

# Rode os testes no navegador (Chromium; com NAVEGADORES=todos, também Firefox e WebKit)
pnpm test:navegador

# Sirva public/ em http://127.0.0.1:4173/
node e2e/servidor.mjs

# Compare o site no ar com a pasta public/ (usa a rede)
pnpm hospedagem:conferir
```

Os testes no navegador ficam fora do hook de pre-commit, que seria lento com eles; no CI, rodam num job próprio, nos três navegadores. Depois do CI verde na `main`, o deploy publica `public/` na Cloudflare, compara o que está no ar com o repositório e mede o site com o Lighthouse.

O código Python que cada nível mostra fica em `python/`, com o teste que o executa e o que confere as fontes do site. Ele pede o [uv](https://docs.astral.sh/uv/), que instala o Python da versão de `python/.python-version`, e roda num job próprio do CI, fora do hook de pre-commit:

```bash
cd python
uv sync --locked
uv run ruff check
uv run ruff format --check
uv run pytest
```

O código, os commits e a documentação técnica do repositório são em português; este README tem uma versão em inglês, o [README.en.md](README.en.md). Contribuições são bem-vindas: veja o [CONTRIBUTING.md](CONTRIBUTING.md). A stack está em [docs/stack.md](docs/stack.md), as specs em [specs/](specs/) e o guia para quem usa o Claude Code em [CLAUDE.md](CLAUDE.md). Para relatar uma vulnerabilidade, veja o [SECURITY.md](SECURITY.md), nunca uma issue pública.

## Licença

[Apache-2.0](LICENSE).
