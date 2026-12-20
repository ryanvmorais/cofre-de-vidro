/**
 * @file Testes das guardas do navegador no `eslint.config.mjs`.
 *
 * O código de `public/` não monta HTML de texto, não abre conexão de rede, não monta código de
 * texto e não guarda nada no navegador. Cada regra tem um trecho que deve falhar, conferido pelo
 * nome da regra que disparou (e não só por "deu erro"), e o código permitido tem trechos que devem
 * passar sem mensagem nenhuma.
 *
 * Os trechos passam pela API do ESLint com a configuração real do repositório, como se fossem
 * arquivos de `public/js/`; nada é gravado em disco.
 */

// @ts-check

import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

import { ESLint } from "eslint";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

// Relativo a este arquivo (e não ao diretório atual), para o teste rodar de qualquer pasta.
const RAIZ = fileURLToPath(new URL("../", import.meta.url));

// Arquivos que não existem: o ESLint só usa o caminho para escolher a configuração. O do site
// fica numa subpasta, como quase todo o código de `public/js/`.
const ARQUIVO_SITE = "public/js/paginas/exemplo.js";
const ARQUIVO_TESTE = "test/exemplo.test.js";

// A severidade que faz o `pnpm lint` falhar. Com 1 (aviso), a mensagem sai, e o lint passa.
const ERRO = 2;

// Todo o código do site, menos a cópia da biblioteca.
const CODIGO_DO_SITE = readdirSync(join(RAIZ, "public"), { recursive: true, withFileTypes: true })
  .filter((item) => item.isFile() && /\.m?js$/.test(item.name))
  .map((item) => relative(RAIZ, join(item.parentPath, item.name)).replaceAll(sep, "/"))
  .filter((nome) => !nome.startsWith("public/vendor/"));

const eslint = new ESLint({ cwd: RAIZ });

/**
 * Passa um trecho pelo ESLint como se fosse o arquivo dado.
 *
 * @param {string} trecho O código a conferir.
 * @param {string} [arquivo=ARQUIVO_SITE] O caminho, relativo à raiz, que decide a configuração.
 * @returns {Promise<import("eslint").Linter.LintMessage[]>} As mensagens do lint.
 */
const lintar = async (trecho, arquivo = ARQUIVO_SITE) => {
  const [resultado] = await eslint.lintText(trecho, { filePath: arquivo });
  assert.ok(resultado, "o ESLint não devolveu resultado");
  return resultado.messages;
};

// ---------------------------------------------------------------------------
// OS CASOS
// O uso proibido fica sempre na linha 2, para conferir que o lint aponta a linha certa.
// ---------------------------------------------------------------------------

/**
 * @typedef {object} CasoProibido
 * @property {string} nome O que o trecho faz.
 * @property {string} trecho O código, com o uso proibido na linha 2.
 * @property {string} regra O `ruleId` que deve disparar.
 * @property {string} [dica] Um pedaço da mensagem que diz o que usar no lugar.
 */

/** @type {CasoProibido[]} */
const HTML_DE_TEXTO = /** @type {[string, string][]} */ ([
  ["innerHTML", "export const f = (el) => {\n  el.innerHTML = 'x';\n};"],
  ["outerHTML", "export const f = (el) => {\n  el.outerHTML = 'x';\n};"],
  [
    "insertAdjacentHTML",
    "export const f = (el) => {\n  el.insertAdjacentHTML('beforeend', 'x');\n};",
  ],
  ["document.write", "export const f = () => {\n  document.write('x');\n};"],
  ["document.writeln", "export const f = () => {\n  document.writeln('x');\n};"],
]).map(([nome, trecho]) => ({
  nome,
  trecho,
  regra: "no-restricted-properties",
  dica: "createElement e textContent",
}));

const DICA_REDE = "não faz conexão de rede";
const DICA_IMPORT = "caminho relativo";

