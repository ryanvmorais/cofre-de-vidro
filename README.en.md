# <img align="absmiddle" alt="Cofre de Vidro logo: a glass safe with a sheet of paper in view" src="docs/images/cofre-de-vidro-seguranca-de-senhas-logo.svg" width="30"> Cofre de Vidro

**English** · [Português (Brasil)](README.md)

![JavaScript](https://img.shields.io/badge/JavaScript-ES2024-F7DF1E?logo=javascript&logoColor=black)
[![CI](https://img.shields.io/github/actions/workflow/status/ryanvmorais/cofre-de-vidro/ci.yml?label=CI&logo=githubactions&logoColor=white)](https://github.com/ryanvmorais/cofre-de-vidro/actions/workflows/ci.yml)
![license](https://img.shields.io/badge/license-Apache%202.0-blue?logo=apache&logoColor=white)

**Cofre de Vidro ("glass safe") is a site for learning password security from the attacker's side: you break open fictional password vaults, from plain text to Argon2id, and see in your browser what protects a stored password and what does not.**

**Use it now:** [cofre-de-vidro.ryanmorais.com.br](https://cofre-de-vidro.ryanmorais.com.br) (in Brazilian Portuguese). Nothing to install and no account to create.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/cofre-de-vidro-ataque-de-dicionario-parada.png">
  <img alt="Five steps of level 3 of Cofre de Vidro: the locked glass safe with its accounts scrambled, the list of 100 words that fails to open it, the choice to add 1, 12, 123 and 1234 to each word, the guesses running through the display while the dial turns, and the door open at guess 237, with the password girassol123 (sunflower123) and the four fictional accounts in view" src="docs/images/cofre-de-vidro-ataque-de-dicionario-demo.gif">
</picture>

_Real screenshots of level 3 on the live site, in Portuguese. The attack runs for real, then replays in slow motion._

People learning how to store passwords read that encoding is not encryption and that a weak master password brings down strong encryption, but they rarely see it happen. Here each vault stores its passwords a different way, and the attack runs in front of you: the plain-text file can simply be read, the Base64 comes undone in one click and the weak master password falls to a dictionary attack.

It is built for people studying programming and security, and for teachers who want to run the attack live in class. It is a static site in plain JavaScript, with no build step and no server code: the vaults, the attack and the cryptography run in the visitor's browser. The site is in Brazilian Portuguese.

> **Status:** the site is complete and live. What each part covers is in the [specs roadmap](specs/README.md#roadmap).

## The pages

The site is in Portuguese (Brazil); the page names below are translated.

| Page                             | What you do there                                                                                                                                         |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home                             | Pick where to start among the five levels.                                                                                                                |
| Level 1: plain text              | Read the passwords in a safe with no lock, try to hide the file and watch a search find it.                                                               |
| Level 2: Base64                  | Undo the Base64 with no password at all, try other disguises and watch three letters turn into four, bit by bit.                                          |
| Level 3: weak master password    | Attack a safe whose master password is a common word and learn, from the guess count, what holds the attack back: the password or the cost of each guess. |
| Level 4: Argon2id                | Attack two Argon2id safes at real speed and swap bytes in an encrypted file to see which cipher notices the tampering.                                    |
| Level 5: infected computer       | Watch the passwords of an intact safe leak through a virus, a fake page and a forgotten master password, and pick the fix for each case.                  |
| How to choose a password manager | Answer six questions, learn where to find each answer on the manager's site and follow the steps to switch without losing anything.                       |
| Licenses                         | Read the project's license and the third-party ones: the Argon2id library and the two fonts, with origin and version.                                     |

Each level also shows the Python code that stores the passwords that way and the code that fixes it. Levels 3 and 4 run the attack for real, with the time math in plain view; without JavaScript, the text and the code show up and the attack is turned off.

## Running locally

The site is static and only needs Node 26 or newer to be served; no dependency has to be installed:

```bash
git clone https://github.com/ryanvmorais/cofre-de-vidro.git
cd cofre-de-vidro
node e2e/servidor.mjs
```

Then open [http://127.0.0.1:4173/](http://127.0.0.1:4173/) in the browser. The server only listens on your own computer and returns the error page for an address that leads to no page.

Page addresses have no `.html` (`/nivel-1`), and the address with `.html` redirects to the one without it. To view the site, use the repository's server: a static server that only delivers the file with the exact name does not follow the links between pages.

## What it guarantees

Each guarantee below has a test: the lint rules apply to the site code, in `public/`, and the browser tests check every page.

- **Nothing leaves the browser.** The site code opens no network connection: the linter rejects `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `WebTransport`, `RTCPeerConnection`, `navigator.sendBeacon` and `import` from an external address. Every page declares a Content Security Policy (CSP) that only allows its own origin, and the browser test fails on any request to another origin. Hosting adds one exception, described below.
- **Nothing is stored.** The linter rejects `localStorage`, `sessionStorage`, IndexedDB and `document.cookie`: what the page shows is gone when it closes.
- **Text stays text, not markup.** The linter rejects building HTML from text (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`) and running code built from text (`eval`, `new Function`).

The live site is served by Cloudflare, which receives the request for each file, like any host. When a request to the site fails on the network (DNS, connection or certificate), the browser may report it to Cloudflare on its own, through [Network Error Logging](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Network_Error_Logging). The report is about the failed request, including its address, and carries nothing of what you do in the levels.

## Development

Requirements: Node 26 or newer and pnpm 12.

```bash
# Clone the repository
git clone https://github.com/ryanvmorais/cofre-de-vidro.git
cd cofre-de-vidro

# Install the development tools
pnpm install

# Enable the pre-commit hook (once per clone)
git config core.hooksPath .githooks

# Install Chromium for the browser tests
pnpm exec playwright install chromium

# Run the tests
pnpm test
```

The quality gate is the same in the hook and in CI:

```bash
# Check formatting
pnpm format:check

# Lint
pnpm lint

# Type-check the JSDoc
pnpm typecheck

# Tests
pnpm test
```

Other commands:

```bash
# Fix formatting
pnpm format

# Tests with coverage
pnpm test:coverage

# Browser tests (Chromium; with NAVEGADORES=todos, Firefox and WebKit too)
pnpm test:navegador

# Serve public/ at http://127.0.0.1:4173/
node e2e/servidor.mjs

# Compare the live site with the public/ folder (uses the network)
pnpm hospedagem:conferir
```

The browser tests are not in the pre-commit hook, which they would make slow; in CI they run in their own job, in all three browsers. Once CI is green on `main`, the deploy publishes `public/` to Cloudflare, compares the live site with the repository and measures it with Lighthouse.

The Python code that each level shows lives in `python/`, with the test that runs it and the one that checks the site's fonts. It needs [uv](https://docs.astral.sh/uv/), which installs the Python version in `python/.python-version`, and it runs in its own CI job, outside the pre-commit hook:

```bash
cd python
uv sync --locked
uv run ruff check
uv run ruff format --check
uv run pytest
```

The code, the commits and the technical documentation in the repository are in Portuguese; this README is the English version of [README.md](README.md). Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) (in Portuguese). The stack is described in [docs/stack.md](docs/stack.md), the specs in [specs/](specs/) and the guide for Claude Code users in [CLAUDE.md](CLAUDE.md). To report a vulnerability, see [SECURITY.md](SECURITY.md), never a public issue.

## License

[Apache-2.0](LICENSE).
