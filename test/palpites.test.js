/**
 * @file Testes de `public/js/logica/palpites.js` e `palavras.js`: a lista de palpites do nível 3,
 * a conta que a descreve e o ataque que a percorre (spec 002, RF-07, RNF-04, RNF-08).
 *
 * As contas esperadas estão escritas aqui, à mão, e não recalculadas pela mesma fórmula do
 * módulo. O ataque roda com uma função de tentativa falsa, que abre só com uma senha escrita no
 * teste, com um relógio falso e com uma cessão de vez que só conta as chamadas.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FINAIS, PALAVRAS } from "../public/js/logica/palavras.js";
import { atacar, montarPalpites } from "../public/js/logica/palpites.js";

// A senha mestra da Dora, escrita aqui e não lida de outro arquivo.
const SENHA_DA_DORA = "girassol123";

describe("PALAVRAS e FINAIS", () => {
  it("tem 100 palavras diferentes, em minúscula e sem acento", () => {
    assert.equal(PALAVRAS.length, 100);
    assert.equal(new Set(PALAVRAS).size, 100);
    for (const palavra of PALAVRAS) assert.match(palavra, /^[a-z]+$/);
  });

  it("guarda os finais de cada grupo na ordem do ataque", () => {
    assert.deepEqual(FINAIS, {
      numeros: ["1", "123", "12", "1234"],
      anos: ["2024", "2025", "2026"],
      simbolos: ["@123", "!"],
    });
  });
});

describe("montarPalpites", () => {
  /** @type {[import("../public/js/logica/palpites.js").Escolhas, number, string][]} */
  const casos = [
    [{}, 100, "100 palavras = 100 palpites"],
    [{ numeros: true }, 500, "100 palavras × (sem final + 4 finais) = 500 palpites"],
    [{ anos: true }, 400, "100 palavras × (sem final + 3 finais) = 400 palpites"],
    [{ simbolos: true }, 300, "100 palavras × (sem final + 2 finais) = 300 palpites"],
    [{ maiuscula: true }, 200, "100 palavras × 2 = 200 palpites"],
    [{ numeros: true, anos: true }, 800, "100 palavras × (sem final + 7 finais) = 800 palpites"],
    [
      { numeros: true, anos: true, simbolos: true, maiuscula: true },
      2000,
      "100 palavras × (sem final + 9 finais) × 2 = 2.000 palpites",
    ],
  ];

  for (const [escolhas, total, conta] of casos) {
    it(`com ${JSON.stringify(escolhas)}, a conta dá ${total} palpites diferentes`, () => {
      const lista = montarPalpites(escolhas);
      assert.equal(lista.conta, conta);
      assert.equal(lista.palpites.length, total);
      assert.equal(new Set(lista.palpites).size, total);
    });
  }

  it("deixa a senha da Dora fora das palavras sozinhas", () => {
    assert.equal(montarPalpites({}).palpites.includes(SENHA_DA_DORA), false);
    assert.equal(
      montarPalpites({ anos: true, simbolos: true }).palpites.includes(SENHA_DA_DORA),
      false,
    );
  });

  it("põe a senha da Dora no palpite 237 com os finais numéricos", () => {
    // Controle positivo do teste acima: a mesma busca acha a senha quando ela está na lista.
    // 100 palavras sozinhas, 100 com "1", e "girassol" é a 37ª palavra com "123".
    assert.equal(montarPalpites({ numeros: true }).palpites.indexOf(SENHA_DA_DORA) + 1, 237);
  });

  it("repete a lista com a inicial maiúscula, depois da lista em minúscula", () => {
    const { palpites } = montarPalpites({ simbolos: true, maiuscula: true });
    assert.equal(palpites[0], "senha");
    assert.equal(palpites[300], "Senha");
    assert.ok(palpites.includes("Girassol@123"));
  });
});

/**
 * Uma tentativa falsa: abre só com a senha dada e conta as chamadas.
 *
 * @param {string} certa A senha que abre.
 * @returns {{ tentar: (palpite: string) => Promise<string | null>, vezes: () => number }} A
 *   tentativa e o contador.
 */
const tentativaFalsa = (certa) => {
  let vezes = 0;
  return {
    tentar: async (palpite) => {
      vezes += 1;
      return palpite === certa ? "aberto" : null;
    },
    vezes: () => vezes,
  };
};

/**
 * Um relógio falso que anda `passo` milissegundos a cada leitura.
 *
 * @param {number} passo Quanto anda por leitura.
 * @returns {() => number} O relógio.
 */
const relogioFalso = (passo) => {
  let t = 0;
  return () => (t += passo);
};

describe("atacar", () => {
  const palpites = ["a", "b", "c", "d", "e"];

  it("para no palpite que abre e diz o número dele, contado de 1", async () => {
    const falsa = tentativaFalsa("c");
    const resultado = await atacar(falsa.tentar, palpites, { agora: relogioFalso(1) });
    assert.deepEqual(
      { ...resultado, ms: 0 },
      { abriu: true, posicao: 3, total: 5, ms: 0, estimado: false, conteudo: "aberto" },
    );
    assert.equal(falsa.vezes(), 3);
  });

  it("tenta a lista inteira quando nenhum palpite abre", async () => {
    const falsa = tentativaFalsa("z");
    const resultado = await atacar(falsa.tentar, palpites, { agora: relogioFalso(1) });
    assert.equal(resultado?.abriu, false);
    assert.equal(resultado?.posicao, null);
    assert.equal(resultado?.conteudo, null);
    assert.equal(falsa.vezes(), 5);
  });

  it("cede a vez a cada quadro de trabalho e deixa a pausa fora do tempo", async () => {
    // Cada leitura do relógio anda 10 ms; a cessão anda 1.000 ms, que não podem entrar na conta.
    let t = 0;
    let cessoes = 0;
    const resultado = await atacar(tentativaFalsa("z").tentar, palpites, {
      agora: () => (t += 10),
      ceder: async () => {
        cessoes += 1;
        t += 1000;
      },
    });
    // Marco em 10; a cada palpite, a leitura que confere o quadro anda 10 ms e passa de 16 ms
    // a cada dois palpites: 2 cessões nos 5 palpites, e só o tempo de trabalho na conta.
    assert.equal(cessoes, 2);
    assert.ok(resultado && resultado.ms < 100, `ms: ${resultado?.ms}`);
  });

  it("para e devolve null quando o ataque deixa de valer", async () => {
    let t = 0;
    const falsa = tentativaFalsa("z");
    const resultado = await atacar(falsa.tentar, palpites, {
      agora: () => (t += 20),
      vale: () => false,
    });
    assert.equal(resultado, null);
    assert.equal(falsa.vezes(), 1);
  });
});