/** @type {CasoProibido[]} */
const REDE = [
  .../** @type {[string, string][]} */ ([
    ["fetch", "fetch('/x')"],
    ["XMLHttpRequest", "new XMLHttpRequest()"],
    ["WebSocket", "new WebSocket('wss://x')"],
    ["EventSource", "new EventSource('/x')"],
    ["WebTransport", "new WebTransport('https://x')"],
    ["RTCPeerConnection", "new RTCPeerConnection()"],
    ["window.fetch", "window.fetch('/x')"],
    ["self.fetch", "self.fetch('/x')"],
    ["globalThis.fetch", "globalThis.fetch('/x')"],
  ]).map(([nome, chamada]) => ({
    nome,
    trecho: `export const f = () =>\n  ${chamada};`,
    regra: "no-restricted-globals",
    dica: DICA_REDE,
  })),
  {
    nome: "navigator.sendBeacon",
    trecho: "export const f = () =>\n  navigator.sendBeacon('/x', 'dado');",
    regra: "no-restricted-properties",
    dica: DICA_REDE,
  },
  .../** @type {[string, string][]} */ ([
    ["import de https:", "import x from 'https://exemplo.invalid/m.js';"],
    ["import de HTTP: em maiúsculas", "import x from 'HTTP://exemplo.invalid/m.js';"],
    ["import relativo ao esquema", "import x from '//exemplo.invalid/m.js';"],
  ]).map(([nome, linha]) => ({
    nome,
    trecho: `// módulo\n${linha}\nexport { x };`,
    regra: "no-restricted-syntax",
    dica: DICA_IMPORT,
  })),
  {
    nome: "import() de https:",
    trecho: "export const f = () =>\n  import('https://exemplo.invalid/m.js');",
    regra: "no-restricted-syntax",
    dica: DICA_IMPORT,
  },
  {
    nome: "export * de https:",
    trecho: "// módulo\nexport * from 'https://exemplo.invalid/m.js';",
    regra: "no-restricted-syntax",
    dica: DICA_IMPORT,
  },
  {
    nome: "export nomeado de outra origem",
    trecho: "// módulo\nexport { y } from '//exemplo.invalid/m.js';",
    regra: "no-restricted-syntax",
    dica: DICA_IMPORT,
  },
  {
    // `importScripts` só existe em worker clássico, fora dos globais do navegador.
    nome: "importScripts de https:",
    trecho: "/* global importScripts */\nimportScripts('https://exemplo.invalid/m.js');",
    regra: "no-restricted-syntax",
    dica: DICA_IMPORT,
  },
];

/** @type {CasoProibido[]} */
const CODIGO_DE_TEXTO = [
  { nome: "eval", trecho: "export const f = (s) =>\n  eval(s);", regra: "no-eval" },
  {
    nome: "new Function",
    trecho: "export const f = (s) =>\n  new Function(s);",
    regra: "no-new-func",
  },
  {
    nome: "setTimeout com texto",
    trecho: "export const f = () =>\n  setTimeout('alert(1)', 0);",
    regra: "no-implied-eval",
  },
];

const DICA_ARMAZENAMENTO = "não guarda nada no navegador";

/** @type {CasoProibido[]} */
const ARMAZENAMENTO = [
  .../** @type {[string, string][]} */ ([
    ["localStorage", "localStorage.setItem('x', '1')"],
    ["window.localStorage", "window.localStorage.getItem('x')"],
    ["sessionStorage", "sessionStorage.setItem('x', '1')"],
    ["globalThis.sessionStorage", "globalThis.sessionStorage.clear()"],
    ["indexedDB", "indexedDB.open('cofre')"],
    ["self.indexedDB", "self.indexedDB.open('cofre')"],
  ]).map(([nome, chamada]) => ({
    nome,
    trecho: `export const f = () =>\n  ${chamada};`,
    regra: "no-restricted-globals",
    dica: DICA_ARMAZENAMENTO,
  })),
  .../** @type {[string, string][]} */ ([
    ["document.cookie (escrita)", "export const f = () => {\n  document.cookie = 'x=1';\n};"],
    ["document.cookie (leitura)", "export const f = () =>\n  document.cookie;"],
  ]).map(([nome, trecho]) => ({
    nome,
    trecho,
    regra: "no-restricted-properties",
    dica: DICA_ARMAZENAMENTO,
  })),
];

// O que o site precisa fazer e as guardas não podem recusar.
/** @type {[string, string][]} */
const PERMITIDOS = [
  [
    "createElement e textContent",
    "export const f = (pai) => {\n  const p = document.createElement('p');\n  p.textContent = 'x';\n  pai.append(p);\n};",
  ],
  ["import relativo", "import { x } from './outro.js';\nexport { x };"],
  ["import() relativo", "export const f = () => import('./outro.js');"],
  ["Worker local", "export const f = () => new Worker(new URL('./ataque.js', import.meta.url));"],
  ["link de navegação", "export const f = (a) => {\n  a.href = 'https://exemplo.invalid/';\n};"],
  ["importScripts relativo", "/* global importScripts */\nimportScripts('./ataque.js');"],
  ["setTimeout com função", "export const f = (g) => setTimeout(g, 0);"],
  // O estado fica na memória da página; um objeto do próprio código pode ter campos com os nomes
  // das APIs de armazenamento sem que nada seja guardado.
  ["estado em memória", "const estado = new Map();\nexport const f = (k, v) => estado.set(k, v);"],
  ["campo localStorage de um objeto", "export const f = (cfg) => cfg.localStorage;"],
  ["campo sessionStorage de um objeto", "export const f = (cfg) => cfg.sessionStorage;"],
  ["campo indexedDB de um objeto", "export const f = (cfg) => cfg.indexedDB;"],
  ["campo cookie de outro objeto", "export const f = (pedido) => pedido.cookie;"],
];

