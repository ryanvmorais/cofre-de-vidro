/**
 * @file Testes das regras da hospedagem (spec 003, RF-02 e ADR-3).
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { enderecoDe } from "../scripts/hospedagem.mjs";

describe("enderecoDe", () => {
  it("a página inicial é a raiz", () => {
    assert.equal(enderecoDe("index.html"), "/");
  });

  it("a página perde o .html", () => {
    assert.equal(enderecoDe("nivel-1.html"), "/nivel-1");
    assert.equal(enderecoDe("404.html"), "/404");
  });

  it("a página cujo nome só termina em index não vira a raiz", () => {
    assert.equal(enderecoDe("meu-index.html"), "/meu-index");
  });

  it("a folha de estilo fica com o próprio caminho", () => {
    assert.equal(enderecoDe("css/site.css"), "/css/site.css");
  });

  it("o arquivo sem extensão fica com o próprio caminho", () => {
    assert.equal(enderecoDe("vendor/hash-wasm/LICENSE"), "/vendor/hash-wasm/LICENSE");
  });

  it("o .html no meio do nome não conta", () => {
    assert.equal(enderecoDe("exemplo.html.txt"), "/exemplo.html.txt");
  });
});
