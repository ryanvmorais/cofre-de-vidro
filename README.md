# <img align="absmiddle" alt="Logotipo do Cofre de Vidro: um cofre de vidro com uma folha de papel à vista" src="docs/images/cofre-de-vidro-seguranca-de-senhas-logo.svg" width="30"> Cofre de Vidro

**Português (Brasil)** · [English](README.en.md)

![JavaScript](https://img.shields.io/badge/JavaScript-ES2024-F7DF1E?logo=javascript&logoColor=black)
[![CI](https://img.shields.io/github/actions/workflow/status/ryanvmorais/cofre-de-vidro/ci.yml?label=CI&logo=githubactions&logoColor=white)](https://github.com/ryanvmorais/cofre-de-vidro/actions/workflows/ci.yml)
![license](https://img.shields.io/badge/license-Apache%202.0-blue?logo=apache&logoColor=white)

**O Cofre de Vidro é um site para aprender segurança de senhas no papel de quem ataca: você abre cofres de senhas fictícios, do texto puro ao Argon2id, e vê no navegador o que protege uma senha guardada e o que não protege.**

Quem estuda como guardar senhas lê que codificar não é criptografar e que uma senha mestra fraca derruba uma criptografia boa, mas raramente vê isso acontecer. Aqui cada cofre guarda as senhas de um jeito, e o ataque roda na sua frente: o arquivo em texto puro se lê, o Base64 se desfaz com um clique e a senha mestra fraca cai num ataque de dicionário.

Ele é feito para quem estuda programação e segurança, e para quem ensina e quer mostrar o ataque ao vivo numa aula. É um site estático em JavaScript puro, sem build e sem servidor: os cofres, o ataque e a criptografia rodam no navegador de quem visita.

> **Status:** em construção. A página ainda não está no ar: o que existe hoje é a fundação (o portão de qualidade, as guardas do navegador, o CI e a marca). O andamento de cada parte está no [roadmap das specs](specs/README.md#roadmap).

## O que ele garante

Cada garantia abaixo é uma regra de lint sobre o código do site, em `public/`, e cada regra tem teste.

- **Nada sai do navegador.** O código do site não abre conexão de rede: o lint recusa `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `WebTransport`, `RTCPeerConnection`, `navigator.sendBeacon` e o `import` de um endereço externo.
- **Texto vira texto, não marcação.** O lint recusa montar HTML a partir de texto (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`) e executar código montado de texto (`eval`, `new Function`).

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
```

O código, os commits e a documentação técnica do repositório são em português; este README tem uma versão em inglês, o [README.en.md](README.en.md). Contribuições são bem-vindas: veja o [CONTRIBUTING.md](CONTRIBUTING.md). A stack está em [docs/stack.md](docs/stack.md), as specs em [specs/](specs/) e o guia para quem usa o Claude Code em [CLAUDE.md](CLAUDE.md). Para relatar uma vulnerabilidade, veja o [SECURITY.md](SECURITY.md), nunca uma issue pública.

## Licença

[Apache-2.0](LICENSE).
