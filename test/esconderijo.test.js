/**
 * @file Testes de `public/js/logica/esconderijo.js`: a pilha e a busca do nível 1
 * (spec 002, RF-05).
 *
 * A busca acha o arquivo das contas com qualquer combinação de disfarces, porque lê o conteúdo.
 * O controle positivo da busca é uma pilha sem a palavra "senha": ali ela não acha nada. O sorteio
 * e o relógio são injetados (ADR-9), e nenhum teste espera tempo de verdade.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CONTAS_DA_DORA } from "../public/js/dados/arquivos.js";
import {
  MULTIDAO,
  PASTA_FUNDA,
  POUCOS,
  buscarSenha,
  montarPilha,
  relatarBusca,
} from "../public/js/logica/esconderijo.js";

/**
 * Um relógio falso que anda um passo fixo a cada leitura.
 *
 * @param {number} passo Quantos milissegundos andam a cada leitura.
 * @returns {() => number} O relógio.
 */
const relogio = (passo) => {
  let t = 1000;
  return () => (t += passo);
};

// As 16 combinações dos quatro disfarces, da nenhuma à todas.
const COMBINACOES = Array.from({ length: 16 }, (_, bits) => ({
  nome: Boolean(bits & 1),
  pastas: Boolean(bits & 2),
  oculto: Boolean(bits & 4),
  multidao: Boolean(bits & 8),
}));

describe("montarPilha", () => {
  it("tem 40 arquivos sem a multidão e 5.000 com ela", () => {
    assert.equal(montarPilha({}, () => 0).length, POUCOS);
    assert.equal(montarPilha({ multidao: true }, () => 0).length, MULTIDAO);
  });

  it("põe o arquivo das contas entre 55% e 95% da pilha, pelo sorteio", () => {
    const posicao = (/** @type {number} */ sorteio) =>
      montarPilha({}, () => sorteio).findIndex((a) => a.texto.includes("senha"));
    assert.equal(posicao(0), 22);
    assert.equal(posicao(0.5), 30);
    assert.equal(posicao(0.999), 37);
  });

  it("aplica cada disfarce só ao arquivo das contas", () => {
    const pilha = montarPilha({ nome: true, pastas: true, oculto: true }, () => 0);
    const alvo = pilha[22];
    assert.deepEqual(
      { nome: alvo?.nome, pasta: alvo?.pasta, oculto: alvo?.oculto },
      { nome: "bolo.txt", pasta: PASTA_FUNDA, oculto: true },
    );
    assert.equal(PASTA_FUNDA.split("/").length, 10);
    const outros = pilha.filter((a) => a !== alvo);
    assert.ok(outros.every((a) => a.pasta === "" && !a.oculto && a.nome.startsWith("nota-")));
  });

  it("guarda no arquivo das contas cada senha da Dora em texto puro", () => {
    const alvo = montarPilha({}, () => 0)[22];
    for (const [, , senha] of CONTAS_DA_DORA) assert.ok(alvo?.texto.includes(senha), senha);
  });
});

describe("buscarSenha", () => {
  for (const escolhas of COMBINACOES) {
    it(`acha o arquivo das contas com ${JSON.stringify(escolhas)}`, () => {
      const pilha = montarPilha(escolhas, () => 0.5);
      const { posicao } = buscarSenha(pilha, relogio(1));
      assert.ok(pilha[posicao]?.texto.includes("Lua-cheia-47"));
    });
  }

  it("não acha nada numa pilha sem a palavra (controle positivo)", () => {
    const pilha = montarPilha({ multidao: true }, () => 0).filter(
      (a) => !a.texto.includes("senha"),
    );
    assert.equal(buscarSenha(pilha, relogio(1)).posicao, -1);
  });

  it("mede o tempo pelo relógio recebido, lido antes e depois da busca", () => {
    assert.equal(
      buscarSenha(
        montarPilha({}, () => 0),
        relogio(0.25),
      ).ms,
      0.25,
    );
  });
});

describe("relatarBusca", () => {
  it("diz que nada foi escondido sem nenhum disfarce", () => {
    assert.equal(
      relatarBusca({}),
      "Você ainda não escondeu nada. Marque uma opção e tente de novo.",
    );
  });

  it("concorda com o único disfarce marcado", () => {
    assert.equal(
      relatarBusca({ nome: true }),
      "A busca lê o conteúdo, então o nome novo não segurou nada: esconder não é trancar.",
    );
    assert.equal(
      relatarBusca({ oculto: true }),
      "A busca lê o conteúdo, então a marca de oculto não segurou nada: esconder não é trancar.",
    );
    assert.equal(
      relatarBusca({ pastas: true }),
      "A busca lê o conteúdo, então as dez pastas não seguraram nada: esconder não é trancar.",
    );
    assert.equal(
      relatarBusca({ multidao: true }),
      "A busca lê o conteúdo, então os 5.000 arquivos não seguraram nada: esconder não é trancar.",
    );
  });

  it("junta vários disfarces com vírgula e o último com 'e'", () => {
    assert.equal(
      relatarBusca({ nome: true, pastas: true, oculto: true, multidao: true }),
      "A busca lê o conteúdo, então o nome novo, as dez pastas, a marca de oculto e os 5.000 arquivos não seguraram nada: esconder não é trancar.",
    );
    assert.equal(
      relatarBusca({ nome: true, oculto: true }),
      "A busca lê o conteúdo, então o nome novo e a marca de oculto não seguraram nada: esconder não é trancar.",
    );
  });
});
