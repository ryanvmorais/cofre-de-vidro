# <img align="absmiddle" alt="Cofre de Vidro logo: a glass safe with a sheet of paper in view" src="docs/images/cofre-de-vidro-seguranca-de-senhas-logo.svg" width="30"> Cofre de Vidro

**English** · [Português (Brasil)](README.md)

![JavaScript](https://img.shields.io/badge/JavaScript-ES2024-F7DF1E?logo=javascript&logoColor=black)
[![CI](https://img.shields.io/github/actions/workflow/status/ryanvmorais/cofre-de-vidro/ci.yml?label=CI&logo=githubactions&logoColor=white)](https://github.com/ryanvmorais/cofre-de-vidro/actions/workflows/ci.yml)
![license](https://img.shields.io/badge/license-Apache%202.0-blue?logo=apache&logoColor=white)

**Cofre de Vidro ("glass safe") is a site for learning password security from the attacker's side: you break open fictional password vaults, from plain text to Argon2id, and see in your browser what protects a stored password and what does not.**

**Use it now:** [cofre-de-vidro.ryanmorais.com.br](https://cofre-de-vidro.ryanmorais.com.br) (in Brazilian Portuguese). Nothing to install and no account to create.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/cofre-de-vidro-ataque-de-dicionario-senha-mestra-parada.png">
  <img alt="Five steps of level 3 of Cofre de Vidro: the locked glass safe with its accounts scrambled, the list of 100 words that fails to open it, the choice to add 1, 12, 123 and 1234 to each word, the guesses running through the display while the dial turns, and the door open at guess 237, with the password girassol123 (sunflower123) and the four fictional accounts in view" src="docs/images/cofre-de-vidro-ataque-de-dicionario-senha-mestra-demo.gif">
</picture>

_Real screenshots of level 3 on the live site, in Portuguese. The attack runs for real, then replays in slow motion._

People learning how to store passwords read that encoding is not encryption and that a weak master password brings down strong encryption, but they rarely see it happen. Here each vault stores its passwords a different way, and the attack runs in front of you: the plain-text file can be read as it is, the Base64 comes undone in one click and the weak master password falls to a dictionary attack.

It is built for people studying programming and security and for people who store passwords in a system and want to know what the algorithm they chose holds back. It also serves people who use a password manager and want to understand what it protects and what it does not. It is a static site in plain JavaScript, with no build step and no server code: the vaults, the attack and the cryptography run in your browser. The site is in Brazilian Portuguese.

> **Status:** live, with the five levels and the password manager guide. Every merge to `main` with green CI publishes the site again.

## What it does

Is a stored password protected? It depends on how it was stored. Each level opens a safe that stores the passwords one way and answers one part of that question. The site is in Portuguese (Brazil); the page names below are translated.

| Page                             | The question                                         | What you do there                                                                                                                                         |
| -------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Level 1: plain text              | Does hiding the file protect the passwords?          | Read the passwords in a safe with no lock, try to hide the file and watch a search find it.                                                               |
| Level 2: Base64                  | Is a scrambled file locked?                          | Undo the Base64 with no password at all, try other disguises and watch three letters turn into four, bit by bit.                                          |
| Level 3: weak master password    | Does a good cipher save a weak master password?      | Attack a safe whose master password is a common word and learn, from the guess count, what holds the attack back: the password or the cost of each guess. |
| Level 4: Argon2id                | How much does a slow algorithm delay the attack?     | Attack two Argon2id safes at real speed and swap bytes in an encrypted file to see which cipher notices the tampering.                                    |
| Level 5: infected computer       | What does cryptography not solve?                    | Watch the passwords of an intact safe leak through a virus, a fake page and a forgotten master password, and pick the fix for each case.                  |
| How to choose a password manager | Which manager should you use, and how to move to it? | Answer six questions, learn where to find each answer on the manager's site and follow the steps to switch without losing anything.                       |

The home page leads to each level, and the licenses page holds the project's license and the third-party ones: the Argon2id library and the two fonts, with origin and version.

Each level also shows the Python code that stores the passwords that way and the code that fixes it. Levels 3 and 4 run the attack for real, with the time math in plain view; without JavaScript, the text and the code show up and the attack is turned off.

### What you can rely on

Each item below has a test: the lint rules apply to the site code, in `public/`, and the browser tests check every page.

- **Nothing leaves the browser.** The site code opens no network connection: the linter rejects `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `WebTransport`, `RTCPeerConnection`, `navigator.sendBeacon` and `import` from an external address. Every page declares a Content Security Policy (CSP) that only allows its own origin, and the browser test fails on any request to another origin. Hosting adds one exception, described below.
- **Nothing is stored.** The linter rejects `localStorage`, `sessionStorage`, IndexedDB and `document.cookie`: what the page shows is gone when it closes.
- **Text stays text, not markup.** The linter rejects building HTML from text (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`) and running code built from text (`eval`, `new Function`).
- **Cryptography from libraries.** AES-GCM and PBKDF2 come from the browser's Web Crypto, and Argon2id from the hash-wasm library, in a copy the test checks against the package's sha256.
- **Accessible in both themes.** The browser test runs every page through axe (WCAG 2.2 AA), in the light and the dark theme, and the deploy fails if the home page or level 4 scores below 100 for accessibility in Lighthouse.

The live site is served by Cloudflare, which receives the request for each file, like any host. When a request to the site fails on the network (DNS, connection or certificate), the browser may report it to Cloudflare on its own, through [Network Error Logging](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Network_Error_Logging). The report is about the failed request, including its address, and carries nothing of what you do in the levels.

## Running locally

The site is static and only needs Node 26 or newer to be served; no dependency has to be installed:

```bash
git clone https://github.com/ryanvmorais/cofre-de-vidro.git
cd cofre-de-vidro
node e2e/servidor.mjs
```

Then open [http://127.0.0.1:4173/](http://127.0.0.1:4173/) in the browser. The server only listens on your own computer and responds like the live site: each page without `.html` (`/nivel-1`, and the address with `.html` redirects to it), the error page for an unknown address and the security headers from `public/_headers`. Use this server rather than a generic static server: one that only delivers the file with the exact name does not follow the links between pages.

## Cofre de Vidro and Password Vault in Python

The same safes also exist as a terminal program: [Password Vault in Python](https://github.com/ryanvmorais/aprenda-com-ryan-morais/tree/main/mini_projetos/cofre_de_senhas), a study mini-project with the same Dora, the same password `girassol123` and the same guess 237.

|               | Cofre de Vidro                                                                                            | Password Vault in Python                                                                          |
| ------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Where it runs | In the browser, with nothing to install                                                                   | In the terminal, with uv and Python 3.12 or newer                                                 |
| Your role     | The attacker: open the safes and watch the attack run                                                     | The builder: read, run and change the code of each safe                                           |
| The path      | Plain text, Base64, weak master password, Argon2id and infected computer, plus the password manager guide | Plain text, Base64, AES-GCM with PBKDF2 and Argon2id, plus tampering with AES-CTR against AES-GCM |
| Practice      | Pick the disguise, the endings for the list and the fix for each case                                     | A study tip and three challenges that change the code, with the test suite                        |
| Language      | JavaScript on the site, with each level's Python code in view                                             | Python, with the `cryptography` library                                                           |
| License       | Apache-2.0                                                                                                | MIT                                                                                               |

_Comparison checked in both repositories in December 2026._

Use Cofre de Vidro to watch the attack happen, with nothing to install. Use Password Vault in Python to build each safe line by line, run the tests and solve the challenges.

## Scope and limitations

Cofre de Vidro teaches by opening sample safes, and only those. For each limit, what to use instead.

- **It is not a password manager.** The safes hold the passwords of made-up people, and nothing you do on the page is stored. _Instead:_ the guide [How to choose a password manager](https://cofre-de-vidro.ryanmorais.com.br/gerenciador) (in Portuguese) helps you pick one and switch to it without losing anything.
- **It does not attack your password or your file.** The page has no field to type a password and accepts no file: the attacks only run against the safes that come with it. _Instead:_ create your master password the way the manager guide teaches, with five randomly drawn words, like the ones in Caio's safe, which holds out in level 4.
- **The Python code is in view, but it does not run on the page.** Each level shows the snippet that stores the passwords and the one that fixes it, without running it. _Instead:_ [Password Vault in Python](#cofre-de-vidro-and-password-vault-in-python) runs the same safes in your terminal.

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

# Run the tests with coverage
pnpm test:coverage

# Run the browser tests (Chromium; with NAVEGADORES=todos, Firefox and WebKit too)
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
