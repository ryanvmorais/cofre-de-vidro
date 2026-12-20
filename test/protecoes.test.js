/**
 * @file Testes de `public/js/logica/protecoes.js`: as regras do nível 5 (spec 002, RF-11).
 *
 * As 32 combinações das cinco proteções passam pelas regras e são comparadas com o que o RF-11
 * pede, escrito aqui de outro jeito: cada proteção pelo problema que ela muda. A senha mais longa
 * não muda nada, o vírus nunca é resolvido, e o status diz por quê.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  PROBLEMAS,
  PROTECOES,
  aplicarProtecoes,
  avaliarProtecoes,
} from "../public/js/logica/protecoes.js";

/** @typedef {import("../public/js/logica/protecoes.js").Protecoes} Protecoes */

// As 32 combinações das cinco proteções, da nenhuma à todas.
/** @type {Protecoes[]} */
const COMBINACOES = Array.from({ length: 32 }, (_, bits) =>
  Object.fromEntries(PROTECOES.map((nome, k) => [nome, Boolean(bits & (1 << k))])),
);

/**
 * O rótulo que o RF-11 espera para um problema, a partir de quais proteções o mudam.
 *
 * @param {import("../public/js/logica/protecoes.js").Problema} problema O problema.
 * @param {Protecoes} p As proteções.
 * @returns {string} "Falha", "Ajuda" ou "Resolve".
 */
const esperado = (problema, p) => {
  // O que resolve cada problema e o que só o diminui.
  const resolve = { virus: false, phishing: Boolean(p.endereco), esquecida: Boolean(p.papel) };
  const ajuda = {
    virus: Boolean(p.atualizar || p.duas),
    phishing: Boolean(p.duas),
    esquecida: false,
  };
  if (resolve[problema]) return "Resolve";
  return ajuda[problema] ? "Ajuda" : "Falha";
};

describe("aplicarProtecoes", () => {
  it("dá, em cada problema e cada combinação, o rótulo do RF-11", () => {
    for (const protecoes of COMBINACOES) {
      for (const problema of PROBLEMAS) {
        assert.equal(
          aplicarProtecoes(problema, protecoes).rotulo,
          esperado(problema, protecoes),
          `${problema} com ${JSON.stringify(protecoes)}`,
        );
      }
    }
  });

  it("liga o rótulo ao resultado da célula", () => {
    const fins = { Falha: "caiu", Ajuda: "parcial", Resolve: "resistiu" };
    for (const protecoes of COMBINACOES) {
      for (const problema of PROBLEMAS) {
        const { fim, rotulo } = aplicarProtecoes(problema, protecoes);
        assert.equal(fim, fins[rotulo]);
      }
    }
  });

  it("diz o que acontece com cada proteção que muda o problema", () => {
    /** @type {[import("../public/js/logica/protecoes.js").Problema, Protecoes, string][]} */
    const casos = [
      ["virus", { atualizar: true }, "O vírus tem menos chance de entrar"],
      ["virus", { duas: true }, "As senhas vazam, mas as contas pedem mais um passo"],
      [
        "virus",
        { atualizar: true, duas: true },
        "Menos chance de entrar, e as contas pedem mais um passo",
      ],
      ["phishing", { duas: true }, "A senha vaza, mas o banco pede mais um passo"],
      ["phishing", { endereco: true }, "O gerenciador não preenche no endereço errado"],
      ["phishing", { endereco: true, duas: true }, "O gerenciador não preenche no endereço errado"],
      ["esquecida", { papel: true }, "A Dora lê o papel e abre o cofre"],
    ];
    for (const [problema, protecoes, texto] of casos) {
      const quais = `${problema} com ${JSON.stringify(protecoes)}`;
      assert.equal(aplicarProtecoes(problema, protecoes).texto, texto, quais);
    }
  });

  it("não deixa a senha mais longa mudar nenhum problema", () => {
    for (const protecoes of COMBINACOES.filter((p) => !p.longa)) {
      for (const problema of PROBLEMAS) {
        assert.deepEqual(
          aplicarProtecoes(problema, { ...protecoes, longa: true }),
          aplicarProtecoes(problema, protecoes),
        );
      }
    }
  });

  it("nunca resolve o vírus, nem com todas as proteções", () => {
    const todas = /** @type {Protecoes} */ (COMBINACOES.at(-1));
    assert.ok(PROTECOES.every((nome) => todas[nome]));
    assert.equal(aplicarProtecoes("virus", todas).rotulo, "Ajuda");
  });

  it("sem proteção, falha nos três, como a coluna do cofre forte sozinho", () => {
    assert.deepEqual(
      PROBLEMAS.map((problema) => aplicarProtecoes(problema, {})),
      [
        { fim: "caiu", rotulo: "Falha", texto: "Vazam todas as senhas" },
        { fim: "caiu", rotulo: "Falha", texto: "Vaza a senha do banco" },
        { fim: "caiu", rotulo: "Falha", texto: "Perde todas as contas" },
      ],
    );
  });
});

