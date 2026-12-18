/**
 * @file Testes de `public/js/logica/cifra.js`: PBKDF2 e AES-GCM pela Web Crypto (spec 002,
 * RF-07, RNF-03).
 *
 * A Web Crypto do Node é a mesma interface da do navegador, então os testes trancam e abrem
 * cofres de verdade, com as contas inventadas escritas aqui. Cada recusa tem o controle positivo
 * ao lado: o mesmo cofre, sem a mudança, abre.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  abrirCofre,
  deBase64,
  lerCofre,
  paraBase64,
  trancarCofre,
} from "../public/js/logica/cifra.js";

// Contas inventadas para os testes, com acento, para a volta do UTF-8 aparecer.
const CONTAS = [
  ["Banco Teste", "pessoa.exemplo", "Senha-de-teste-1"],
  ["Loja Saúva", "pessoa@exemplo.com", "outra.senha"],
];

describe("deBase64 e paraBase64", () => {
  it("convertem bytes em Base64 e de volta", () => {
    const bytes = Uint8Array.from([0, 1, 2, 250, 255]);
    assert.equal(paraBase64(bytes), "AAEC+v8=");
    assert.deepEqual(deBase64("AAEC+v8="), bytes);
  });
});

describe("trancarCofre e abrirCofre", () => {
  it("o palpite certo abre e devolve as contas", async () => {
    const cofre = await trancarCofre("palavra123", 1000, CONTAS);
    assert.deepEqual(await abrirCofre("palavra123", cofre), CONTAS);
  });

  it("o palpite errado não abre", async () => {
    const cofre = await trancarCofre("palavra123", 1000, CONTAS);
    assert.equal(await abrirCofre("palavra12", cofre), null);
    assert.equal(await abrirCofre("Palavra123", cofre), null);
  });

  it("a senha certa com outro número de iterações não abre", async () => {
    const cofre = await trancarCofre("palavra123", 1000, CONTAS);
    assert.equal(await abrirCofre("palavra123", { ...cofre, iteracoes: 1001 }), null);
  });

  it("o AES-GCM recusa o cofre com um byte trocado", async () => {
    const cofre = await trancarCofre("palavra123", 1000, CONTAS);
    const trocado = Uint8Array.from(cofre.cifrado);
    trocado[0] = (trocado[0] ?? 0) ^ 1;
    assert.equal(await abrirCofre("palavra123", { ...cofre, cifrado: trocado }), null);
    // Controle positivo: a cópia sem a troca abre.
    assert.deepEqual(
      await abrirCofre("palavra123", { ...cofre, cifrado: Uint8Array.from(cofre.cifrado) }),
      CONTAS,
    );
  });

  it("sorteia sal e IV a cada cofre, nos tamanhos do PBKDF2 e do AES-GCM", async () => {
    const um = await trancarCofre("palavra123", 1000, CONTAS);
    const outro = await trancarCofre("palavra123", 1000, CONTAS);
    assert.equal(um.sal.length, 16);
    assert.equal(um.iv.length, 12);
    assert.notDeepEqual(um.sal, outro.sal);
    assert.notDeepEqual(um.iv, outro.iv);
    assert.notDeepEqual(um.cifrado, outro.cifrado);
  });

  it("um cofre guardado em Base64 volta a abrir depois de lido", async () => {
    const cofre = await trancarCofre("palavra123", 1000, CONTAS);
    const guardado = {
      sal: paraBase64(cofre.sal),
      iv: paraBase64(cofre.iv),
      cifrado: paraBase64(cofre.cifrado),
      iteracoes: 1000,
    };
    assert.deepEqual(await abrirCofre("palavra123", lerCofre(guardado)), CONTAS);
  });
});