// ---------------------------------------------------------------------------
// OS TESTES
// ---------------------------------------------------------------------------

describe("guardas do navegador: pré-condição", () => {
  it("lê public/js/ e test/ com a configuração do repositório, sem ignorar nenhum dos dois", async () => {
    assert.equal(await eslint.isPathIgnored(ARQUIVO_SITE), false);
    assert.equal(await eslint.isPathIgnored(ARQUIVO_TESTE), false);
  });
});

for (const [grupo, casos] of /** @type {const} */ ([
  ["HTML a partir de texto (RF-03)", HTML_DE_TEXTO],
  ["rede (RF-04)", REDE],
  ["código montado de texto", CODIGO_DE_TEXTO],
  ["armazenamento (RNF-01 da spec 002)", ARMAZENAMENTO],
])) {
  describe(`guardas do navegador: ${grupo}`, () => {
    for (const { nome, trecho, regra, dica } of casos) {
      it(`recusa ${nome} com a regra ${regra}, na linha do uso`, async () => {
        const mensagens = await lintar(trecho);
        assert.deepEqual(
          mensagens.map((m) => [m.ruleId, m.line, m.severity]),
          [[regra, 2, ERRO]],
        );
        if (dica !== undefined) {
          assert.match(mensagens[0]?.message ?? "", new RegExp(dica));
        }
      });
    }
  });
}

describe("guardas do navegador: código permitido", () => {
  for (const [nome, trecho] of PERMITIDOS) {
    it(`aceita ${nome} sem mensagem`, async () => {
      assert.deepEqual(await lintar(trecho), []);
    });
  }
});

describe("guardas do navegador: escopo", () => {
  it("não aplica as guardas fora de public/: a mesma chamada de rede passa em test/", async () => {
    const trecho = "export const f = () => fetch('/x');";
    // Controle positivo: em public/js/ o mesmo trecho é recusado.
    assert.deepEqual(
      (await lintar(trecho)).map((m) => m.ruleId),
      ["no-restricted-globals"],
    );
    assert.deepEqual(await lintar(trecho, ARQUIVO_TESTE), []);
  });

  it("todo arquivo de código do site leva as mesmas regras do exemplo", async () => {
    // Os casos acima usam um caminho só: uma pasta de fora do alcance, ou ignorada, passaria.
    for (const nome of ["public/js/argon2-trabalhador.js", "public/js/logica/cifra.js"]) {
      assert.ok(CODIGO_DO_SITE.includes(nome), nome);
    }
    const esperadas = (await eslint.calculateConfigForFile(ARQUIVO_SITE))?.rules;
    assert.ok(esperadas, "o exemplo não tem regra nenhuma");
    for (const nome of CODIGO_DO_SITE) {
      assert.equal(await eslint.isPathIgnored(nome), false, `${nome} é ignorado`);
      assert.deepEqual((await eslint.calculateConfigForFile(nome))?.rules, esperadas, nome);
    }
  });

  it("ignora public/vendor/, a cópia da biblioteca, e só ela", async () => {
    assert.equal(await eslint.isPathIgnored("public/vendor/hash-wasm/argon2.umd.min.js"), true);
    // Controle positivo: o código do site ao lado continua conferido (pré-condição acima).
    assert.equal(await eslint.isPathIgnored(ARQUIVO_SITE), false);
  });
});

describe("guardas do navegador: o Worker do Argon2id", () => {
  const TRABALHADOR = "public/js/argon2-trabalhador.js";

  it("aceita importScripts local e self, os globais de um Worker, sem declarar", async () => {
    const trecho = "importScripts('/vendor/x.js');\nself.onmessage = () => postMessage(1);";
    assert.deepEqual(await lintar(trecho, TRABALHADOR), []);
  });

  it("não vê os globais da página: document fica indefinido", async () => {
    const trecho = "self.onmessage = () =>\n  document.title;";
    assert.deepEqual(
      (await lintar(trecho, TRABALHADOR)).map((m) => [m.ruleId, m.line]),
      [["no-undef", 2]],
    );
    // Controle positivo: na página, o mesmo document é global.
    assert.deepEqual(await lintar(trecho), []);
  });

  it("leva as mesmas guardas: recusa rede e importScripts de outra origem", async () => {
    const trecho =
      "self.onmessage = () =>\n  fetch('/x');\nimportScripts('https://exemplo.invalid/x.js');";
    assert.deepEqual(
      (await lintar(trecho, TRABALHADOR)).map((m) => [m.ruleId, m.line]),
      [
        ["no-restricted-globals", 2],
        ["no-restricted-syntax", 3],
      ],
    );
  });
});
