/**
 * @file Guia do gerenciador (spec 002, RF-12): as perguntas, as fichas, o visor e a barra do pé.
 *
 * Cada resposta muda a ficha da pergunta, no cofre e na barra, e o visor conta os "sim"; o status
 * cita cada pergunta pelo texto da página. Seis "sim" levam aos passos para mudar, "Limpar as
 * respostas" volta ao início com o foco na primeira pergunta, e a barra presa no pé aparece quando
 * o cofre sai de vista: na largura da tela a 390 px, no pé da coluna das perguntas a 1280 px. O que
 * vale em toda página (CSP, rede, axe, 360 px, foco, página sem JavaScript) fica no
 * `e2e/geral.spec.js`.
 */

// @ts-check

import { expect, test } from "@playwright/test";

import { PERGUNTAS, STATUS_INICIAL, avaliarRespostas } from "../public/js/logica/perguntas.js";

/** @typedef {import("../public/js/logica/perguntas.js").Pergunta} Pergunta */
/** @typedef {import("@playwright/test").Page} Page */

// ---------------------------------------------------------------------------
// DADOS
// ---------------------------------------------------------------------------

// As seis perguntas, pelo texto da legenda, escritas aqui e não lidas da página.
/** @type {Record<Pergunta, string>} */
const LEGENDAS = {
  auditoria: "Passou por auditoria de fora?",
  zero: "Nem a empresa consegue ler o seu cofre?",
  endereco: "Só preenche no endereço certo?",
  duas: "Aceita verificação em duas etapas?",
  recuperar: "Tem um plano para a senha mestra esquecida?",
  exportar: "Deixa exportar tudo?",
};

// O rótulo de cada resposta.
const ROTULOS = { sim: "Sim", nao: "Não", naosei: "Não sei" };

/**
 * Marca a resposta de uma pergunta.
 *
 * @param {Page} page A página.
 * @param {Pergunta} pergunta A pergunta.
 * @param {keyof typeof ROTULOS} resposta A resposta.
 * @returns {Promise<void>} Resolve com a resposta marcada.
 */
const responder = (page, pergunta, resposta) =>
  page
    .getByRole("group", { name: LEGENDAS[pergunta] })
    .getByRole("radio", { name: ROTULOS[resposta], exact: true })
    .check();

/**
 * As duas fichas de uma pergunta: a do fundo do cofre e a da barra do pé.
 *
 * @param {Page} page A página.
 * @param {Pergunta} pergunta A pergunta.
 * @returns {import("@playwright/test").Locator[]} As duas fichas.
 */
const fichas = (page, pergunta) => [
  page.locator(`.fichas [data-pergunta="${pergunta}"]`),
  page.locator(`.mini [data-pergunta="${pergunta}"]`),
];

/**
 * Confere as duas fichas de cada pergunta e os dois visores.
 *
 * @param {Page} page A página.
 * @param {Partial<Record<Pergunta, string | null>>} esperadas A ficha de cada pergunta; sem chave
 *   ou `null` é vazia.
 * @param {string} visor O que os dois visores mostram.
 * @returns {Promise<void>} Resolve quando tudo bate.
 */
const conferir = async (page, esperadas, visor) => {
  for (const pergunta of PERGUNTAS) {
    for (const ficha of fichas(page, pergunta)) {
      await expect(ficha).toHaveAttribute("data-resposta", esperadas[pergunta] ?? "vazio");
    }
  }
  await expect(page.locator("#placar-visor")).toHaveText(visor);
  await expect(page.locator("#mini-visor")).toHaveText(visor);
};

// ---------------------------------------------------------------------------
// AS PERGUNTAS
// ---------------------------------------------------------------------------

