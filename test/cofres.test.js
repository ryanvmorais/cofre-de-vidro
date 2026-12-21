/**
 * @file Testes de `public/js/dados/cofres.js`, gerado em Python e aberto aqui (spec 002, ADR-6).
 *
 * Os cofres saem do `python/gerar_cofres.py`, com a biblioteca `cryptography`; este teste os abre
 * com o `cifra.js`, o mesmo arquivo que o navegador carrega, e o Argon2id da `hash-wasm`, a mesma
 * biblioteca que o Worker do nível 4 usa. Abrir prova que os dois lados concordam: o PBKDF2, o
 * Argon2id, o AES-GCM, o formato das contas e o UTF-8 dos acentos.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { argon2id } from "hash-wasm";

import {
  COFRE_ARGON2ID_DA_DORA,
  COFRE_ARGON2ID_DO_CAIO,
  COFRE_DA_DORA,
} from "../public/js/dados/cofres.js";
import {
  abrirCofre,
  abrirComChave,
  lerCofre,
  lerCofreArgon2id,
} from "../public/js/logica/cifra.js";
import { montarPalpites } from "../public/js/logica/palpites.js";

// As senhas mestras e as contas, escritas aqui e não lidas de outro arquivo.
const SENHA_DA_DORA = "girassol123";
const CONTAS_DA_DORA = [
  ["Banco Girândola", "dora.exemplo", "Lua-cheia-47"],
  ["Correio Pombal", "dora@example.com", "cafe.com.bolo"],
  ["Loja Tamanduá", "dora.exemplo", "Meia9furada"],
  ["Rede Varanda", "doradoexemplo", "rede&sombra22"],
];
const SENHA_DO_CAIO = "varanda-tijolo-neblina-garfo-apito";
const CONTAS_DO_CAIO = [
  ["Banco Girândola", "caio.exemplo", "Trem&bala-19"],
  ["Correio Pombal", "caio@example.com", "pao.na.chapa"],
  ["Loja Tamanduá", "caio.exemplo", "Bota7molhada"],
  ["Rede Varanda", "caiodoexemplo", "vento#sul31"],
];

/**
 * Abre um cofre Argon2id com uma senha, derivando a chave pela `hash-wasm`, como o Worker faz.
 *
 * @param {string} senha O palpite.
 * @param {import("../public/js/logica/cifra.js").CofreArgon2id} cofre O cofre.
 * @returns {Promise<import("../public/js/logica/cifra.js").Contas | null>} As contas, ou `null`.
 */
const abrirArgon2id = async (senha, cofre) => {
  const chave = await argon2id({
    password: senha,
    salt: cofre.sal,
    parallelism: cofre.vias,
    iterations: cofre.passadas,
    memorySize: cofre.memoria,
    hashLength: cofre.bytes,
    outputType: "binary",
  });
  return abrirComChave(Uint8Array.from(chave), cofre);
};

describe("o cofre da Dora", () => {
  const cofre = lerCofre(COFRE_DA_DORA);

  it("usa PBKDF2 com 1.000 iterações, sal de 16 bytes e IV de 12", () => {
    assert.equal(COFRE_DA_DORA.iteracoes, 1000);
    assert.equal(cofre.sal.length, 16);
    assert.equal(cofre.iv.length, 12);
  });

  it("abre com a senha mestra e mostra as quatro contas", async () => {
    assert.deepEqual(await abrirCofre(SENHA_DA_DORA, cofre), CONTAS_DA_DORA);
  });

  it("não abre com uma senha da lista que não é a dela", async () => {
    assert.equal(await abrirCofre("girassol12", cofre), null);
    assert.equal(await abrirCofre("Girassol123", cofre), null);
  });

  it("cai no palpite 237 da lista com os finais numéricos", async () => {
    const { palpites } = montarPalpites({ numeros: true });
    const posicao = palpites.indexOf(SENHA_DA_DORA) + 1;
    assert.equal(posicao, 237);
    assert.deepEqual(await abrirCofre(palpites[posicao - 1] ?? "", cofre), CONTAS_DA_DORA);
  });
});

describe("os cofres Argon2id do nível 4", () => {
  const dora = lerCofreArgon2id(COFRE_ARGON2ID_DA_DORA);
  const caio = lerCofreArgon2id(COFRE_ARGON2ID_DO_CAIO);
  // A lista do ataque do nível 4: as 100 palavras, sozinhas e com os quatro finais numéricos.
  const { palpites } = montarPalpites({ numeros: true });

  it("usam 19 MiB, 2 passadas, 1 via e chave de 32 bytes, com sal de 16 bytes e IV de 12", () => {
    for (const cofre of [dora, caio]) {
      const { memoria, passadas, vias, bytes } = cofre;
      assert.deepEqual(
        { memoria, passadas, vias, bytes },
        {
          memoria: 19456,
          passadas: 2,
          vias: 1,
          bytes: 32,
        },
      );
      assert.equal(cofre.sal.length, 16);
      assert.equal(cofre.iv.length, 12);
    }
  });

  it("o da Dora abre no palpite 237 de 500 e mostra as quatro contas", async () => {
    assert.equal(palpites.length, 500);
    assert.equal(palpites.indexOf(SENHA_DA_DORA) + 1, 237);
    assert.deepEqual(await abrirArgon2id(palpites[236] ?? "", dora), CONTAS_DA_DORA);
  });

  it("o da Dora não abre com o palpite de antes nem com o de depois", async () => {
    assert.equal(await abrirArgon2id(palpites[235] ?? "", dora), null);
    assert.equal(await abrirArgon2id(palpites[237] ?? "", dora), null);
  });

  it("a senha do Caio fica fora dos 500 palpites", () => {
    // O controle positivo da ausência é o teste do palpite 237: a da Dora está na mesma lista.
    assert.equal(palpites.includes(SENHA_DO_CAIO), false);
  });

  it("o do Caio abre com a senha dele e mostra as quatro contas", async () => {
    // Sem isto, um cofre que nada abre passaria pelo teste acima como "o ataque não achou".
    assert.deepEqual(await abrirArgon2id(SENHA_DO_CAIO, caio), CONTAS_DO_CAIO);
  });

  it("o do Caio não abre com a senha da Dora", async () => {
    assert.equal(await abrirArgon2id(SENHA_DA_DORA, caio), null);
  });
});
