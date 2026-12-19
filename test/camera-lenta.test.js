/**
 * @file Testes da câmera lenta dos níveis (`public/js/paginas/nivel.js`, spec 002, RF-07).
 *
 * O relógio, o quadro e a espera são falsos: cada quadro anda o tempo que o teste manda, sem
 * espera real. O meio da câmera avança pelo relógio; contado em quadros, um navegador que desenha
 * devagar levava o dobro ou o triplo do tempo.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cameraLenta } from "../public/js/paginas/nivel.js";

// O palpite da Dora (o 237º, de índice 236) e o fim da lista completa do nível 3.
const DORA = 236;
const LISTA_COMPLETA = 1999;

/**
 * Roda a câmera lenta num relógio falso e anota cada passo.
 *
 * @param {number} fim O último passo.
 * @param {number} msPorQuadro Quanto cada quadro demora.
 * @param {(passo: number, sinal: { vale: boolean, pular: boolean }) => void} [aoMostrar] O que
 *   fazer em cada passo, como pedir para pular.
 * @returns {Promise<{ passos: number[], ms: number }>} Os passos mostrados e a duração.
 */
const rodar = async (fim, msPorQuadro, aoMostrar = () => {}) => {
  let ms = 0;
  /** @type {number[]} */
  const passos = [];
  const sinal = { vale: true, pular: false };
  await cameraLenta(
    fim,
    (passo) => {
      passos.push(passo);
      aoMostrar(passo, sinal);
    },
    sinal,
    {
      agora: () => ms,
      quadro: async () => {
        ms += msPorQuadro;
      },
      pausar: async (tempo) => {
        ms += tempo;
      },
    },
  );
  return { passos, ms };
};

describe("cameraLenta", () => {
  it("mostra os 8 primeiros e os 5 últimos passos um a um, e o meio em saltos iguais", async () => {
    const { passos } = await rodar(DORA, 1000 / 60);
    assert.deepEqual(passos.slice(0, 11), [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12]);
    assert.deepEqual(passos.slice(-7), [230, 232, 233, 234, 235, 236, 236]);
  });

  for (const [nome, fim, limite] of /** @type {const} */ ([
    ["o cofre da Dora", DORA, 5100],
    ["a lista completa", LISTA_COMPLETA, 6600],
  ])) {
    it(`com ${nome}, dura o mesmo num navegador que desenha devagar`, async () => {
      const normal = await rodar(fim, 1000 / 60);
      assert.ok(normal.ms > limite - 500 && normal.ms < limite, `a 60 quadros: ${normal.ms} ms`);
      for (const msPorQuadro of [50, 100, 250, 1000 / 120]) {
        const { passos, ms } = await rodar(fim, msPorQuadro);
        // A diferença é de no máximo o quadro em que o meio termina.
        assert.ok(Math.abs(ms - normal.ms) <= msPorQuadro + 17, `${msPorQuadro} ms: ${ms} ms`);
        assert.deepEqual(passos.slice(0, 8), [0, 1, 2, 3, 4, 5, 6, 7]);
        assert.deepEqual(passos.slice(-6), [fim - 4, fim - 3, fim - 2, fim - 1, fim, fim]);
        assert.deepEqual(
          passos,
          passos.toSorted((a, b) => a - b),
        );
      }
    });
  }

  it("numa lista curta, sem meio, mostra cada passo", async () => {
    assert.deepEqual((await rodar(3, 100)).passos, [0, 1, 2, 3, 3]);
  });

  it("ao pular, no começo ou no meio, vai direto ao último passo", async () => {
    for (const parada of [3, 100]) {
      const { passos } = await rodar(DORA, 1000 / 60, (passo, sinal) => {
        if (passo >= parada) sinal.pular = true;
      });
      assert.deepEqual(passos.slice(-2), [parada, DORA]);
    }
  });

  it("quando o ataque deixa de valer, para sem mostrar o último passo", async () => {
    const { passos } = await rodar(DORA, 1000 / 60, (passo, sinal) => {
      if (passo >= 100) sinal.vale = false;
    });
    assert.equal(passos.at(-1), 100);
  });
});
