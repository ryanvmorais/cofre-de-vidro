/**
 * @file Testes de `public/js/logica/tempo.js`: números e tempos em português (spec 002, RNF-04).
 *
 * Cada faixa de `formatarTempo` é conferida dos dois lados da fronteira, para uma troca de
 * unidade no lugar errado aparecer. O espaço entre o número e a unidade é o sem quebra.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatarTempo, numero } from "../public/js/logica/tempo.js";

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
