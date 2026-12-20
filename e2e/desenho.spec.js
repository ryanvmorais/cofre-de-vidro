/**
 * @file O desenho que vale em mais de uma página (spec 002, "Desenho"): o alto contraste, a quebra
 * do texto corrido e o sublinhado dos controles sob o mouse.
 *
 * O que é de uma página só fica no spec dela; o que é de toda página e não é desenho (CSP, rede,
 * axe, foco), no `e2e/geral.spec.js`.
 */

// @ts-check

import { readdirSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { enderecoDe } from "../scripts/hospedagem.mjs";

/** @typedef {import("@playwright/test").Page} Page */

// ---------------------------------------------------------------------------
// DADOS
// ---------------------------------------------------------------------------

// Toda página de public/, com o endereço que o servidor usa para ela.
const PAGINAS = readdirSync(new URL("../public/", import.meta.url))
  .filter((nome) => nome.endsWith(".html"))
  .map(enderecoDe);

// As páginas com a sala do cofre, que têm chão. A de licenças só tem o título.
const COM_CHAO = PAGINAS.filter((caminho) => caminho !== "/licencas");

// As páginas que trazem "e-mail" ou "AES-GCM" no texto corrido.
const COM_PALAVRA_INTEIRA = ["/gerenciador", "/nivel-3", "/nivel-4"];

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

/**
 * Procura, em cada largura, "e-mail" e "AES-GCM" partidos entre duas linhas do texto corrido.
 *
 * @param {Page} page A página, já aberta.
 * @param {number[]} larguras As larguras da janela, em px.
 * @returns {Promise<{ achadas: number, partidas: string[] }>} Quantas palavras há e quais se
 *   partiram, com a largura.
 */
const procurarPartidas = async (page, larguras) => {
  let achadas = 0;
  /** @type {string[]} */
  const partidas = [];
  for (const width of larguras) {
    await page.setViewportSize({ width, height: 900 });
    const linhas = await page.evaluate(() => {
      /** @type {[string, number][]} */
      const palavras = [];
      for (const p of document.querySelectorAll("main p")) {
        const textos = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
        while (textos.nextNode()) {
          const no = textos.currentNode;
          for (const { 0: palavra, index } of (no.textContent ?? "").matchAll(/e-mail|AES-GCM/g)) {
            const trecho = document.createRange();
            trecho.setStart(no, index);
            trecho.setEnd(no, index + palavra.length);
            const alturas = [...trecho.getClientRects()].map((r) => Math.round(r.y));
            if (alturas.length > 0) palavras.push([palavra, new Set(alturas).size]);
          }
        }
      }
      return palavras;
    });
    achadas = Math.max(achadas, linhas.length);
    for (const [palavra, n] of linhas) if (n > 1) partidas.push(`${palavra} a ${width} px`);
  }
  return { achadas, partidas };
};

// ---------------------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------------------

test.describe("alto contraste", () => {
  // O Playwright não emula o forced-colors no WebKit, que não tem esse modo.
  test.skip(({ browserName }) => browserName === "webkit", "o WebKit não tem forced-colors");

  for (const caminho of COM_CHAO) {
    test(`em ${caminho}, a borda do chão some no fundo, e não corta o que está na frente`, async ({
      page,
    }) => {
      const cores = () =>
        page.evaluate(() => {
          const chao = document.querySelector(".chao");
          if (!chao) throw new Error("a página não tem chão");
          return {
            borda: getComputedStyle(chao).borderTopColor,
            fundo: getComputedStyle(document.body).backgroundColor,
          };
        });
      await page.goto(caminho);
      // Controle: fora do alto contraste, a borda tem cor própria.
      const normais = await cores();
      expect(normais.borda).not.toBe(normais.fundo);

      await page.emulateMedia({ forcedColors: "active" });
      const forcadas = await cores();
      expect(forcadas.borda).toBe(forcadas.fundo);
    });
  }
});

test.describe("quebra do texto corrido", () => {
  test("o parágrafo, o item e a definição não terminam com uma palavra sozinha", async ({
    page,
  }) => {
    await page.goto("/");
    test.skip(
      !(await page.evaluate(() => CSS.supports("text-wrap", "pretty"))),
      "o navegador não conhece o text-wrap: pretty",
    );
    // Estreita cada bloco até a quebra comum deixar a última palavra sozinha, o que é o controle, e
    // aí mede com a quebra do site.
    const sozinhas = await page.evaluate(async () => {
      await document.fonts.ready;
      const caixa = document.createElement("div");
      document.querySelector("main")?.append(caixa);
      /** @type {Record<string, { comum: boolean, site: boolean }>} */
      const resultado = {};
      for (const tag of ["p", "li", "dd"]) {
        const bloco = document.createElement(tag);
        const fim = document.createElement("span");
        fim.textContent = "guardada.";
        bloco.append("O papel embaralhado não diz nada a quem não tem a senha que foi ", fim);
        caixa.replaceChildren(bloco);
        const ultimaSozinha = () => {
          const antes = document.createRange();
          antes.selectNodeContents(/** @type {Text} */ (bloco.firstChild));
          const linha = Math.max(...[...antes.getClientRects()].map((r) => r.bottom));
          return fim.getBoundingClientRect().top >= linha - 4;
        };
        bloco.style.textWrap = "wrap";
        let largura = 420;
        while (largura > 200 && !ultimaSozinha()) {
          largura -= 2;
          bloco.style.width = `${largura}px`;
        }
        const comum = ultimaSozinha();
        bloco.style.removeProperty("text-wrap");
        resultado[tag] = { comum, site: ultimaSozinha() };
      }
      return resultado;
    });
    const esperado = { comum: true, site: false };
    expect(sozinhas).toEqual({ p: esperado, li: esperado, dd: esperado });
  });

  for (const caminho of PAGINAS) {
    test(`em ${caminho}, "e-mail" e "AES-GCM" não se partem no hífen`, async ({ page }) => {
      await page.goto(caminho);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const larguras = Array.from({ length: 99 }, (_, i) => 320 + i * 10);
      const { achadas, partidas } = await procurarPartidas(page, larguras);
      expect(partidas).toEqual([]);
      expect(achadas > 0).toBe(COM_PALAVRA_INTEIRA.includes(caminho));
    });
  }

  for (const modo of /** @type {const} */ (["AES-CTR", "AES-GCM"])) {
    test(`no resultado da adulteração com ${modo}, "AES-GCM" não se parte no hífen`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/nivel-4");
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.getByRole("button", { name: "2. Adulterar" }).click();
      await page.locator(`[name="modo"][value="${modo}"]`).check();
      await expect(page.locator("#bytes button").first()).toHaveText(/^[0-9a-f]{2}$/);
      await page.locator("#bytes button").first().click();
      await page.getByRole("button", { name: "Deixar a Dora abrir" }).click();
      const status = page.locator("#status");
      await expect(status).toContainText("AES-GCM");
      const larguras = Array.from({ length: 99 }, (_, i) => 320 + i * 10);
      expect((await procurarPartidas(page, larguras)).partidas).toEqual([]);

      // Controle: a mesma mensagem, sem a classe e com a quebra comum, se parte.
      await status.evaluate((el) => {
        el.replaceChildren(el.textContent ?? "");
        el.style.textWrap = "wrap";
      });
      const estreitas = Array.from({ length: 57 }, (_, i) => 320 + i * 5);
      const { partidas } = await procurarPartidas(page, estreitas);
      expect(partidas).toContainEqual(expect.stringContaining("AES-GCM"));
    });
  }

  test("sem a classe que as segura, as duas palavras se partem", async ({ page }) => {
    for (const [caminho, palavra] of /** @type {const} */ ([
      ["/gerenciador", "e-mail"],
      ["/nivel-4", "AES-GCM"],
    ])) {
      await page.goto(caminho);
      await page.evaluate(() => {
        for (const el of document.querySelectorAll(".inteira")) {
          el.classList.remove("inteira");
          // Com a quebra comum: o "pretty" do WebKit já evita partir a palavra nestas larguras.
          const p = el.closest("p");
          if (p) p.style.textWrap = "wrap";
        }
        return document.fonts.ready.then(() => true);
      });
      const larguras = Array.from({ length: 13 }, (_, i) => 380 + i * 5);
      const { partidas } = await procurarPartidas(page, larguras);
      expect(partidas).toContainEqual(expect.stringContaining(palavra));
    }
  });
});

