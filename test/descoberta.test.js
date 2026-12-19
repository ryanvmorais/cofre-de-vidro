/**
 * @file Testes da descoberta: o `robots.txt`, o `sitemap.xml` e cada endereço público do site
 * escrito em `public/` (spec 003, RF-12, ADR-2 e ADR-9).
 *
 * A origem do site tem uma fonte só, a rota do `wrangler.json`. Os arquivos de `public/` são
 * servidos como estão e repetem o endereço; estes testes os comparam com ela, e uma rota nova
 * reprova cada lugar que ficou para trás. O `canonical` e o `og:url` de cada página ficam no
 * `test/paginas.test.js`.
 */

// @ts-check

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { enderecoDe, origemPublica } from "../scripts/hospedagem.mjs";

// ---------------------------------------------------------------------------
// ARQUIVOS E CONTRATO
// ---------------------------------------------------------------------------

// Relativo a este arquivo (e não ao diretório atual), para o teste rodar de qualquer pasta.
const PUBLICO = fileURLToPath(new URL("../public/", import.meta.url));

const ORIGEM = origemPublica(
  JSON.parse(readFileSync(new URL("../wrangler.json", import.meta.url), "utf8")),
);

const ARQUIVOS = readdirSync(PUBLICO, { recursive: true, withFileTypes: true })
  .filter((item) => item.isFile() && item.name !== "_headers")
  .map((item) => relative(PUBLICO, join(item.parentPath, item.name)).replaceAll(sep, "/"));

// As páginas que o buscador deve conhecer: todas, menos a de erro.
const PAGINAS = ARQUIVOS.filter((nome) => nome.endsWith(".html") && nome !== "404.html");

// Os arquivos com texto do projeto: as imagens e as fontes são binárias, e o `vendor/` é cópia.
const TEXTOS = ARQUIVOS.filter(
  (nome) => !/\.(png|woff2)$/.test(nome) && !nome.startsWith("vendor/"),
);

// Um endereço do site, em qualquer domínio e com ou sem esquema: pega também o `http://` e o
// `*.workers.dev`, que não são o endereço público.
const ENDERECO_DO_SITE = /(?:[a-z]+:)?(?:\/\/)?\bcofre-de-vidro\.[a-z][^\s"'<>)]*/gi;

/**
 * Lê um arquivo de `public/`.
 *
 * @param {string} nome O caminho a partir de `public/`.
 * @returns {string} O conteúdo.
 */
const ler = (nome) => readFileSync(join(PUBLICO, nome), "utf8");

/**
 * Acha os endereços do site que não são os de um arquivo de `public/` na origem da rota.
 *
 * @param {string} texto O texto de um arquivo.
 * @returns {string[]} Os endereços errados.
 */
const enderecosErrados = (texto) => {
  const certos = new Set(ARQUIVOS.map((nome) => `${ORIGEM}${enderecoDe(nome)}`));
  return (texto.match(ENDERECO_DO_SITE) ?? []).filter((endereco) => !certos.has(endereco));
};

// ---------------------------------------------------------------------------
// OS TESTES
// ---------------------------------------------------------------------------

describe("robots.txt", () => {
  it("permite todo o site e aponta o mapa, e só", () => {
    // O arquivo inteiro: um `Disallow: /` a mais tiraria o site do buscador.
    assert.equal(ler("robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${ORIGEM}/sitemap.xml\n`);
  });
});

describe("sitemap.xml", () => {
  const linhas = ler("sitemap.xml").split("\n");
  const ITEM = /^ {2}<url><loc>([^<>&]+)<\/loc><\/url>$/;

  it("é um mapa do sitemaps.org, com um endereço por linha e mais nada", () => {
    assert.deepEqual(
      linhas.filter((linha) => !ITEM.test(linha)),
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        "</urlset>",
        "",
      ],
    );
  });

  it("lista cada página de public/ uma vez, menos a de erro", () => {
    assert.ok(PAGINAS.includes("index.html"), `páginas achadas: ${PAGINAS.join(", ")}`);
    assert.deepEqual(
      linhas.flatMap((linha) => ITEM.exec(linha)?.[1] ?? []).sort(),
      PAGINAS.map((nome) => `${ORIGEM}${enderecoDe(nome)}`).sort(),
    );
  });
});

describe("endereços do site em public/", () => {
  it("todo endereço é o de um arquivo que existe, na origem da rota", () => {
    assert.deepEqual(
      TEXTOS.flatMap((nome) => enderecosErrados(ler(nome)).map((achado) => `${nome}: ${achado}`)),
      [],
    );
  });

  it("acha o endereço em toda página, no robots.txt e no mapa", () => {
    // Sem isso, um padrão que não acha nada passaria no teste acima.
    assert.deepEqual(
      TEXTOS.filter((nome) => ler(nome).match(ENDERECO_DO_SITE)).sort(),
      [...PAGINAS, "404.html", "robots.txt", "sitemap.xml"].sort(),
    );
  });

  it("acusa outro domínio, o http://, o endereço sem esquema, o .html e o que não existe", () => {
    const dominio = ORIGEM.replace("https://", "");
    const errados = [
      "https://cofre-de-vidro.exemplo.workers.dev/",
      `http://${dominio}/nivel-1`,
      `//${dominio}/nivel-1`,
      `${dominio}/nivel-1`,
      `${ORIGEM}/nivel-1.html`,
      `${ORIGEM}/nao-existe`,
    ];
    const certos = `<a href="${ORIGEM}/"> "${ORIGEM}/nivel-1" ${ORIGEM}/social.png`;
    assert.deepEqual(enderecosErrados(`${certos}\n${errados.join("\n")}`), errados);
  });
});