test.describe("gerenciador: as perguntas", () => {
  test("abre sem resposta, com o visor em ? e o convite no status", async ({ page }) => {
    await page.goto("/gerenciador");
    await conferir(page, {}, "?");
    await expect(page.locator("#contagem")).toHaveText("0 de 6 respondidas");
    await expect(page.getByRole("status")).toHaveText(STATUS_INICIAL);
    await expect(page.getByRole("button", { name: "Limpar as respostas" })).toBeHidden();
  });

  test("o que procurar no site do gerenciador vem entre aspas tipográficas", async ({ page }) => {
    await page.goto("/gerenciador");
    // As aspas curvas são a tipografia escolhida para o texto da página; aqui, por escape.
    for (const frase of [
      "Procure \u{201c}auditoria\u{201d} ou \u{201c}relatório de segurança\u{201d} no site dele.",
      "Procure \u{201c}criptografia de ponta a ponta\u{201d} ou \u{201c}conhecimento zero\u{201d}.",
    ]) {
      await expect(page.locator(".garantias").getByText(frase)).toBeVisible();
    }
  });

  test("cada resposta muda a ficha dela e o visor conta os sim", async ({ page }) => {
    await page.goto("/gerenciador");

    await responder(page, "auditoria", "sim");
    await conferir(page, { auditoria: "sim" }, "1 de 6");
    await responder(page, "zero", "nao");
    await conferir(page, { auditoria: "sim", zero: "nao" }, "1 de 6");
    await responder(page, "endereco", "naosei");
    await conferir(page, { auditoria: "sim", zero: "nao", endereco: "naosei" }, "1 de 6");
    // Trocar a resposta troca a ficha.
    await responder(page, "zero", "sim");
    /** @type {import("../public/js/logica/perguntas.js").Respostas} */
    const respostas = { auditoria: "sim", zero: "sim", endereco: "naosei" };
    await conferir(page, respostas, "2 de 6");

    await expect(page.locator("#contagem")).toHaveText("3 de 6 respondidas");
    await expect(page.getByRole("status")).toHaveText(avaliarRespostas(respostas).status);
  });

  test("o status cita cada pergunta com não pelo texto dela na página", async ({ page }) => {
    await page.goto("/gerenciador");
    for (const pergunta of PERGUNTAS) {
      await responder(page, pergunta, "nao");
      const ponto = LEGENDAS[pergunta].replace(/\?$/, "");
      const citado = `${ponto[0]?.toLowerCase()}${ponto.slice(1)}`;
      await expect(page.getByRole("status")).toContainText(citado);
    }
  });

  test("seis sim levam aos passos para mudar", async ({ page }) => {
    await page.goto("/gerenciador");
    for (const pergunta of PERGUNTAS) await responder(page, pergunta, "sim");

    await conferir(page, Object.fromEntries(PERGUNTAS.map((p) => [p, "sim"])), "6 de 6");
    await expect(page.getByRole("status")).toHaveText(
      "Passa nos seis pontos. Agora siga os passos abaixo para mudar sem perder nada.",
    );
    await expect(page.getByRole("heading", { name: "Como mudar sem perder nada" })).toBeVisible();
  });

  test("limpar volta tudo ao início, com o convite no status, e leva o foco à primeira pergunta", async ({
    page,
  }) => {
    await page.goto("/gerenciador");
    await responder(page, "auditoria", "sim");
    await responder(page, "exportar", "nao");
    const limpar = page.getByRole("button", { name: "Limpar as respostas" });
    await expect(limpar).toBeVisible();

    await limpar.click();

    await conferir(page, {}, "?");
    await expect(page.locator("#contagem")).toHaveText("0 de 6 respondidas");
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
    await expect(limpar).toBeHidden();
    await expect(page.getByRole("status")).toHaveText(STATUS_INICIAL);
    await expect(
      page.getByRole("group", { name: LEGENDAS.auditoria }).getByRole("radio", { name: "Sim" }),
    ).toBeFocused();
  });

  test("sem JavaScript, as perguntas ficam, a contagem some e o status avisa", async ({
    browser,
  }) => {
    const contexto = await browser.newContext({ javaScriptEnabled: false });
    const page = await contexto.newPage();
    await page.goto("/gerenciador");
    for (const legenda of Object.values(LEGENDAS)) {
      await expect(page.getByRole("group", { name: legenda })).toBeVisible();
    }
    // O texto como aparece na tela: o do <noscript> conta só com o JavaScript desligado.
    await expect(page.getByRole("status")).toHaveText(
      "Responda às seis perguntas. Sem JavaScript, a conta não aparece, mas as perguntas valem do mesmo jeito.",
      { useInnerText: true },
    );
    // Sem a conta, a contagem fica vazia em vez de um "0 de 6" parado.
    await expect(page.locator("#contagem")).toHaveText("");
    // Sem a conta, a barra do pé não teria o que mostrar: fica escondida mesmo depois de rolar.
    await page.locator("footer").scrollIntoViewIfNeeded();
    await expect(page.locator(".placar-fixo")).toBeHidden();
    await contexto.close();
  });
});

