/**
 * @file Testes de `public/js/logica/disfarce.js`: os disfarces, o atacante e os bits do nível 2
 * (spec 002, RF-06).
 *
 * Cada ferramenta é conferida por um valor conhecido e pela volta ao original; cada disfarce, pelos
 * passos e pelo número de tentativas exatos do atacante. O controle positivo do atacante é um
 * texto que nenhuma combinação deixa legível: ali ele desiste. O relógio é injetado (ADR-9).
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { TEXTO_DAS_CONTAS } from "../public/js/dados/arquivos.js";
import {
  DISFARCES,
  MAXIMO_DE_PASSOS,
  REPETICOES,
  codificarBase64,
  codificarHex,
  cortarBits,
  decodificarBase64,
  decodificarHex,
  desfazer,
  inverter,
  medirBase64,
} from "../public/js/logica/disfarce.js";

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

// As senhas da Dora, escritas aqui e não lidas de `public/js/dados/arquivos.js`.
const SENHAS = ["Lua-cheia-47", "cafe.com.bolo", "Meia9furada", "rede&sombra22"];

// Um texto com acento: o Base64 e o hexadecimal partem dos bytes UTF-8, não das letras.
const COM_ACENTO = "Girândola";

describe("as ferramentas", () => {
  it("codifica em Base64 pelos bytes UTF-8", () => {
    assert.equal(codificarBase64("Sol"), "U29s");
    assert.equal(codificarBase64(COM_ACENTO), "R2lyw6JuZG9sYQ==");
  });

  it("desfaz o Base64 de volta ao texto, com acento", () => {
    assert.equal(decodificarBase64("U29s"), "Sol");
    assert.equal(decodificarBase64(codificarBase64(TEXTO_DAS_CONTAS)), TEXTO_DAS_CONTAS);
  });

  it("recusa o que não é Base64 e o Base64 que não dá UTF-8", () => {
    assert.throws(() => decodificarBase64("não é"), { name: "InvalidCharacterError" });
    // "/w==" é o byte 0xff sozinho, que não começa nenhuma letra em UTF-8.
    assert.throws(() => decodificarBase64("/w=="), TypeError);
  });

  it("codifica em hexadecimal, dois dígitos minúsculos por byte", () => {
    assert.equal(codificarHex("Sol"), "536f6c");
    assert.equal(codificarHex(COM_ACENTO), "476972c3a26e646f6c61");
  });

  it("desfaz o hexadecimal e recusa número ímpar de dígitos, maiúscula e letra de fora", () => {
    assert.equal(decodificarHex("476972c3a26e646f6c61"), COM_ACENTO);
    for (const ruim of ["536f6", "536F6C", "536g6c", ""]) {
      assert.throws(() => decodificarHex(ruim), { message: "não é hexadecimal" }, ruim);
    }
  });

  it("inverte letra a letra, e inverter duas vezes devolve o original", () => {
    assert.equal(inverter("Sol"), "loS");
    assert.equal(inverter(COM_ACENTO), "alodnâriG");
    assert.equal(inverter(inverter(TEXTO_DAS_CONTAS)), TEXTO_DAS_CONTAS);
  });
});

describe("os disfarces", () => {
  // Cada disfarce, escrito aqui, com o que ele faz a "Sol".
  const ESPERADOS = {
    b64: "U29s",
    b64b64: "VTI5cw==",
    hex: "536f6c",
    invb64: "bG9T",
  };

  it("são os quatro da etapa Disfarçar, nenhum a mais", () => {
    assert.deepEqual(Object.keys(DISFARCES).sort(), Object.keys(ESPERADOS).sort());
  });

  for (const [nome, esperado] of Object.entries(ESPERADOS)) {
    it(`${nome} transforma "Sol" em "${esperado}"`, () => {
      assert.equal(DISFARCES[/** @type {keyof typeof DISFARCES} */ (nome)]("Sol"), esperado);
    });
  }

  it("nenhum deixa uma senha legível no texto disfarçado", () => {
    for (const disfarce of Object.values(DISFARCES)) {
      const texto = disfarce(TEXTO_DAS_CONTAS);
      for (const senha of SENHAS) assert.ok(!texto.includes(senha), `${senha} em ${texto}`);
    }
    // Controle positivo: no texto das contas, sem disfarce, as quatro aparecem.
    for (const senha of SENHAS) assert.ok(TEXTO_DAS_CONTAS.includes(senha), senha);
  });
});

