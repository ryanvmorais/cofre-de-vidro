/**
 * @file Testes de `public/js/dados/cofres.js`, gerado em Python e aberto aqui (spec 002, ADR-6).
 *
 * O cofre da Dora sai do `python/gerar_cofres.py`, com a biblioteca `cryptography`; este teste o
 * abre com o `cifra.js`, o mesmo arquivo que o navegador carrega. Abrir prova que os dois lados
 * concordam: o PBKDF2, o AES-GCM, o formato das contas e o UTF-8 dos acentos.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { COFRE_DA_DORA } from "../public/js/dados/cofres.js";
import { abrirCofre, lerCofre } from "../public/js/logica/cifra.js";
import { montarPalpites } from "../public/js/logica/palpites.js";

// A senha mestra e as contas da Dora, escritas aqui e não lidas de outro arquivo.
const SENHA_DA_DORA = "girassol123";
const CONTAS_DA_DORA = [
  ["Banco Girândola", "dora.exemplo", "Lua-cheia-47"],
  ["Correio Pombal", "dora@exemplo.com", "cafe.com.bolo"],
  ["Loja Tamanduá", "dora.exemplo", "Meia9furada"],
  ["Rede Varanda", "doradoexemplo", "rede&sombra22"],
];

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
