/**
 * @file Os endereços do site, conferidos por HTTP no servidor local (spec 003, RF-02 e RF-03).
 *
 * Cada página atende sem `.html`, o endereço com `.html` redireciona para o sem, cada outro arquivo
 * atende no próprio caminho, e o resto recebe a página de erro com status 404.
 *
 * Os pedidos saem por `node:http`, com o caminho escrito como está: o navegador e o `fetch`
 * resolvem o `..` e leem `//nome/` como outro servidor antes de pedir, e o caso nem chegaria aqui.
 */

// @ts-check

import { readdirSync, readFileSync } from "node:fs";
import { request } from "node:http";

import { expect, test } from "@playwright/test";

import { enderecoDe } from "../scripts/hospedagem.mjs";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

const PUBLICO = new URL("../public/", import.meta.url);
const PAGINAS = readdirSync(PUBLICO).filter((nome) => nome.endsWith(".html"));

/**
 * Pede um caminho ao servidor, sem seguir redirecionamento.
 *
 * @param {string | undefined} base O endereço do servidor.
 * @param {string} caminho O caminho, mandado como está.
 * @returns {Promise<{ status: number | undefined, tipo: string | undefined,
 *   destino: string | undefined, corpo: Buffer }>} A resposta.
 */
const pedir = (base, caminho) =>
  new Promise((resolver, recusar) => {
    const { hostname, port } = new URL(base ?? "");
    request({ hostname, port, path: caminho }, (resposta) => {
      /** @type {Buffer[]} */
      const partes = [];
      resposta.on("data", (parte) => partes.push(parte));
      resposta.on("error", recusar);
      resposta.on("end", () =>
        resolver({
          status: resposta.statusCode,
          tipo: resposta.headers["content-type"],
          destino: resposta.headers.location,
          corpo: Buffer.concat(partes),
        }),
      );
    })
      .on("error", recusar)
      .end();
  });

/**
 * Lê um arquivo de `public/`.
 *
 * @param {string} nome O caminho a partir de `public/`.
 * @returns {Buffer} Os bytes do arquivo.
 */
const ler = (nome) => readFileSync(new URL(nome, PUBLICO));

// ---------------------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------------------

test.describe("endereço de cada página", () => {
  test("a lista traz a inicial, um nível e a página de erro", () => {
    // Sem isto, uma lista vazia deixaria os laços abaixo sem nenhum teste.
    expect(PAGINAS).toEqual(expect.arrayContaining(["index.html", "nivel-1.html", "404.html"]));
  });

  for (const nome of PAGINAS) {
    const endereco = enderecoDe(nome);

    test(`${endereco} responde 200 com o ${nome}`, async ({ baseURL }) => {
      expect(await pedir(baseURL, endereco)).toEqual({
        status: 200,
        tipo: "text/html; charset=utf-8",
        destino: undefined,
        corpo: ler(nome),
      });
    });

    test(`/${nome} redireciona para ${endereco} e mantém a busca`, async ({ baseURL }) => {
      const seca = await pedir(baseURL, `/${nome}`);
      expect([seca.status, seca.destino]).toEqual([307, endereco]);
      const comBusca = await pedir(baseURL, `/${nome}?origem=aula&n=1`);
      expect([comBusca.status, comBusca.destino]).toEqual([307, `${endereco}?origem=aula&n=1`]);
    });
  }

  test("a busca não muda a página", async ({ baseURL }) => {
    const resposta = await pedir(baseURL, "/nivel-1?origem=aula");
    expect(resposta.status).toBe(200);
    expect(resposta.corpo.equals(ler("nivel-1.html"))).toBe(true);
  });
});

test.describe("endereço dos outros arquivos", () => {
  for (const [nome, tipo] of [
    ["css/site.css", "text/css; charset=utf-8"],
    ["js/argon2-trabalhador.js", "text/javascript; charset=utf-8"],
    ["vendor/hash-wasm/LICENSE", "application/octet-stream"],
  ]) {
    test(`/${nome} responde 200 como ${tipo}`, async ({ baseURL }) => {
      expect(await pedir(baseURL, `/${nome}`)).toEqual({
        status: 200,
        tipo,
        destino: undefined,
        corpo: ler(String(nome)),
      });
    });
  }
});

test.describe("endereço que não existe", () => {
  for (const [caso, caminho] of [
    ["um nome desconhecido", "/nada"],
    ["uma pasta desconhecida", "/a/b/c"],
    ["uma página desconhecida com .html", "/nada.html"],
    ["uma pasta do site", "/css"],
    ["uma página com barra no fim", "/nivel-1/"],
    ["outro servidor no lugar da pasta, com .html", "//exemplo.invalid/nivel-1.html"],
    ["duas barras no começo", "//nivel-1.html"],
    ["um arquivo do repositório, por ..", "/../package.json"],
    ["um arquivo do repositório, por .. codificado", "/%2e%2e/package.json"],
    ["um arquivo do repositório, por .. depois de uma pasta", "/css/../../package.json"],
    ["uma codificação inválida", "/%"],
    ["o arquivo dos cabeçalhos, que a hospedagem lê e não serve", "/_headers"],
  ]) {
    test(`${caso} recebe a página de erro com status 404: ${caminho}`, async ({ baseURL }) => {
      expect(await pedir(baseURL, String(caminho))).toEqual({
        status: 404,
        tipo: "text/html; charset=utf-8",
        destino: undefined,
        corpo: ler("404.html"),
      });
    });
  }
});
