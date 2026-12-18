/**
 * @file Testes de `public/js/logica/tempo.js`: números e tempos em português (spec 002, RNF-04).
 *
 * Cada faixa de `formatarTempo` é conferida dos dois lados da fronteira, para uma troca de
 * unidade no lugar errado aparecer. O espaço entre o número e a unidade é o sem quebra.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  contaDoAtaque,
  estimarAtaque,
  formatarTempo,
  medirPorPalpite,
  numero,
} from "../public/js/logica/tempo.js";

describe("numero", () => {
  it("põe ponto nos milhares e não mostra casa decimal por padrão", () => {
    assert.equal(numero(5000), "5.000");
    assert.equal(numero(2400.6), "2.401");
  });

  it("mostra todas as casas pedidas, com vírgula", () => {
    assert.equal(numero(0.5, 2), "0,50");
    assert.equal(numero(3.14159, 1), "3,1");
  });
});

describe("formatarTempo", () => {
  /** @type {[number, string][]} */
  const casos = [
    [0, "menos de 0,01\xa0ms"],
    [0.009, "menos de 0,01\xa0ms"],
    [0.01, "0,01\xa0ms"],
    [0.5, "0,50\xa0ms"],
    [0.999, "1,00\xa0ms"],
    [1, "1,0\xa0ms"],
    [9.94, "9,9\xa0ms"],
    [10, "10\xa0ms"],
    [99.4, "99\xa0ms"],
    [100, "0,1\xa0s"],
    [3400, "3,4\xa0s"],
    [9940, "9,9\xa0s"],
    [10_000, "10\xa0s"],
    [119_000, "119\xa0s"],
    [120_000, "2\xa0min"],
    [300_000, "5\xa0min"],
  ];
  for (const [ms, esperado] of casos) {
    it(`escreve ${ms} ms como "${esperado}"`, () => {
      assert.equal(formatarTempo(ms), esperado);
    });
  }

  it("prende a unidade ao número com o espaço sem quebra, nunca o comum", () => {
    assert.doesNotMatch(formatarTempo(3400), / /);
  });
});

describe("estimarAtaque", () => {
  // Uma lista curta: a senha certa é o 4º palpite.
  const palpites = ["a1", "b1", "c1", "certa", "d1", "e1"];

  /**
   * Uma tentativa falsa que abre só com "certa" e anota cada palpite tentado.
   *
   * @param {string[]} tentados Onde anotar.
   * @returns {(palpite: string) => Promise<string | null>} A tentativa.
   */
  const tentativa = (tentados) => async (palpite) => {
    tentados.push(palpite);
    return palpite === "certa" ? "contas" : null;
  };

  /**
   * Um relógio falso: a primeira leitura dá 0 e a segunda, `depois`.
   *
   * @param {number} depois A leitura depois dos palpites medidos.
   * @returns {() => number} O relógio.
   */
  const relogio = (depois) => {
    const leituras = [0, depois];
    return () => leituras.shift() ?? depois;
  };

  it("mede três palpites, multiplica pelo número do certo e confere o certo de verdade", async () => {
    /** @type {string[]} */
    const tentados = [];
    // 3 palpites em 750 ms: 250 ms cada; o certo é o 4º, então 4 × 250 = 1.000 ms.
    const resultado = await estimarAtaque(tentativa(tentados), palpites, "certa", relogio(750));
    assert.deepEqual(resultado, {
      abriu: true,
      posicao: 4,
      total: 6,
      ms: 1000,
      estimado: true,
      conteudo: "contas",
      conta: "4 palpites × 250\xa0ms = 1,0\xa0s",
    });
    assert.deepEqual(tentados, ["a1", "b1", "c1", "certa"]);
  });

  it("conta a lista inteira quando a senha não está nela, sem tentá-la", async () => {
    /** @type {string[]} */
    const tentados = [];
    const resultado = await estimarAtaque(tentativa(tentados), palpites, "fora", relogio(30));
    assert.equal(resultado.abriu, false);
    assert.equal(resultado.posicao, null);
    assert.equal(resultado.ms, 60);
    assert.equal(resultado.conta, "6 palpites × 10\xa0ms = 60\xa0ms");
    assert.deepEqual(tentados, ["a1", "b1", "c1"]);
  });

  it("não diz que abriu quando o palpite certo não abre de verdade", async () => {
    // A senha está na lista, mas o cofre recusa: o resultado vem do cofre, não da lista.
    const recusa = async () => null;
    const resultado = await estimarAtaque(recusa, palpites, "certa", relogio(30));
    assert.equal(resultado.abriu, false);
    assert.equal(resultado.conta, "6 palpites × 10\xa0ms = 60\xa0ms");
  });
});

describe("medirPorPalpite", () => {
  it("tenta cada palpite e divide o tempo total por eles, com duas leituras do relógio", async () => {
    /** @type {string[]} */
    const tentados = [];
    const leituras = [100, 400];
    const media = await medirPorPalpite(
      async (palpite) => tentados.push(palpite),
      ["a", "b", "c"],
      () => leituras.shift() ?? 9999,
    );
    assert.equal(media, 100);
    assert.deepEqual(tentados, ["a", "b", "c"]);
  });
});

describe("contaDoAtaque", () => {
  it("escreve palpites × tempo de um = total, com o total na unidade que cabe", () => {
    assert.equal(contaDoAtaque(237, 105), "237 palpites × 105\xa0ms = 25\xa0s");
    assert.equal(contaDoAtaque(500, 0), "500 palpites × 0\xa0ms = menos de 0,01\xa0ms");
  });
});