// ---------------------------------------------------------------------------
// A BARRA PRESA NO PÉ
// ---------------------------------------------------------------------------

/**
 * Espera a página decidir se mostra a barra: até dois quadros depois de abrir ou de rolar. A barra
 * já nasce escondida no HTML, e um `toBeHidden` sem esta espera passaria antes da decisão, mesmo
 * com ela errada.
 *
 * @param {Page} page A página.
 * @returns {Promise<void>} Resolve depois dos quadros, com folga para a tarefa que vem deles.
 */
const esperarDecisao = (page) =>
  page.evaluate(async () => {
    for (let i = 0; i < 3; i += 1) await new Promise(requestAnimationFrame);
    await new Promise((pronto) => setTimeout(pronto, 0));
  });

/**
 * Rola a página até sobrar à vista, no alto da tela, só uma fração de um elemento.
 *
 * Rolar demais leva a barra junto com o fim da coluna das perguntas, onde ela para de ficar presa;
 * por isso a rolagem é a menor que tira o elemento de vista.
 *
 * @param {Page} page A página.
 * @param {string} seletor O elemento que sai de vista.
 * @param {number} fracao A fração da altura dele que fica à vista.
 * @returns {Promise<void>} Resolve depois da rolagem.
 */
const rolarAteSair = (page, seletor, fracao) =>
  page.evaluate(([seletor, fracao]) => {
    const caixa = /** @type {Element} */ (document.querySelector(seletor)).getBoundingClientRect();
    scrollBy(0, caixa.bottom - fracao * caixa.height);
  }, /** @type {const} */ ([seletor, fracao]));

test.describe("gerenciador: a barra presa no pé", () => {
  test.use({ reducedMotion: "reduce" });

  test("a 390 px, aparece quando o cofre sai de vista, na largura da tela e no pé dela", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/gerenciador");
    const barra = page.locator(".placar-fixo");
    await esperarDecisao(page);
    await expect(barra).toBeHidden();

    // No celular, a barra espera o cofre ficar com menos de 40% à vista.
    await rolarAteSair(page, ".palco", 0.5);
    await esperarDecisao(page);
    await expect(barra).toBeHidden();
    await rolarAteSair(page, ".palco", 0.35);

    await expect(barra).toBeVisible();
    const caixa = await barra.boundingBox();
    const tela = await page.evaluate(() => document.documentElement.clientWidth);
    expect(caixa?.x).toBe(0);
    expect(caixa?.width).toBe(tela);
    expect((caixa?.y ?? 0) + (caixa?.height ?? 0)).toBeCloseTo(844, 0);
  });

  test("a 1280 px, aparece quando uma ficha sai de vista, no pé da coluna das perguntas", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/gerenciador");
    const barra = page.locator(".placar-fixo");
    await esperarDecisao(page);
    await expect(barra).toBeHidden();

    await rolarAteSair(page, ".fichas", 0.9);

    await expect(barra).toBeVisible();
    const caixa = await barra.boundingBox();
    const coluna = await page.locator(".painel").boundingBox();
    expect(caixa?.x).toBeGreaterThanOrEqual(coluna?.x ?? Infinity);
    expect((caixa?.x ?? 0) + (caixa?.width ?? 0)).toBeLessThanOrEqual(
      (coluna?.x ?? 0) + (coluna?.width ?? 0),
    );
    expect(caixa?.width).toBeLessThan(1280 / 2);
    // Presa a 12 px do pé da tela.
    expect((caixa?.y ?? 0) + (caixa?.height ?? 0)).toBeCloseTo(800 - 12, 0);
  });
});
