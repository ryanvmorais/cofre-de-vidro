/**
 * @file Testes de `public/js/logica/perguntas.js`: o guia do gerenciador (spec 002, RF-12).
 *
 * As 4096 misturas de "sim", "não", "não sei" e sem resposta nas seis perguntas passam pela
 * avaliação e são comparadas com o que o RF-12 pede, contado aqui de outro jeito: as fichas, o
 * visor, a contagem e as partes do status. Os textos completos são conferidos nos casos que a
 * página mostra.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PERGUNTAS, STATUS_INICIAL, avaliarRespostas } from "../public/js/logica/perguntas.js";

/** @typedef {import("../public/js/logica/perguntas.js").Resposta} Resposta */
/** @typedef {import("../public/js/logica/perguntas.js").Respostas} Respostas */

// As quatro respostas possíveis de cada pergunta.
/** @type {readonly Resposta[]} */
const OPCOES = ["sim", "nao", "naosei", null];

// As 4096 misturas: cada pergunta pega uma das quatro respostas pelos dígitos em base 4.
/** @type {Respostas[]} */
const MISTURAS = Array.from({ length: 4 ** 6 }, (_, n) =>
  Object.fromEntries(PERGUNTAS.map((p, k) => [p, OPCOES[Math.floor(n / 4 ** k) % 4] ?? null])),
);

/**
 * Conta quantas perguntas têm uma resposta.
 *
 * @param {Respostas} respostas As respostas.
 * @param {Resposta} valor A resposta procurada.
 * @returns {number} Quantas perguntas a têm.
 */
const contar = (respostas, valor) => Object.values(respostas).filter((r) => r === valor).length;

describe("PERGUNTAS", () => {
  it("são as seis do RF-12, na ordem do formulário", () => {
    assert.deepEqual(PERGUNTAS, ["auditoria", "zero", "endereco", "duas", "recuperar", "exportar"]);
  });
});

describe("avaliarRespostas: fichas, visor e contagem", () => {
  it("dá a cada ficha a resposta da pergunta, ou vazio sem resposta", () => {
    for (const respostas of MISTURAS) {
      const { fichas } = avaliarRespostas(respostas);
      for (const p of PERGUNTAS) {
        assert.equal(fichas[p], respostas[p] ?? "vazio", JSON.stringify(respostas));
      }
    }
  });

  it("conta os sim e as respondidas, no visor e na contagem", () => {
    for (const respostas of MISTURAS) {
      const sins = contar(respostas, "sim");
      const respondidas = 6 - contar(respostas, null);
      const avaliacao = avaliarRespostas(respostas);
      const quais = JSON.stringify(respostas);
      assert.equal(avaliacao.sins, sins, quais);
      assert.equal(avaliacao.respondidas, respondidas, quais);
      assert.equal(avaliacao.visor, respondidas ? `${sins} de 6` : "?", quais);
      assert.equal(avaliacao.contagem, `${respondidas} de 6 respondidas`, quais);
    }
  });

  it("trata a pergunta sem chave como a que tem null", () => {
    /** @type {Respostas} */
    const comNull = {
      auditoria: "sim",
      zero: null,
      endereco: null,
      duas: null,
      recuperar: null,
      exportar: null,
    };
    assert.deepEqual(avaliarRespostas({ auditoria: "sim" }), avaliarRespostas(comNull));
    assert.equal(avaliarRespostas({}).visor, "?");
  });
});

