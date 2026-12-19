/**
 * @file Configuração flat do ESLint.
 *
 * O código do navegador (`public/`) e o dos testes, hooks e configurações (Node) rodam em
 * ambientes diferentes, e cada um recebe os seus globais: sem isso o `no-undef` acusaria
 * `document` no Node e `process` no navegador. O Prettier cuida do estilo; o preset recomendado
 * do ESLint 10 não traz regra de formatação, e não há o que desligar. Os `ignores` seguem o
 * `.prettierignore`.
 *
 * O código do navegador ainda leva as guardas do site: nada de HTML montado de texto, de conexão
 * de rede, de código montado de texto nem de dado guardado no navegador. Todas são regras do
 * núcleo do ESLint e pegam o uso direto, não o disfarçado; a barreira que vale no navegador é a
 * política de segurança de conteúdo. `Worker`, links de navegação e `import` relativo continuam
 * permitidos.
 */

// @ts-check

import js from "@eslint/js";
import globals from "globals";

// ---------------------------------------------------------------------------
// GUARDAS DO NAVEGADOR
// O site roda inteiro no navegador e não manda nada para fora; cada mensagem diz o que usar no
// lugar ou por que a coisa é recusada.
// ---------------------------------------------------------------------------

// HTML montado de texto abre a porta para injeção de script.
const MSG_HTML = "Monte a interface com createElement e textContent, nunca com HTML em texto.";

// O site não fala com servidor nenhum: o ataque e os cofres ficam no navegador do visitante.
const MSG_REDE = "O código do site não faz conexão de rede: tudo roda no navegador do visitante.";

// Origem de módulo que sai da página: esquema `http:` ou `https:` (em qualquer caixa, como o
// navegador aceita) ou URL relativa ao esquema (`//host/...`).
const URL_EXTERNA = String.raw`/^(https?:|\/\/)/i`;

// O site não guarda nada entre visitas (spec 002, RNF-01): o estado de cada página vive só na
// memória dela e some ao fechar.
const MSG_ARMAZENAMENTO =
  "O site não guarda nada no navegador: nada de localStorage, sessionStorage, IndexedDB nem cookie.";

const MSG_IMPORT_EXTERNO =
  "Importe só módulos do próprio site, por caminho relativo: código de outra origem não entra.";

// O Worker do Argon2id é um script clássico (spec 002, ADR-11): roda no escopo de um Worker, sem
// `document` nem `window`, e carrega a biblioteca com `importScripts`, não com `import`.
const TRABALHADOR = "public/js/argon2-trabalhador.js";

export default [
  {
    // O ESLint já ignora `node_modules/`; a cobertura, a saída do Playwright, as medidas do
    // Lighthouse CI e o estado local do `wrangler dev` são gerados, e `public/vendor/` é cópia de
    // biblioteca (`pnpm vendor`), conferida byte a byte com o pacote.
    ignores: [
      "coverage/",
      "test-results/",
      "playwright-report/",
      ".lighthouseci/",
      ".wrangler/",
      "public/vendor/",
    ],
  },
  js.configs.recommended,
  {
    // Tudo o que roda no Node: testes, hooks do assistente e as próprias configurações.
    files: ["**/*.js", "**/*.mjs"],
    ignores: ["public/**"],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    // Os testes no navegador rodam no Node, mas o que vai dentro de `page.evaluate` roda na
    // página: os dois conjuntos de globais valem.
    files: ["e2e/**/*.js", "e2e/**/*.mjs"],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
    },
  },
  {
    // O código do site que roda na página.
    files: ["public/**/*.js"],
    ignores: [TRABALHADOR],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // O que roda no Worker: os globais do escopo dele, sem os da página.
    files: [TRABALHADOR],
    languageOptions: {
      sourceType: "script",
      globals: globals.worker,
    },
  },
  {
    // As guardas valem para todo o código do site, na página e no Worker.
    files: ["public/**/*.js"],
    rules: {
      "no-restricted-properties": [
        "error",
        // HTML a partir de texto.
        { property: "innerHTML", message: MSG_HTML },
        { property: "outerHTML", message: MSG_HTML },
        { property: "insertAdjacentHTML", message: MSG_HTML },
        { object: "document", property: "write", message: MSG_HTML },
        { object: "document", property: "writeln", message: MSG_HTML },
        // Rede por propriedade: o envio em segundo plano não tem global próprio.
        { object: "navigator", property: "sendBeacon", message: MSG_REDE },
        // Cookie é propriedade do document, sem global próprio.
        { object: "document", property: "cookie", message: MSG_ARMAZENAMENTO },
      ],
      "no-restricted-globals": [
        "error",
        {
          // `checkGlobalObject` pega também `window.fetch`, `self.fetch` e `globalThis.fetch`
          // (e o mesmo para cada global da lista).
          checkGlobalObject: true,
          globals: [
            "fetch",
            "XMLHttpRequest",
            "WebSocket",
            "EventSource",
            "WebTransport",
            "RTCPeerConnection",
          ]
            .map((nome) => ({ name: nome, message: MSG_REDE }))
            .concat(
              ["localStorage", "sessionStorage", "indexedDB"].map((nome) => ({
                name: nome,
                message: MSG_ARMAZENAMENTO,
              })),
            ),
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: `ImportDeclaration[source.value=${URL_EXTERNA}]`,
          message: MSG_IMPORT_EXTERNO,
        },
        {
          selector: `ImportExpression[source.value=${URL_EXTERNA}]`,
          message: MSG_IMPORT_EXTERNO,
        },
        // Reexportar de outra origem também baixa o módulo de lá.
        {
          selector: `:matches(ExportAllDeclaration, ExportNamedDeclaration)[source.value=${URL_EXTERNA}]`,
          message: MSG_IMPORT_EXTERNO,
        },
        {
          selector: `CallExpression[callee.name="importScripts"] > Literal[value=${URL_EXTERNA}]`,
          message: MSG_IMPORT_EXTERNO,
        },
      ],
      // Código montado de texto: o mesmo risco do HTML montado de texto, no motor de JavaScript.
      "no-eval": "error",
      "no-new-func": "error",
      "no-implied-eval": "error",
    },
  },
];
