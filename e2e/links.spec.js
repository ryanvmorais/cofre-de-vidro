/**
 * @file Os links do site, conferidos num navegador de verdade (spec 002, RF-01; spec 003, RF-02).
 *
 * Todo link interno de toda página (`<a>` e `<link>`, incluída a página de erro) leva a um arquivo
 * que existe, sem passar por redirecionamento, e cada âncora (`#conteudo`, `#niveis`) leva a um
 * elemento com aquele `id` na página de destino. Os links para outra origem ficam de fora: nenhum
 * teste fala com a rede de verdade.
 *
 * Cada nível liga ao seguinte e ao anterior no fim da página: o 5 ao guia do gerenciador e o 1 ao
 * início.
 *
 * O detector de link quebrado tem o controle positivo: uma página de exemplo, servida na mesma
 * origem por `page.route` e nunca gravada em `public/`, com um link para um arquivo que não
 * existe, um com `.html`, que redireciona, e uma âncora sem destino.
 */

// @ts-check

import { readdirSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { enderecoDe } from "../scripts/hospedagem.mjs";

// ---------------------------------------------------------------------------
// AS PÁGINAS
// ---------------------------------------------------------------------------

// Toda página de public/, com o endereço que o servidor usa para ela, mais um endereço que não
// leva a nenhuma: a página de erro chega por ele, como chegará na hospedagem.
const PAGINAS = [
  ...readdirSync(new URL("../public/", import.meta.url))
    .filter((nome) => nome.endsWith(".html"))
    .map(enderecoDe),
  "/um/endereco/que/nao/existe",
];

/**
 * O fim de cada nível: o link para o seguinte e o de volta, com o nome e o destino.
 *
 * @type {{ nivel: number, seguinte: [string, string], anterior: [string, string] }[]}
 */
const SEQUENCIA = [
  {
    nivel: 1,
    seguinte: ["Ir para o nível 2", "/nivel-2"],
    anterior: ["Voltar ao início", "/"],
  },
  {
    nivel: 2,
    seguinte: ["Ir para o nível 3", "/nivel-3"],
    anterior: ["Voltar ao nível 1", "/nivel-1"],
  },
  {
    nivel: 3,
    seguinte: ["Ir para o nível 4", "/nivel-4"],
    anterior: ["Voltar ao nível 2", "/nivel-2"],
  },
  {
    nivel: 4,
    seguinte: ["Ir para o nível 5", "/nivel-5"],
    anterior: ["Voltar ao nível 3", "/nivel-3"],
  },
  {
    nivel: 5,
    seguinte: ["Como escolher um gerenciador", "/gerenciador"],
    anterior: ["Voltar ao início", "/"],
  },
];

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

/**
 * Abre uma página e confere cada link dela para a própria origem: o arquivo de destino responde
 * 200 sem redirecionar, e a âncora, se houver, tem um elemento com aquele `id` no destino.
 *
 * A âncora da própria página (`#conteudo`) é procurada na página aberta: a de erro chega com
 * status 404 de propósito, e pedi-la de novo acusaria um link que funciona. Outro destino é pedido
 * por `page.request`, sem abrir outra página, e a âncora é procurada no HTML que o servidor
 * entrega, porque é nele que o navegador a procura.
 *
 * @param {import("@playwright/test").Page} page A página do teste.
 * @param {string} caminho O endereço a abrir.
 * @returns {Promise<string[]>} Os links quebrados, como `href → motivo`.
 */
const linksQuebrados = async (page, caminho) => {
  await page.goto(caminho);
  const aberta = new URL(page.url());
  aberta.hash = "";
  const hrefs = await page
    .locator("a[href], link[href]")
    .evaluateAll((elementos) => elementos.map((el) => /** @type {HTMLAnchorElement} */ (el).href));
  const ids = new Set(
    await page.locator("[id]").evaluateAll((elementos) => elementos.map((el) => el.id)),
  );

  /** @type {Map<string, string>} O HTML de cada destino já pedido, para não pedir de novo. */
  const destinos = new Map();
  /** @type {string[]} */
  const quebrados = [];
  for (const href of new Set(hrefs)) {
    const endereco = new URL(href);
    if (endereco.origin !== aberta.origin) continue;
    const ancora = decodeURIComponent(endereco.hash.slice(1));
    endereco.hash = "";
    const semAncora = endereco.href;

    if (semAncora === aberta.href) {
      if (ancora && !ids.has(ancora))
        quebrados.push(`${href} → nenhum elemento com id="${ancora}"`);
      continue;
    }
    if (!destinos.has(semAncora)) {
      const resposta = await page.request.get(semAncora, { maxRedirects: 0 });
      if (resposta.status() !== 200) {
        quebrados.push(`${href} → status ${resposta.status()}`);
        continue;
      }
      destinos.set(semAncora, await resposta.text());
    }
    if (ancora && !(destinos.get(semAncora) ?? "").includes(`id="${ancora}"`)) {
      quebrados.push(`${href} → nenhum elemento com id="${ancora}"`);
    }
  }
  return quebrados;
};

// ---------------------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------------------

test.describe("links internos", () => {
  for (const caminho of PAGINAS) {
    test(`todo link interno de ${caminho} leva a um arquivo e a uma âncora que existem`, async ({
      page,
    }) => {
      expect(await linksQuebrados(page, caminho)).toEqual([]);
    });
  }

  test("controle: o detector acusa o que não existe, o que redireciona e a âncora sem destino", async ({
    page,
  }) => {
    await page.route("/exemplo-links.html", (rota) =>
      rota.fulfill({
        contentType: "text/html; charset=utf-8",
        body:
          '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Exemplo</title></head>' +
          '<body><main id="conteudo"><h1>Exemplo</h1>' +
          '<a href="/nivel-1">existe</a>' +
          '<a href="#conteudo">âncora que existe</a>' +
          '<a href="#rodape">âncora sem destino aqui</a>' +
          '<a href="/nivel-6">não existe</a>' +
          '<a href="/nivel-2.html">redireciona</a>' +
          '<a href="/nivel-1#cofre-que-nao-existe">âncora sem destino lá</a>' +
          '<a href="https://outra-origem.exemplo/">outra origem</a>' +
          "</main></body></html>",
      }),
    );

    const quebrados = await linksQuebrados(page, "/exemplo-links.html");
    expect(quebrados.map((q) => q.replace(/^https?:\/\/[^/]+/, ""))).toEqual([
      '/exemplo-links.html#rodape → nenhum elemento com id="rodape"',
      "/nivel-6 → status 404",
      "/nivel-2.html → status 307",
      '/nivel-1#cofre-que-nao-existe → nenhum elemento com id="cofre-que-nao-existe"',
    ]);
  });
});

test.describe("sequência dos níveis", () => {
  for (const { nivel, seguinte, anterior } of SEQUENCIA) {
    test(`o fim do nível ${nivel} liga ao seguinte e ao anterior`, async ({ page }) => {
      await page.goto(`/nivel-${nivel}`);
      const conteudo = page.getByRole("main");
      for (const [nome, destino] of [seguinte, anterior]) {
        await expect(conteudo.getByRole("link", { name: nome, exact: true })).toHaveAttribute(
          "href",
          destino,
        );
      }
      await conteudo.getByRole("link", { name: seguinte[0], exact: true }).click();
      await expect(page).toHaveURL(seguinte[1]);
    });
  }
});
