/**
 * @file A página de erro, servida num endereço que não leva a nenhuma página (spec 002, RF-13).
 *
 * O endereço pedido fica dentro de pastas que não existem: só com caminhos a partir da raiz
 * (ADR-10) a página chega com o estilo e as fontes. O "Pular para o conteúdo" é o primeiro
 * elemento do Tab e leva o foco ao conteúdo, como em toda página (RF-01).
 */

// @ts-check

import { expect, test } from "@playwright/test";

// Fundo o bastante para um caminho relativo (`css/site.css`) apontar para uma pasta que não existe.
const ENDERECO_INEXISTENTE = "/um/endereco/que/nao/existe";

test.describe("página de erro", () => {
  test("um endereço inexistente devolve a página de erro, com status 404 e os dois links", async ({
    page,
  }) => {
    const resposta = await page.goto(ENDERECO_INEXISTENTE);
    expect(resposta?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este cofre está vazio");
    const conteudo = page.getByRole("main");
    await expect(conteudo.getByRole("link", { name: "Voltar ao início" })).toHaveAttribute(
      "href",
      "/",
    );
    await expect(conteudo.getByRole("link", { name: "Ir para o nível 1" })).toHaveAttribute(
      "href",
      "/nivel-1.html",
    );
  });

  test("chega com o estilo e as duas fontes do site, mesmo dentro de pastas que não existem", async ({
    page,
  }) => {
    await page.goto(ENDERECO_INEXISTENTE);
    const carregado = await page.evaluate(async () => {
      await document.fonts.ready;
      // Os dados (o visor do cofre) usam a Martian Mono; o texto, a Familjen Grotesk.
      return {
        texto: document.fonts.check('16px "Familjen Grotesk"'),
        dado: document.fonts.check('16px "Martian Mono"'),
        carregadas: [...document.fonts]
          .filter((f) => f.status === "loaded")
          .map((f) => f.family.replaceAll('"', "")),
        sala: getComputedStyle(/** @type {Element} */ (document.querySelector(".sala")))
          .backgroundImage,
      };
    });
    expect(carregado.carregadas.sort()).toEqual(["Familjen Grotesk", "Martian Mono"]);
    expect(carregado.texto && carregado.dado).toBe(true);
    expect(carregado.sala).toContain("gradient");
  });

  test('"Pular para o conteúdo" é o primeiro do Tab e leva o foco ao conteúdo', async ({
    page,
  }) => {
    await page.goto(ENDERECO_INEXISTENTE);
    await page.keyboard.press("Tab");
    const pular = page.getByRole("link", { name: "Pular para o conteúdo" });
    await expect(pular).toBeFocused();
    await expect(pular).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#conteudo$/);
    // Depois do salto, o Tab seguinte cai no primeiro link do conteúdo, não no cabeçalho.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Voltar ao início" })).toBeFocused();
  });
});