describe("avaliarProtecoes", () => {
  it("conta os resolvidos de cada combinação", () => {
    for (const protecoes of COMBINACOES) {
      const resolvidos = PROBLEMAS.filter(
        (problema) => esperado(problema, protecoes) === "Resolve",
      ).length;
      assert.equal(avaliarProtecoes(protecoes).resolvidos, resolvidos);
    }
  });

  it("devolve o mesmo efeito de cada problema que aplicarProtecoes", () => {
    for (const protecoes of COMBINACOES) {
      const { efeitos } = avaliarProtecoes(protecoes);
      for (const problema of PROBLEMAS) {
        assert.deepEqual(efeitos[problema], aplicarProtecoes(problema, protecoes));
      }
    }
  });

  it("sem proteção, diz que o cofre forte sozinho não evita nenhum", () => {
    assert.deepEqual(
      avaliarProtecoes({}),
      avaliarProtecoes(/** @type {Protecoes} */ (COMBINACOES[0])),
    );
    assert.equal(
      avaliarProtecoes({}).status,
      "Sem mudar nada em volta, o cofre forte não evita nenhum dos três. Marque uma opção e repita.",
    );
  });

  it("só com a senha mais longa, nada se resolve e o status diz por quê", () => {
    const { resolvidos, status } = avaliarProtecoes({ longa: true });
    assert.equal(resolvidos, 0);
    assert.equal(
      status,
      "Nenhum dos três problemas foi resolvido. Veja cada um na tabela abaixo. A senha mais longa não mudou nada aqui: ela protege contra quem copia o arquivo, como no nível 3.",
    );
  });

  it("conta os problemas que diminuíram, no singular e no plural", () => {
    assert.equal(
      avaliarProtecoes({ atualizar: true }).status,
      "Nenhum dos três problemas foi resolvido, e um ficou menor. Veja cada um na tabela abaixo.",
    );
    assert.equal(
      avaliarProtecoes({ duas: true }).status,
      "Nenhum dos três problemas foi resolvido, e dois ficaram menores. Veja cada um na tabela abaixo.",
    );
    assert.equal(
      avaliarProtecoes({ papel: true }).status,
      "Um dos três problemas foi resolvido. Veja cada um na tabela abaixo.",
    );
  });

  it("com os três resolvidos ou menores, avisa que o vírus só diminui", () => {
    const { resolvidos, status } = avaliarProtecoes({
      atualizar: true,
      endereco: true,
      papel: true,
    });
    assert.equal(resolvidos, 2);
    assert.equal(
      status,
      "Dois dos três problemas foram resolvidos, e um ficou menor. Veja cada um na tabela abaixo. O vírus só diminui: num computador infectado, nenhum cofre é garantia.",
    );
  });

  it("com a senha mais longa marcada, o aviso dela vem no lugar do aviso do vírus", () => {
    // Controle do teste acima: as mesmas proteções, mais a senha longa, trocam o aviso.
    const { status } = avaliarProtecoes({
      longa: true,
      atualizar: true,
      endereco: true,
      papel: true,
    });
    assert.match(status, /A senha mais longa não mudou nada aqui/);
    assert.doesNotMatch(status, /O vírus só diminui/);
  });
});
