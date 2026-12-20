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
  { nome: "Texto puro", endereco: "/nivel-1" },
  { nome: "Base64", endereco: "/nivel-2" },
  { nome: "Senha mestra fraca", endereco: "/nivel-3" },
  { nome: "Argon2id", endereco: "/nivel-4" },
  { nome: "Computador infectado", endereco: "/nivel-5" },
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

  // As duas páginas em que o painel cobre os botões do começo do conteúdo.
  for (const [nome, endereco] of [
    ["inicial", "/"],
    ["de erro", "/um/endereco/que/nao/existe"],
  ]) {
    test(`na página ${nome}, o Tab que sai do painel o fecha, e o foco fica à vista`, async ({
      page,
    }) => {
      await page.goto(endereco ?? "");
      const painel = page.locator("#menu");
      await page.getByRole("button", { name: "Menu de navegação" }).focus();
      await page.keyboard.press("Enter");
      await expect(painel).toBeVisible();

      // Controle: o Tab que anda pelos itens, até o último, mantém o painel aberto.
      const itens = painel.locator("a, summary");
      const quantos = await itens.count();
      expect(quantos).toBeGreaterThan(5);
      for (let i = 0; i < quantos; i += 1) {
        await page.keyboard.press("Tab");
        await expect(itens.nth(i)).toBeFocused();
        await expect(painel).toBeVisible();
      }

      await page.keyboard.press("Tab");
      const primeiro = page.getByRole("main").getByRole("link").first();
      await expect(primeiro).toBeFocused();
      await expect(painel).toBeHidden();
      // O que se vê no meio do link é ele mesmo, e não algo por cima.
      const aVista = await primeiro.evaluate((link) => {
        const { left, top, width, height } = link.getBoundingClientRect();
        return link.contains(document.elementFromPoint(left + width / 2, top + height / 2));
      });
      expect(aVista).toBe(true);
    });
  }

  test("com o foco num item do painel, um clique no botão o fecha, sem o reabrir", async ({
    page,
  }) => {
    await page.goto("/");
    const botao = page.getByRole("button", { name: "Menu de navegação" });
    const painel = page.locator("#menu");
    // Pelo teclado: no WebKit, um clique não dá foco ao botão, e o Tab não partiria dele.
    await botao.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(painel.getByRole("link", { name: "Início" })).toBeFocused();
    await botao.click();
    await expect(painel).toBeHidden();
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

  test('depois do Esc, o foco só volta ao "Níveis" com a lista já fechada para o leitor de tela', async ({
    page,
  }) => {
    await page.clock.install();
    await page.goto("/");
    const niveis = page.locator("#menu .niveis");
    const resumo = niveis.getByText("Níveis", { exact: true });
    await resumo.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(niveis.getByRole("link", { name: "Texto puro" })).toBeFocused();
    await page.clock.pauseAt(Date.now() + 60_000);

    await page.keyboard.press("Escape");
    await expect(niveis).not.toHaveAttribute("open");
    await page.clock.runFor(149);
    await expect(resumo).not.toBeFocused();
    await page.clock.runFor(1);
    await expect(resumo).toBeFocused();
  });

  test("depois do Esc, o foco que já foi a outro lugar fica onde está", async ({ page }) => {
    await page.clock.install();
    await page.goto("/");
    const niveis = page.locator("#menu .niveis");
    await niveis.getByText("Níveis", { exact: true }).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await page.clock.pauseAt(Date.now() + 60_000);
    await page.keyboard.press("Escape");
    const outro = page.getByRole("link", { name: "Começar pelo nível 1" });
    await outro.focus();
    await page.clock.runFor(1000);
    await expect(outro).toBeFocused();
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
