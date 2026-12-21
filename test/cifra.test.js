/**
 * @file Testes de `public/js/logica/cifra.js`: PBKDF2, AES-GCM e AES-CTR pela Web Crypto
 * (spec 002, RF-07, RF-10, RNF-03).
 *
 * A Web Crypto do Node é a mesma interface da do navegador, então os testes trancam e abrem
 * cofres de verdade, com as contas inventadas escritas aqui. Cada recusa tem o controle positivo
 * ao lado: o mesmo cofre, sem a mudança, abre.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  abrirArquivo,
  abrirCofre,
  abrirComChave,
  cifrarArquivo,
  deBase64,
  lerCofre,
  lerCofreArgon2id,
  paraBase64,
  posicaoDaSenha,
  trancarCofre,
  trocarBits,
} from "../public/js/logica/cifra.js";

// Contas inventadas para os testes, com acento, para a volta do UTF-8 aparecer.
const CONTAS = [
  ["Banco Teste", "pessoa.exemplo", "Senha-de-teste-1"],
  ["Loja Saúva", "pessoa@example.com", "outra.senha"],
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

describe("abrirComChave e lerCofreArgon2id", () => {
  // A chave chega pronta do Worker do Argon2id; aqui, uma chave sorteada faz o papel dela.
  const bruta = crypto.getRandomValues(new Uint8Array(32));

  it("a chave certa abre o cofre guardado em Base64, e outra não", async () => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const chave = await crypto.subtle.importKey("raw", bruta, "AES-GCM", false, ["encrypt"]);
    const dados = new TextEncoder().encode(JSON.stringify(CONTAS));
    const cifrado = new Uint8Array(
      await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chave, dados),
    );
    const parametros = { memoria: 19456, passadas: 2, vias: 1, bytes: 32 };
    const cofre = lerCofreArgon2id({
      sal: "AAECAwQFBgcICQoLDA0ODw==",
      iv: paraBase64(iv),
      cifrado: paraBase64(cifrado),
      ...parametros,
    });
    assert.deepEqual(
      cofre.sal,
      Uint8Array.from({ length: 16 }, (_, k) => k),
    );
    const { memoria, passadas, vias, bytes } = cofre;
    assert.deepEqual({ memoria, passadas, vias, bytes }, parametros);
    assert.deepEqual(await abrirComChave(bruta, cofre), CONTAS);
    const outra = crypto.getRandomValues(new Uint8Array(32));
    assert.equal(await abrirComChave(outra, cofre), null);
  });
});

describe("a adulteração: cifrarArquivo, trocarBits e abrirArquivo", () => {
  // As contas da Dora, com acento antes da senha do banco: a posição é contada em bytes.
  const DORA = [
    ["Banco Girândola", "dora.exemplo", "Lua-cheia-47"],
    ["Correio Pombal", "dora@example.com", "cafe.com.bolo"],
  ];
  const bruta = crypto.getRandomValues(new Uint8Array(32));

  it("posicaoDaSenha aponta o primeiro byte da senha do banco", () => {
    const posicao = posicaoDaSenha(DORA);
    const bytes = new TextEncoder().encode(JSON.stringify(DORA));
    const senha = new TextDecoder().decode(bytes.subarray(posicao, posicao + 12));
    assert.equal(senha, "Lua-cheia-47");
  });

  it("posicaoDaSenha não confunde a senha com um pedaço igual noutro campo", () => {
    // [["Banco","lua.dora","lua"]]: o usuário começa no byte 11, e a senha, no 22.
    assert.equal(posicaoDaSenha([["Banco", "lua.dora", "lua"]]), 22);
  });

  it("sem troca, os dois modos abrem as contas como estão", async () => {
    for (const modo of /** @type {const} */ (["AES-GCM", "AES-CTR"])) {
      const arquivo = await cifrarArquivo(bruta, modo, DORA);
      assert.deepEqual(await abrirArquivo(bruta, arquivo), DORA, modo);
      assert.deepEqual(await abrirArquivo(bruta, trocarBits(arquivo, [])), DORA, modo);
    }
  });

  it("o AES-CTR abre o arquivo adulterado sem aviso, com a senha do banco mudada", async () => {
    const arquivo = await cifrarArquivo(bruta, "AES-CTR", DORA);
    const posicao = posicaoDaSenha(DORA);
    const contas = await abrirArquivo(bruta, trocarBits(arquivo, [posicao, posicao + 4]));
    // O L vira M, e o c vira b: o último bit de cada letra trocou. O resto fica igual.
    assert.deepEqual(contas, [["Banco Girândola", "dora.exemplo", "Mua-bheia-47"], DORA[1]]);
  });

  it("o AES-GCM recusa o mesmo arquivo adulterado, mesmo com a chave certa", async () => {
    const arquivo = await cifrarArquivo(bruta, "AES-GCM", DORA);
    const posicao = posicaoDaSenha(DORA);
    assert.equal(await abrirArquivo(bruta, trocarBits(arquivo, [posicao, posicao + 4])), null);
  });

  it("trocarBits troca só o último bit dos bytes escolhidos e não mexe no original", async () => {
    const arquivo = await cifrarArquivo(bruta, "AES-GCM", DORA);
    const original = Uint8Array.from(arquivo.cifrado);
    const trocado = trocarBits(arquivo, [3, 7]);
    assert.deepEqual(arquivo.cifrado, original);
    const diferencas = original.map((byte, k) => byte ^ (trocado.cifrado[k] ?? 0));
    assert.deepEqual(
      [...diferencas.entries()].filter(([, d]) => d !== 0),
      [
        [3, 1],
        [7, 1],
      ],
    );
  });

  it("sorteia o IV do AES-GCM e o começo do contador do AES-CTR, com o fim zerado", async () => {
    const gcm = await cifrarArquivo(bruta, "AES-GCM", DORA);
    const outroGcm = await cifrarArquivo(bruta, "AES-GCM", DORA);
    const ctr = await cifrarArquivo(bruta, "AES-CTR", DORA);
    const outro = await cifrarArquivo(bruta, "AES-CTR", DORA);
    assert.equal(gcm.vetor.length, 12);
    assert.notDeepEqual(gcm.vetor, outroGcm.vetor);
    assert.equal(ctr.vetor.length, 16);
    assert.deepEqual(ctr.vetor.subarray(8), new Uint8Array(8));
    assert.notDeepEqual(ctr.vetor.subarray(0, 8), outro.vetor.subarray(0, 8));
  });
});
