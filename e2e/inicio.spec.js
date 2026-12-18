/**
 * @file A página inicial e o menu do cabeçalho (spec 002, RF-01).
 *
 * Abaixo de 900 px, o menu é um painel `popover` aberto pelo botão de três linhas, que vira um X;
 * a partir de 900 px, os itens ficam em linha e o "Níveis" é um suspenso que fecha com Esc, com um
 * clique fora e quando o Tab sai dele (`public/js/paginas/site.js`). O que vale sem JavaScript, em
 * toda página, fica no `e2e/geral.spec.js`.
 */

// @ts-check

import { expect, test } from "@playwright/test";

// ---------------------------------------------------------------------------
// DADOS
// ---------------------------------------------------------------------------

// Os cinco níveis, na ordem do menu e da faixa da página inicial, escritos aqui e não lidos da
// página.
const NIVEIS = [
  { nome: "Texto puro", endereco: "/nivel-1.html" },
  { nome: "Base64", endereco: "/nivel-2.html" },
  { nome: "Senha mestra fraca", endereco: "/nivel-3.html" },
  { nome: "Argon2id", endereco: "/nivel-4.html" },
  { nome: "Computador infectado", endereco: "/nivel-5.html" },
];

// Os traços do botão no fim da animação do X: o de cima desce 8 px e gira 45°, o de baixo sobe 8 px
// e gira -45°, e o do meio some (`site.css`).
const TRACO_DE_CIMA_NO_X = "matrix(0.707107, 0.707107, -0.707107, 0.707107, 0, 8)";
const TRACO_DE_BAIXO_NO_X = "matrix(0.707107, -0.707107, 0.707107, 0.707107, 0, -8)";

// ---------------------------------------------------------------------------
// PÁGINA INICIAL
// ---------------------------------------------------------------------------

test.describe("página inicial", () => {
  test("a faixa leva a cada um dos cinco níveis, na ordem", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Quebre cofres e descubra o que protege uma senha",
    );
    const faixa = page.locator("#niveis").getByRole("listitem");
    await expect(faixa).toHaveCount(NIVEIS.length);
    for (const [i, nivel] of NIVEIS.entries()) {
      const link = faixa.nth(i).getByRole("link");
      await expect(link).toHaveText(`${i + 1}. ${nivel.nome}`);
      await expect(link).toHaveAttribute("href", nivel.endereco);
    }
  });

  test("a marca leva ao início, também a partir de outra página", async ({ page, baseURL }) => {
    await page.goto("/um/endereco/que/nao/existe");
    await page.getByRole("banner").getByRole("link", { name: "Cofre de Vidro" }).click();
    await expect(page).toHaveURL(`${baseURL}/`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Quebre cofres e descubra o que protege uma senha",
    );
  });
});

// ---------------------------------------------------------------------------
// MENU NO CELULAR (ABAIXO DE 900 PX)
// ---------------------------------------------------------------------------

test.describe("menu abaixo de 900 px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("o botão abre o painel com os cinco níveis à vista, e os três traços viram um X", async ({
    page,
  }) => {
    await page.goto("/");
    const botao = page.getByRole("button", { name: "Menu de navegação" });
    const painel = page.locator("#menu");
    const tracos = botao.locator("span");
    // Controle: fechado, o painel some e os traços estão retos.
    await expect(painel).toBeHidden();
    await expect(tracos.nth(0)).toHaveCSS("transform", "none");

    await botao.click();
    await expect(painel).toBeVisible();
    for (const nivel of NIVEIS) {
      await expect(painel.getByRole("link", { name: nivel.nome, exact: true })).toBeVisible();
    }
    await expect(tracos.nth(0)).toHaveCSS("transform", TRACO_DE_CIMA_NO_X);
    await expect(tracos.nth(1)).toHaveCSS("opacity", "0");
    await expect(tracos.nth(2)).toHaveCSS("transform", TRACO_DE_BAIXO_NO_X);
  });

  test("o botão fecha o painel, e o X volta a ser três traços", async ({ page }) => {
    await page.goto("/");
    const botao = page.getByRole("button", { name: "Menu de navegação" });
    const painel = page.locator("#menu");
    await botao.click();
    await expect(painel).toBeVisible();

    await botao.click();
    await expect(painel).toBeHidden();
    await expect(botao.locator("span").nth(0)).toHaveCSS("transform", "none");
    // O "Níveis" fecha junto, para o painel não reabrir com o suspenso aberto no desktop.
    await expect(page.locator("#menu .niveis")).not.toHaveAttribute("open");
  });

  test("ao passar para 900 px, o painel aberto fecha", async ({ page }) => {
    await page.goto("/");
    const painel = page.locator("#menu");
    await page.getByRole("button", { name: "Menu de navegação" }).click();
    await expect(painel).toBeVisible();

    await page.setViewportSize({ width: 1280, height: 844 });
    // A partir de 900 px os itens ficam em linha e visíveis de qualquer jeito: o que importa é o
    // popover ter fechado, para não voltar aberto se a tela estreitar de novo.
    await expect.poll(() => painel.evaluate((el) => el.matches(":popover-open"))).toBe(false);
    await expect(painel.locator(".niveis")).not.toHaveAttribute("open");
  });
});

// ---------------------------------------------------------------------------
// MENU NO DESKTOP (A PARTIR DE 900 PX)
// ---------------------------------------------------------------------------

test.describe("menu a partir de 900 px", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('o "Níveis" abre com um clique e fecha com Esc, devolvendo o foco a ele', async ({
    page,
  }) => {
    await page.goto("/");
    const niveis = page.locator("#menu .niveis");
    const resumo = niveis.getByText("Níveis", { exact: true });
    await resumo.click();
    await expect(niveis).toHaveAttribute("open");
    // O Esc vem de dentro da lista: o foco precisa voltar ao "Níveis", e não sumir com ela.
    await page.keyboard.press("Tab");
    await expect(niveis.getByRole("link", { name: "Texto puro" })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(niveis).not.toHaveAttribute("open");
    await expect(resumo).toBeFocused();
  });

  test('o "Níveis" fecha com um clique fora, e não com um clique dentro', async ({ page }) => {
    await page.goto("/");
    const niveis = page.locator("#menu .niveis");
    await niveis.getByText("Níveis", { exact: true }).click();
    await expect(niveis).toHaveAttribute("open");

    // Controle: um clique na lista, dentro do suspenso, não o fecha.
    await niveis.locator("ol").dispatchEvent("click");
    await expect(niveis).toHaveAttribute("open");

    await page.getByRole("heading", { level: 1 }).click();
    await expect(niveis).not.toHaveAttribute("open");
  });

  test('o "Níveis" fecha quando o Tab sai dele, e não enquanto passa pelos níveis', async ({
    page,
  }) => {
    await page.goto("/");
    const niveis = page.locator("#menu .niveis");
    await niveis.getByText("Níveis", { exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(niveis).toHaveAttribute("open");

    // Controle: o Tab que anda pelos cinco níveis mantém o suspenso aberto.
    for (const nivel of NIVEIS) {
      await page.keyboard.press("Tab");
      await expect(niveis.getByRole("link", { name: nivel.nome, exact: true })).toBeFocused();
      await expect(niveis).toHaveAttribute("open");
    }
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "Como escolher um gerenciador" }).first(),
    ).toBeFocused();
    await expect(niveis).not.toHaveAttribute("open");
  });
});