describe("avaliarRespostas: as partes do status", () => {
  it("cita os não, os não sei e as que faltam só quando existem, nessa ordem", () => {
    for (const respostas of MISTURAS) {
      const { status } = avaliarRespostas(respostas);
      const naos = contar(respostas, "nao");
      const duvidas = contar(respostas, "naosei");
      // Sem nenhuma resposta, o status é o convite do início, e não a conta das que faltam.
      const nenhuma = contar(respostas, null) === 6;
      const faltam = nenhuma ? 0 : contar(respostas, null);
      assert.equal(status === STATUS_INICIAL, nenhuma, `${JSON.stringify(respostas)}: ${status}`);
      const quais = `${JSON.stringify(respostas)}: ${status}`;
      const posicoes = [
        naos ? status.indexOf("Vale procurar outro gerenciador.") : -1,
        duvidas ? status.indexOf("Antes de decidir, descubra:") : -1,
        faltam ? status.search(/Faltam? \d perguntas?\./) : -1,
      ];
      assert.equal(status.includes("Vale procurar outro gerenciador."), naos > 0, quais);
      assert.equal(status.includes("Antes de decidir, descubra:"), duvidas > 0, quais);
      assert.equal(/Faltam? \d perguntas?\./.test(status), faltam > 0, quais);
      assert.equal(
        status.includes("Passa nos seis pontos."),
        contar(respostas, "sim") === 6,
        quais,
      );
      const presentes = posicoes.filter((pos) => pos !== -1);
      assert.deepEqual(
        presentes,
        [...presentes].sort((a, b) => a - b),
        quais,
      );
    }
  });
});

describe("avaliarRespostas: os textos completos", () => {
  it("sem resposta, volta ao convite do início", () => {
    assert.equal(
      avaliarRespostas({}).status,
      "Responda às seis perguntas. O visor do cofre conta os sins.",
    );
    assert.equal(STATUS_INICIAL, "Responda às seis perguntas. O visor do cofre conta os sins.");
  });

  it("com uma resposta sim, diz que faltam cinco", () => {
    assert.equal(avaliarRespostas({ auditoria: "sim" }).status, "Faltam 5 perguntas.");
  });

  it("com cinco sim e uma sem resposta, diz que falta uma", () => {
    /** @type {Respostas} */
    const respostas = {
      auditoria: "sim",
      zero: "sim",
      endereco: "sim",
      duas: "sim",
      recuperar: "sim",
    };
    assert.equal(avaliarRespostas(respostas).status, "Falta 1 pergunta.");
  });

  it("com os seis sim, aponta os passos para mudar", () => {
    /** @type {Respostas} */
    const respostas = Object.fromEntries(PERGUNTAS.map((p) => [p, "sim"]));
    const avaliacao = avaliarRespostas(respostas);
    assert.equal(
      avaliacao.status,
      "Passa nos seis pontos. Agora siga os passos abaixo para mudar sem perder nada.",
    );
    assert.equal(avaliacao.visor, "6 de 6");
  });

  it("com um não, cita o ponto pela pergunta", () => {
    /** @type {Respostas} */
    const respostas = { ...Object.fromEntries(PERGUNTAS.map((p) => [p, "sim"])), exportar: "nao" };
    assert.equal(
      avaliarRespostas(respostas).status,
      "Falta 1 ponto: deixa exportar tudo. Vale procurar outro gerenciador.",
    );
  });

  it("com três não sei, junta a lista com vírgula e um e", () => {
    /** @type {Respostas} */
    const respostas = { auditoria: "naosei", zero: "naosei", endereco: "naosei", duas: "sim" };
    assert.equal(
      avaliarRespostas(respostas).status,
      "Antes de decidir, descubra: passou por auditoria de fora, nem a empresa consegue ler o seu cofre e só preenche no endereço certo. A seção abaixo diz onde procurar. Faltam 2 perguntas.",
    );
  });

  it("com quatro sim, um não sei e um não, junta o ponto que falta e o que descobrir", () => {
    /** @type {Respostas} */
    const respostas = {
      auditoria: "sim",
      zero: "sim",
      endereco: "sim",
      duas: "sim",
      recuperar: "naosei",
      exportar: "nao",
    };
    const avaliacao = avaliarRespostas(respostas);
    assert.equal(
      avaliacao.status,
      "Falta 1 ponto: deixa exportar tudo. Vale procurar outro gerenciador. Antes de decidir, descubra: tem um plano para a senha mestra esquecida. A seção abaixo diz onde procurar.",
    );
    assert.equal(avaliacao.visor, "4 de 6");
  });

  it("com dois não e o resto sem resposta, conta os pontos e as perguntas", () => {
    /** @type {Respostas} */
    const respostas = { duas: "nao", endereco: "nao" };
    assert.equal(
      avaliarRespostas(respostas).status,
      "Faltam 2 pontos: só preenche no endereço certo e aceita verificação em duas etapas. Vale procurar outro gerenciador. Faltam 4 perguntas.",
    );
  });
});
