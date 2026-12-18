/**
 * @file Testes da cópia da `hash-wasm` em `public/vendor/hash-wasm/` (spec 002, ADR-2).
 *
 * O navegador carrega a cópia, e o pnpm atualiza o pacote: os dois só concordam se alguém roda
 * `pnpm vendor` depois de cada bump. Este teste compara o sha256 de cada arquivo copiado com o do
 * pacote instalado, e reprova a cópia velha, a alterada e a que tem arquivo a mais. A lista do que
 * se copia está escrita aqui, e não lida do `scripts/vendor.mjs`, para o teste não concordar com
 * um script errado.
 */

// @ts-check

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

// ---------------------------------------------------------------------------
// ARQUIVOS
// ---------------------------------------------------------------------------

// Relativos a este arquivo (e não ao diretório atual), para o teste rodar de qualquer pasta.
const PACOTE = new URL("../node_modules/hash-wasm/", import.meta.url);
const COPIA = new URL("../public/vendor/hash-wasm/", import.meta.url);

/**
 * Calcula o sha256 de um arquivo.
 *
 * @param {URL} arquivo O arquivo.
 * @returns {string} O sha256, em hexadecimal.
 */
const sha256 = (arquivo) => createHash("sha256").update(readFileSync(arquivo)).digest("hex");

// ---------------------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------------------

describe("public/vendor/hash-wasm", () => {
  it("o Argon2id é o do pacote instalado, byte a byte", () => {
    assert.equal(
      sha256(new URL("argon2.umd.min.js", COPIA)),
      sha256(new URL("dist/argon2.umd.min.js", PACOTE)),
    );
  });

  it("a licença é a do pacote instalado, byte a byte", () => {
    assert.equal(sha256(new URL("LICENSE", COPIA)), sha256(new URL("LICENSE", PACOTE)));
  });

  it("só tem o Argon2id e a licença", () => {
    assert.deepEqual(readdirSync(COPIA).sort(), ["LICENSE", "argon2.umd.min.js"]);
  });

  it("o pacote instalado é a versão fixada no package.json", () => {
    // Sem isto, um node_modules velho na máquina passaria com uma cópia velha.
    const raiz = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    const pacote = JSON.parse(readFileSync(new URL("package.json", PACOTE), "utf8"));
    assert.equal(pacote.version, raiz.dependencies["hash-wasm"]);
  });
});
