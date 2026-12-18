/**
 * @file Copia o Argon2id da `hash-wasm` para `public/vendor/hash-wasm/` (spec 002, ADR-2).
 *
 * O site não tem build: o navegador carrega o que está em `public/`. A `hash-wasm` entra pelo
 * pnpm, para continuar sob o Dependabot, o `pnpm audit` e a espera de 7 dias, e este script copia
 * do pacote instalado só o que o nível 4 usa: o `argon2.umd.min.js`, que o Worker carrega com
 * `importScripts` (ADR-11), e a licença, que vai junto com o código. A cópia é byte a byte, e o
 * `test/vendor.test.js` compara o sha256 de cada arquivo com o do pacote: um bump sem a cópia
 * reprova o CI.
 *
 * Uso: `pnpm vendor`, depois de instalar ou atualizar a `hash-wasm`.
 */

// @ts-check

import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------
// CONFIGURAÇÃO
// ---------------------------------------------------------------------------

// Relativos a este arquivo (e não ao diretório atual), para o script rodar de qualquer pasta.
const PACOTE = new URL("../node_modules/hash-wasm/", import.meta.url);
const DESTINO = new URL("../public/vendor/hash-wasm/", import.meta.url);

// Do pacote para a cópia: só o Argon2id (cerca de 30 KB, contra 211 KB do pacote inteiro, ADR-11)
// e a licença MIT, que pede para acompanhar toda cópia.
/** @type {[origem: string, nome: string][]} */
const ARQUIVOS = [
  ["dist/argon2.umd.min.js", "argon2.umd.min.js"],
  ["LICENSE", "LICENSE"],
];

// ---------------------------------------------------------------------------
// CÓPIA
// ---------------------------------------------------------------------------

await mkdir(DESTINO, { recursive: true });
for (const [origem, nome] of ARQUIVOS) {
  await copyFile(new URL(origem, PACOTE), new URL(nome, DESTINO));
  console.log(`${origem} → ${fileURLToPath(new URL(nome, DESTINO))}`);
}
