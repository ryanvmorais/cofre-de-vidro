/**
 * @file Testes do `public/js/argon2-trabalhador.js`, o Worker do Argon2id (spec 002, RF-09,
 * RNF-08, ADR-11).
 *
 * O Node não tem o escopo de um Worker do navegador, então o teste monta um: um contexto do
 * `node:vm` com `self`, `importScripts`, `postMessage` e um relógio falso. O `importScripts` roda
 * no mesmo contexto a cópia de `public/vendor/`, a mesma que o navegador carrega, e o arquivo do
 * Worker roda como está. Os pedidos são criados dentro do contexto, como a cópia estruturada do
 * navegador os entrega. O que só o navegador de verdade mostra (a CSP, o WebAssembly no Worker)
 * não passa por aqui: é dos testes de `e2e/`.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import vm from "node:vm";

import { COFRE_ARGON2ID_DA_DORA } from "../public/js/dados/cofres.js";
import { abrirComChave, lerCofreArgon2id } from "../public/js/logica/cifra.js";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

// Relativo a este arquivo (e não ao diretório atual), para o teste rodar de qualquer pasta.
const PUBLICO = new URL("../public/", import.meta.url);
const TRABALHADOR = readFileSync(new URL("js/argon2-trabalhador.js", PUBLICO), "utf8");

// O cofre da Dora do nível 4, aberto pela chave que o Worker deriva da senha mestra.
const DORA = lerCofreArgon2id(COFRE_ARGON2ID_DA_DORA);
const SENHA_DA_DORA = "girassol123";

/**
 * @typedef {object} WorkerDeTeste O Worker carregado num contexto do `node:vm`.
 * @property {(pedido: Record<string, unknown>) => Promise<void>} enviar Entrega um pedido ao
 *   `onmessage`.
 * @property {Record<string, unknown>[]} respostas O que o Worker mandou pelo `postMessage`.
 * @property {string[]} carregados As URLs pedidas ao `importScripts`.
 */

/**
 * Carrega o Worker num contexto novo, com um relógio falso que anda `passo` ms a cada leitura.
 *
 * @param {number} [passo=0] Quanto o relógio anda a cada `performance.now()`.
 * @returns {WorkerDeTeste} O Worker e o que ele fez.
 */
const carregar = (passo = 0) => {
  /** @type {Record<string, unknown>[]} */
  const respostas = [];
  /** @type {string[]} */
  const carregados = [];
  let agora = 1000;
  /** @type {Record<string, any>} */
  const escopo = {
    TextEncoder,
    performance: { now: () => (agora += passo) },
    postMessage: (/** @type {Record<string, unknown>} */ resposta) => respostas.push(resposta),
    importScripts: (/** @type {string[]} */ ...urls) => {
      for (const url of urls) {
        carregados.push(url);
        const arquivo = new URL(url.replace(/^\//, ""), PUBLICO);
        vm.runInContext(readFileSync(arquivo, "utf8"), escopo);
      }
    },
  };
  escopo.self = escopo;
  vm.createContext(escopo);
  vm.runInContext(TRABALHADOR, escopo);
  // O pedido nasce no contexto do Worker, como a cópia estruturada o entregaria.
  const BytesDoWorker = vm.runInContext("Uint8Array", escopo);
  return {
    enviar: (/** @type {Record<string, unknown>} */ pedido) =>
      escopo.onmessage({
        data: { ...pedido, sal: new BytesDoWorker(/** @type {Uint8Array} */ (pedido.sal)) },
      }),
    respostas,
    carregados,
  };
};

/**
 * Monta o pedido de um palpite contra o cofre da Dora.
 *
 * @param {number} id O número do pedido.
 * @param {string} senha O palpite.
 * @returns {Record<string, unknown>} O pedido, no formato da página.
 */
const pedido = (id, senha) => ({
  id,
  senha,
  sal: DORA.sal,
  memoria: DORA.memoria,
  passadas: DORA.passadas,
  vias: DORA.vias,
  bytes: DORA.bytes,
});

// ---------------------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------------------

describe("argon2-trabalhador.js", () => {
  it("carrega só o Argon2id copiado, pelo caminho a partir da raiz", () => {
    assert.deepEqual(carregar().carregados, ["/vendor/hash-wasm/argon2.umd.min.js"]);
  });

  it("deriva da senha mestra a chave que abre o cofre da Dora", async () => {
    const trabalhador = carregar();
    await trabalhador.enviar(pedido(7, SENHA_DA_DORA));
    const [resposta] = trabalhador.respostas;
    assert.equal(resposta?.id, 7);
    const chave = Uint8Array.from(/** @type {Uint8Array} */ (resposta?.chave));
    assert.equal(chave.length, 32);
    const contas = await abrirComChave(chave, DORA);
    assert.equal(contas?.[0]?.[2], "Lua-cheia-47");
  });

  it("deriva de outro palpite uma chave que não abre", async () => {
    const trabalhador = carregar();
    await trabalhador.enviar(pedido(1, "girassol12"));
    const chave = Uint8Array.from(/** @type {Uint8Array} */ (trabalhador.respostas[0]?.chave));
    assert.equal(await abrirComChave(chave, DORA), null);
  });

  it("mede o tempo só em volta da derivação, com o relógio do Worker", async () => {
    // O relógio falso anda 25 ms a cada leitura: entre o início e o fim, uma leitura de cada.
    const trabalhador = carregar(25);
    await trabalhador.enviar(pedido(1, SENHA_DA_DORA));
    assert.equal(trabalhador.respostas[0]?.ms, 25);
  });

  it("responde um pedido por mensagem, cada um com o seu id", async () => {
    const trabalhador = carregar();
    await trabalhador.enviar(pedido(1, "girassol12"));
    await trabalhador.enviar(pedido(2, SENHA_DA_DORA));
    assert.deepEqual(
      trabalhador.respostas.map(({ id }) => id),
      [1, 2],
    );
  });

  it("devolve o erro da biblioteca com o id do pedido, sem chave", async () => {
    // A hash-wasm recusa sal com menos de 8 bytes; o pedido certo, acima, devolve a chave.
    const trabalhador = carregar();
    await trabalhador.enviar({ ...pedido(3, SENHA_DA_DORA), sal: new Uint8Array(4) });
    const [resposta] = trabalhador.respostas;
    assert.deepEqual(Object.keys(resposta ?? {}).sort(), ["erro", "id"]);
    assert.equal(resposta?.id, 3);
    assert.match(String(resposta?.erro), /salt/i);
  });
});