describe("o atacante", () => {
  // Os passos e as tentativas exatos: a ordem das ferramentas é hexadecimal, Base64, inverter.
  const ATAQUES = [
    { nome: "b64", passos: ["Base64"], tentativas: 2 },
    { nome: "b64b64", passos: ["Base64", "Base64"], tentativas: 5 },
    { nome: "hex", passos: ["hexadecimal"], tentativas: 1 },
    { nome: "invb64", passos: ["Base64", "de trás para a frente"], tentativas: 6 },
  ];

  for (const { nome, passos, tentativas } of ATAQUES) {
    it(`desfaz ${nome} com ${passos.join(", depois ")}, em ${tentativas} tentativa(s)`, () => {
      const texto = DISFARCES[/** @type {keyof typeof DISFARCES} */ (nome)](TEXTO_DAS_CONTAS);
      const feito = desfazer(texto, relogio(1));
      assert.deepEqual(feito.passos, passos);
      assert.equal(feito.tentativas, tentativas);
    });
  }

  it("combina até três passos: Base64 três vezes ainda cai", () => {
    const tres = codificarBase64(codificarBase64(codificarBase64(TEXTO_DAS_CONTAS)));
    assert.deepEqual(desfazer(tres, relogio(1)).passos, ["Base64", "Base64", "Base64"]);
    assert.equal(MAXIMO_DE_PASSOS, 3);
  });

  it("desiste de Base64 quatro vezes, além dos três passos", () => {
    const quatro = codificarBase64(
      codificarBase64(codificarBase64(codificarBase64(TEXTO_DAS_CONTAS))),
    );
    assert.throws(() => desfazer(quatro, relogio(1)), { message: "nenhum disfarce conhecido" });
  });

  it("para no primeiro texto legível, sem tentar o resto", () => {
    // O hexadecimal é a primeira ferramenta: com ele, a tentativa 1 já basta.
    const feito = desfazer(codificarHex(TEXTO_DAS_CONTAS), relogio(1));
    assert.equal(feito.tentativas, 1);
  });

  it("mede o tempo do ataque pelo relógio, lido no começo e no fim", () => {
    assert.equal(desfazer(DISFARCES.b64(TEXTO_DAS_CONTAS), relogio(7)).ms, 7);
  });
});

describe("medirBase64", () => {
  it("divide o tempo medido pelo número de repetições", () => {
    assert.equal(medirBase64(codificarBase64("Sol"), relogio(40), 8), 5);
    assert.equal(REPETICOES, 2000);
  });

  it("desfaz o Base64 de verdade a cada repetição", (t) => {
    const { mock } = t.mock.method(globalThis, "atob");
    medirBase64("U29s", relogio(1), 8);
    assert.deepEqual(
      mock.calls.map((chamada) => chamada.arguments),
      Array.from({ length: 8 }, () => ["U29s"]),
    );
    assert.throws(() => medirBase64("não é", relogio(1), 1), { name: "InvalidCharacterError" });
  });
});

describe("cortarBits", () => {
  // As três palavras da página, com os bits e o Base64 escritos aqui.
  const PALAVRAS = [
    { palavra: "Sol", bits: "010100110110111101101100", saida: "U29s" },
    { palavra: "Mar", bits: "010011010110000101110010", saida: "TWFy" },
    { palavra: "Rio", bits: "010100100110100101101111", saida: "Umlv" },
  ];

  for (const { palavra, bits, saida } of PALAVRAS) {
    it(`corta os 24 bits de ${palavra} de 8 em 8 e de 6 em 6, e dá ${saida}`, () => {
      const cortado = cortarBits(palavra);
      assert.equal(cortado.saida, saida);
      assert.deepEqual(
        cortado.tres.map((p) => [p.letra, p.bits.map((b) => b.valor).join("")]),
        [...palavra].map((letra, k) => [letra, bits.slice(k * 8, k * 8 + 8)]),
      );
      assert.deepEqual(
        cortado.quatro.map((p) => [p.letra, p.bits.map((b) => b.valor).join("")]),
        [...saida].map((letra, k) => [letra, bits.slice(k * 6, k * 6 + 6)]),
      );
    });
  }

  it("marca em cada bit do Base64 a letra da palavra de onde ele veio", () => {
    const origens = cortarBits("Sol").quatro.map((p) => p.bits.map((b) => b.origem).join(""));
    assert.deepEqual(origens, ["000000", "001111", "111122", "222222"]);
  });

  it("recusa palavra que não tem três bytes", () => {
    for (const ruim of ["So", "Sola", "Mãe"]) {
      assert.throws(() => cortarBits(ruim), RangeError, ruim);
    }
  });
});