test.describe("controles sob o mouse", () => {
  // Um controle de cada grupo, ainda não escolhido, e a etapa em que ele aparece.
  for (const { grupo, caminho, seletor, etapa } of [
    { grupo: "a etapa", caminho: "/nivel-4", seletor: '.etapas [value="adulterar"]' },
    { grupo: "a opção do nível", caminho: "/nivel-4", seletor: ".opcao:has([value='caio'])" },
    { grupo: "o byte", caminho: "/nivel-4", seletor: '#bytes [value="2"]', etapa: "2. Adulterar" },
    { grupo: "a palavra", caminho: "/nivel-2", seletor: '.escolher [value="Mar"]' },
    { grupo: "o Testar da tabela", caminho: "/nivel-3", seletor: ".testar" },
    { grupo: "a resposta do guia", caminho: "/gerenciador", seletor: "#pontos .opcao" },
  ]) {
    test(`${grupo} ganha o sublinhado do botão de ação`, async ({ page }) => {
      await page.goto(caminho);
      if (etapa) await page.getByRole("button", { name: etapa }).click();
      const controle = page.locator(seletor).first();
      await page.mouse.move(0, 0);
      await expect(controle).toHaveCSS("text-decoration-line", "none");
      await controle.hover();
      await expect(controle).toHaveCSS("text-decoration-line", "underline");
      await expect(controle).toHaveCSS("text-underline-offset", "4px");
    });
  }

  test("numa tela de toque, o toque não deixa o sublinhado preso", async ({
    browser,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "só o Chromium emula a tela sem mouse");
    const contexto = await browser.newContext({
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    const page = await contexto.newPage();
    await page.goto("/nivel-4");
    expect(await page.evaluate(() => matchMedia("(hover: none)").matches)).toBe(true);
    const opcao = page.locator(".opcao", { hasText: "O do Caio" });
    await opcao.tap();
    await expect(opcao.getByRole("radio")).toBeChecked();
    expect(await opcao.evaluate((el) => el.matches(":hover"))).toBe(true);
    await expect(opcao).toHaveCSS("text-decoration-line", "none");
    await contexto.close();
  });
});
