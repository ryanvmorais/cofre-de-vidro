# <img align="absmiddle" alt="Logotipo do Cofre de Vidro: um cofre de vidro com uma folha de papel à vista" src="docs/images/cofre-de-vidro-seguranca-de-senhas-logo.svg" width="30"> Cofre de Vidro

**Português (Brasil)** · [English](README.en.md)

![JavaScript](https://img.shields.io/badge/JavaScript-ES2024-F7DF1E?logo=javascript&logoColor=black)
[![CI](https://img.shields.io/github/actions/workflow/status/ryanvmorais/cofre-de-vidro/ci.yml?label=CI&logo=githubactions&logoColor=white)](https://github.com/ryanvmorais/cofre-de-vidro/actions/workflows/ci.yml)
![license](https://img.shields.io/badge/license-Apache%202.0-blue?logo=apache&logoColor=white)

**O Cofre de Vidro é um site para aprender segurança de senhas no papel de quem ataca: você abre cofres de senhas fictícios, do texto puro ao Argon2id, e vê no navegador o que protege uma senha guardada e o que não protege.**

**Use agora:** [cofre-de-vidro.ryanmorais.com.br](https://cofre-de-vidro.ryanmorais.com.br). Não precisa instalar nada nem criar conta.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/cofre-de-vidro-ataque-de-dicionario-parada.png">
  <img alt="Cinco passos do nível 3 do Cofre de Vidro: o cofre de vidro trancado com as contas embaralhadas, a lista de 100 palavras que não abre, a escolha de juntar 1, 12, 123 e 1234 a cada palavra, os palpites passando no visor enquanto o disco gira e a porta aberta no palpite 237, com a senha girassol123 e as quatro contas fictícias à vista" src="docs/images/cofre-de-vidro-ataque-de-dicionario-demo.gif">
</picture>

_Prints reais do nível 3 no site no ar. O ataque roda de verdade e depois se repete em câmera lenta._

Quem estuda como guardar senhas lê que codificar não é criptografar e que uma senha mestra fraca derruba uma criptografia boa, mas raramente vê isso acontecer. Aqui cada cofre guarda as senhas de um jeito, e o ataque roda na sua frente: o arquivo em texto puro se lê, o Base64 se desfaz com um clique e a senha mestra fraca cai num ataque de dicionário.

Ele é feito para quem estuda programação e segurança, e para quem ensina e quer mostrar o ataque ao vivo numa aula. É um site estático em JavaScript puro, sem build e sem código de servidor: os cofres, o ataque e a criptografia rodam no navegador de quem visita.

> **Status:** o site está completo e no ar. O que cada parte cobre está no [roadmap das specs](specs/README.md#roadmap).

## As páginas

| Página                                 | O que você faz nela                                                                                                                                  |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Início                                 | Escolhe por onde começar entre os cinco níveis.                                                                                                      |
| Nível 1: texto puro                    | Lê as senhas de um cofre sem tranca, tenta esconder o arquivo e vê uma busca achá-lo.                                                                |
| Nível 2: Base64                        | Desfaz o Base64 sem senha nenhuma, testa outros disfarces e vê três letras virarem quatro, bit a bit.                                                |
| Nível 3: senha mestra fraca            | Ataca um cofre cuja senha mestra é uma palavra comum e descobre, pela conta dos palpites, o que segura o ataque: a senha ou o custo de cada palpite. |
| Nível 4: Argon2id                      | Ataca, em velocidade real, dois cofres em Argon2id e troca bytes de um arquivo cifrado para ver qual cifra percebe a adulteração.                    |
| Nível 5: computador infectado          | Vê as senhas de um cofre intacto vazarem por um vírus, por uma página falsa e pela senha mestra esquecida, e escolhe a proteção de cada caso.        |
| Como escolher um gerenciador de senhas | Responde seis perguntas, descobre onde achar cada resposta no site do gerenciador e segue os passos para mudar sem perder nada.                      |
| Licenças                               | Lê a licença do projeto e as de terceiros: a biblioteca do Argon2id e as duas fontes, com origem e versão.                                           |

Cada nível mostra também o código Python que guarda as senhas daquele jeito e o que o corrige. Os níveis 3 e 4 rodam o ataque de verdade, com a conta do tempo à vista; sem JavaScript, o texto e o código aparecem e o ataque fica desligado.

## Rodar localmente

O site é estático e só pede o Node 26 ou mais novo para ser servido; nenhuma dependência precisa ser instalada:

```bash
git clone https://github.com/ryanvmorais/cofre-de-vidro.git
cd cofre-de-vidro
node e2e/servidor.mjs
```

Depois, abra [http://127.0.0.1:4173/](http://127.0.0.1:4173/) no navegador. O servidor só escuta no próprio computador e devolve a página de erro a um endereço que não leva a nenhuma página.

O endereço de cada página não tem `.html` (`/nivel-1`), e o endereço com `.html` redireciona para ele. Para ver o site, use o servidor do repositório: um servidor estático que só entrega o arquivo com o nome exato não segue os links entre as páginas.

## O que ele garante

Cada garantia abaixo tem teste: as regras de lint valem para o código do site, em `public/`, e os testes no navegador conferem cada página.

- **Nada sai do navegador.** O código do site não abre conexão de rede: o lint recusa `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `WebTransport`, `RTCPeerConnection`, `navigator.sendBeacon` e o `import` de um endereço externo. Cada página declara uma política de segurança de conteúdo (CSP) que só aceita a própria origem, e o teste no navegador reprova qualquer pedido para fora. A hospedagem acrescenta uma exceção, descrita abaixo.
- **Nada fica guardado.** O lint recusa `localStorage`, `sessionStorage`, IndexedDB e `document.cookie`: o que a página mostra some ao fechá-la.
- **Texto vira texto, não marcação.** O lint recusa montar HTML a partir de texto (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`) e executar código montado de texto (`eval`, `new Function`).

O site no ar é servido pela Cloudflare, que recebe o pedido de cada arquivo, como qualquer hospedagem. Quando um pedido ao site falha na rede (DNS, conexão ou certificado), o navegador pode avisar a Cloudflare por conta própria, pelo [Network Error Logging](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Network_Error_Logging) (em inglês). O aviso fala do pedido que falhou, com o endereço dele, e não leva nada do que você faz nos níveis.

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
# Corrige a formatação
pnpm format

# Testes com cobertura
pnpm test:coverage

# Testes no navegador (Chromium; com NAVEGADORES=todos, também Firefox e WebKit)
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
