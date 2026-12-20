/**
 * @file Nível 3, senha mestra fraca (spec 002, RF-07, RF-08, RF-03): atacar o cofre da Dora,
 * trancar um cofre novo e preencher a tabela das seis combinações.
 *
 * Os ataques são de verdade, com a Web Crypto do navegador: PBKDF2 com 1.000 iterações contra a
 * lista inteira, e, com 600.000, três palpites medidos e o palpite certo conferido. Sem final, o
 * cofre da Dora resiste; com os finais numéricos, cai no palpite 237. A maior parte dos testes
 * usa o movimento reduzido, que pula a câmera lenta (RNF-05); os da animação a deixam rodar. O que
 * vale em toda página (CSP, rede, axe, 360 px, foco) fica no `e2e/geral.spec.js`.
 */

// @ts-check

import { expect, test } from "@playwright/test";

// ---------------------------------------------------------------------------
// DADOS
// ---------------------------------------------------------------------------

// As senhas das contas, escritas aqui e não lidas dos arquivos do site: as da Dora, no cofre
// atacado na etapa 1, e as do cofre que a pessoa tranca na etapa 2.
const SENHAS_DA_DORA = ["Lua-cheia-47", "cafe.com.bolo", "Meia9furada", "rede&sombra22"];
const SUAS_SENHAS = ["Rio&pedra-88", "bule.de.louca", "Pano7verde", "som&praca41"];

// Um tempo medido ou estimado, com a unidade colada por espaço sem quebra.
const TEMPO = "(?:menos de )?[\\d.,]+\\xa0(?:ms|s|min)";

// O que o status diz quando o navegador não roda a criptografia da página (RF-03).
const ERRO =
  "O ataque não rodou: este navegador não oferece a criptografia que a página usa. Abra a página num navegador atualizado.";

// As seis combinações da tabela. A lista completa tem 2.000 palpites: girassol123 é o 237º e
// Girassol@123, na metade com inicial maiúscula, o 1.837º; a frase sorteada não está nela.
const COMBINACOES = [
  { senha: "girassol123", iteracoes: "1.000", caiu: true, palpite: "237" },
  { senha: "girassol123", iteracoes: "600.000", caiu: true, palpite: "237" },
  { senha: "Girassol@123", iteracoes: "1.000", caiu: true, palpite: "1.837" },
  { senha: "Girassol@123", iteracoes: "600.000", caiu: true, palpite: "1.837" },
  { senha: "pincel-nuvem-cesto-novelo-sineta", iteracoes: "1.000", caiu: false, palpite: "" },
  { senha: "pincel-nuvem-cesto-novelo-sineta", iteracoes: "600.000", caiu: false, palpite: "" },
];

// O que o status diz de cada senha mestra depois do ataque.
/** @type {Record<string, string>} */
const LICAO = {
  girassol123: "Palavra comum com final previsível.",
  "Girassol@123": "A maiúscula e o símbolo só empurraram a senha para o fim da mesma lista.",
  "pincel-nuvem-cesto-novelo-sineta":
    "As cinco palavras foram sorteadas, então não formam um palpite comum.",
};

/**
 * Escapa um texto para entrar numa expressão regular.
 *
 * @param {string} texto O texto.
 * @returns {string} O texto com os caracteres especiais escapados.
 */
const escapar = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * O status da etapa "Trancar" depois do ataque a uma combinação.
 *
 * @param {(typeof COMBINACOES)[number]} combinacao A combinação.
 * @returns {RegExp} A expressão do status inteiro.
 */
const statusDaCombinacao = ({ senha, iteracoes, caiu, palpite }) => {
  const fim = caiu ? `Caiu no palpite ${escapar(palpite)}\\.` : "Resistiu aos 2\\.000 palpites\\.";
  const feitos = caiu ? escapar(palpite) : "2\\.000";
  const tempo =
    iteracoes === "600.000"
      ? `Pela conta, ${feitos} palpites × \\d+\\xa0ms = ${TEMPO} neste aparelho\\.`
      : `O ataque levou ${TEMPO} neste aparelho\\.`;
  return new RegExp(`^${fim} ${tempo} ${escapar(LICAO[senha] ?? "")}$`);
};

/**
 * Passa a anotar, na página, cada texto que o visor mostra: um passo de 230 ms da câmera lenta é
 * curto demais para a espera do Playwright, que confere o texto em intervalos.
 *
 * @param {import("@playwright/test").Page} page A página do nível 3, já carregada.
 * @returns {Promise<void>} Resolve quando o observador está ligado.
 */
const anotarVisor = async (page) => {
  await page.locator("#palpite").evaluate((visor) => {
    /** @type {string[]} */
    const vistos = [];
    Object.assign(window, { vistos });
    new MutationObserver(() => vistos.push(visor.textContent ?? "")).observe(visor, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
};

/**
 * Lê o que o visor mostrou desde `anotarVisor`, sem o "senha?" do repouso.
 *
 * @param {import("@playwright/test").Page} page A página do nível 3.
 * @returns {Promise<string[]>} Os textos, na ordem.
 */
const vistosNoVisor = async (page) => {
  const vistos = await page.evaluate(
    () => /** @type {string[]} */ (/** @type {{ vistos?: string[] }} */ (window).vistos ?? []),
  );
  return vistos.filter((texto) => texto !== "senha?");
};

/**
 * Passa a anotar, na página, com quantas iterações cada chave é derivada pela Web Crypto.
 *
 * @param {import("@playwright/test").Page} page A página do nível 3, já carregada.
 * @returns {Promise<() => Promise<number[]>>} Lê as iterações de cada derivação até agora.
 */
const anotarIteracoes = async (page) => {
  await page.evaluate(() => {
    /** @type {number[]} */
    const iteracoes = [];
    Object.assign(window, { iteracoes });
    const original = crypto.subtle.deriveKey.bind(crypto.subtle);
    crypto.subtle.deriveKey = (...argumentos) => {
      iteracoes.push(/** @type {Pbkdf2Params} */ (argumentos[0]).iterations);
      return original(...argumentos);
    };
  });
  return () => page.evaluate(() => /** @type {number[]} */ (Reflect.get(window, "iteracoes")));
};

// ---------------------------------------------------------------------------
// ETAPA 1: ATACAR
// ---------------------------------------------------------------------------

test.describe("nível 3: atacar o cofre da Dora", () => {
  test.use({ reducedMotion: "reduce" });

  test("sem final, o cofre resiste: a senha não está entre as palavras sozinhas", async ({
    page,
  }) => {
    await page.goto("/nivel-3");
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    await expect(page.locator("#contagem")).toHaveText("100 palavras = 100 palpites");
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "resistiu");
    await expect(page.locator("#palpite")).toHaveText("não abriu");
    await expect(page.locator("#status")).toHaveText(
      "Nenhum dos 100 palpites abriu. O que as pessoas costumam juntar a uma palavra quando o site pede uma senha melhor?",
    );
    for (const senha of SENHAS_DA_DORA) await expect(folha).not.toContainText(senha);
  });

  test("com os finais numéricos, cai no palpite 237 e mostra a senha mestra e as contas", async ({
    page,
  }) => {
    await page.goto("/nivel-3");
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    // Fechado, o papel não mostra senha nenhuma: é o que torna o "abre" abaixo uma mudança.
    for (const senha of SENHAS_DA_DORA) await expect(folha).not.toContainText(senha);
    await page.getByLabel("1, 12, 123 e 1234").check();
    await expect(page.locator("#contagem")).toHaveText(
      "100 palavras × (sem final + 4 finais) = 500 palpites",
    );
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    await expect(page.locator("#palpite")).toHaveText("girassol123");
    await expect(page.locator("#contagem")).toHaveText("Palpite 237 de 500");
    await expect(page.locator("#status")).toHaveText(
      new RegExp(
        `^A senha mestra era girassol123\\. Caiu no palpite 237, em ${TEMPO} neste aparelho\\. Agora vá à etapa 2 e tranque melhor\\.$`,
      ),
    );
    await expect(page.getByRole("button", { name: "Atacar de novo" })).toBeVisible();
    for (const senha of SENHAS_DA_DORA) await expect(folha).toContainText(senha);
  });

  test("a conta dos palpites muda com cada final marcado, antes do ataque", async ({ page }) => {
    await page.goto("/nivel-3");
    await page.getByLabel("2024, 2025 e 2026").check();
    await expect(page.locator("#contagem")).toHaveText(
      "100 palavras × (sem final + 3 finais) = 400 palpites",
    );
    await page.getByLabel("Inicial maiúscula").check();
    await expect(page.locator("#contagem")).toHaveText(
      "100 palavras × (sem final + 3 finais) × 2 = 800 palpites",
    );
  });

  test("o aro do disco gira a cada palpite e para no último", async ({ page }) => {
    await page.goto("/nivel-3");
    await page.getByLabel("1, 12, 123 e 1234").check();
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    // O 237º palpite é o de índice 236, e o aro gira 24 graus por palpite: −5.664 graus.
    await expect(page.locator("#aro")).toHaveCSS("transform", /matrix/);
    expect(await page.locator("#aro").evaluate((aro) => aro.style.transform)).toBe(
      "rotate(-5664deg)",
    );
  });

  test("o resultado sai na região de status, que o leitor de tela anuncia", async ({ page }) => {
    await page.goto("/nivel-3");
    await expect(page.locator("#status")).toHaveRole("status");
    await expect(page.locator("#status")).toHaveText(
      "Na velocidade real, o ataque acaba antes de você ver. Por isso ele passa em câmera lenta.",
    );
  });

  test("trocar de escolha depois de abrir fecha e embaralha de novo", async ({ page }) => {
    await page.goto("/nivel-3");
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    await page.getByLabel("1, 12, 123 e 1234").check();
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await expect(folha).toContainText(SENHAS_DA_DORA[0] ?? "");
    await page.getByLabel("Inicial maiúscula").check();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "fechado");
    await expect(page.locator("#palpite")).toHaveText("senha?");
    for (const senha of SENHAS_DA_DORA) await expect(folha).not.toContainText(senha);
  });
});

// ---------------------------------------------------------------------------
// ETAPA 2: TRANCAR
// ---------------------------------------------------------------------------

test.describe("nível 3: trancar e deixar atacar", () => {
  test.use({ reducedMotion: "reduce" });

  test.beforeEach(async ({ page }) => {
    await page.goto("/nivel-3");
    await page.getByRole("button", { name: "2. Trancar" }).click();
    await expect(page.locator("#intro")).toHaveText(
      "Agora o cofre é seu. Escolha como trancar, e o atacante testa a lista completa.",
    );
    await expect(page.locator("#contagem")).toHaveText(
      "100 palavras × (sem final + 9 finais) × 2 = 2.000 palpites",
    );
    // Com os dois formulários à vista, a pessoa mexeria nas escolhas da etapa errada.
    await expect(page.locator("#trancar")).toBeVisible();
    await expect(page.locator("#atacar")).toBeHidden();
  });

  test("girassol123 com 1.000 iterações cai no palpite 237 e mostra as suas contas", async ({
    page,
  }) => {
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    const iteracoes = await anotarIteracoes(page);
    await page.getByRole("button", { name: "Trancar e deixar atacar" }).click();
    await expect(page.locator("#status")).toHaveText(
      statusDaCombinacao(/** @type {(typeof COMBINACOES)[number]} */ (COMBINACOES[0])),
    );
    // Uma derivação para trancar e uma por palpite, todas com as iterações escolhidas.
    expect(await iteracoes()).toEqual(Array.from({ length: 1 + 237 }, () => 1000));
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    await expect(page.locator("#contagem")).toHaveText("Palpite 237 de 2.000");
    for (const senha of SUAS_SENHAS) await expect(folha).toContainText(senha);
  });

  test("com 600.000 iterações, o tempo é estimado e a senha que cai abre de verdade", async ({
    page,
  }) => {
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    const iteracoes = await anotarIteracoes(page);
    await page.getByLabel("600.000", { exact: true }).check();
    await page.getByRole("button", { name: "Trancar e deixar atacar" }).click();
    await expect(page.locator("#status")).toHaveText(
      statusDaCombinacao(/** @type {(typeof COMBINACOES)[number]} */ (COMBINACOES[1])),
      { timeout: 30_000 },
    );
    // Uma derivação para trancar, três palpites medidos e o certo, todas com o custo escolhido: o
    // tempo da conta é o de 600.000 iterações, e não o de um cofre mais barato.
    expect(await iteracoes()).toEqual(Array.from({ length: 1 + 3 + 1 }, () => 600_000));
    // As contas só aparecem se o palpite certo abriu o cofre trancado com 600.000 iterações.
    for (const senha of SUAS_SENHAS) await expect(folha).toContainText(senha);
  });

  test("a frase sorteada resiste à lista completa", async ({ page }) => {
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    await page.getByLabel("pincel-nuvem-cesto-novelo-sineta", { exact: true }).check();
    await page.getByRole("button", { name: "Trancar e deixar atacar" }).click();
    await expect(page.locator("#status")).toHaveText(
      statusDaCombinacao(/** @type {(typeof COMBINACOES)[number]} */ (COMBINACOES[4])),
      { timeout: 30_000 },
    );
    await expect(page.locator("body")).toHaveAttribute("data-fase", "resistiu");
    await expect(page.locator("#palpite")).toHaveText("não abriu");
    for (const senha of SUAS_SENHAS) await expect(folha).not.toContainText(senha);
  });
});

test.describe("nível 3: a tabela das seis combinações", () => {
  test.use({ reducedMotion: "reduce" });

  test("cada célula escolhe a combinação, roda o ataque e mostra o resultado", async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto("/nivel-3");
    await expect(page.getByRole("table")).toBeVisible();
    for (const combinacao of COMBINACOES) {
      const { senha, iteracoes, caiu } = combinacao;
      const botao = page.getByRole("button", {
        name: `Testar ${senha} com ${iteracoes} iterações`,
      });
      const celula = page.locator("td").filter({ has: botao });
      await botao.click();
      await expect(page.locator("#status")).toHaveText(statusDaCombinacao(combinacao), {
        timeout: 30_000,
      });
      await expect(page.getByRole("button", { name: "2. Trancar" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(page.getByLabel(senha, { exact: true })).toBeChecked();
      await expect(page.getByLabel(iteracoes, { exact: true })).toBeChecked();
      // A célula perde o botão e guarda o resultado, com o tempo.
      const linha = page.getByRole("row", { name: new RegExp(`^${escapar(senha)}`) });
      const coluna = iteracoes === "1.000" ? 1 : 2;
      const resultado = linha.getByRole("cell").nth(coluna - 1);
      await expect(celula).toHaveCount(0);
      await expect(resultado).toHaveAttribute("data-fim", caiu ? "caiu" : "resistiu");
      await expect(resultado).toHaveText(
        new RegExp(caiu ? `^Caiu em ${TEMPO}$` : `^Resistiu a ${TEMPO} de ataque$`),
      );
    }
  });
});

// ---------------------------------------------------------------------------
// ANIMAÇÃO, ERRO E SEM JAVASCRIPT
// ---------------------------------------------------------------------------

test.describe("nível 3: câmera lenta", () => {
  test.use({ reducedMotion: "no-preference" });

  test("mostra os palpites no visor, e o botão pula para o fim", async ({ page }) => {
    await page.goto("/nivel-3");
    await anotarVisor(page);
    await page.getByLabel("1, 12, 123 e 1234").check();
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "atacando");
    await expect(page.locator("#status")).toHaveText("Ataque em câmera lenta.");
    // Os primeiros palpites passam devagar, um a um, na ordem da lista: espera o terceiro.
    await expect(page.locator("#contagem")).toHaveText(/^Palpite ([3-9]|\d{2,}) de 500$/);
    expect((await vistosNoVisor(page)).slice(0, 3)).toEqual(["senha", "amor", "brasil"]);
    await page.getByRole("button", { name: "Pular para o fim" }).click();
    // A câmera inteira leva uns 6 s; o pulo termina no quadro seguinte.
    await expect(page.locator("#status")).toHaveText(/^A senha mestra era girassol123\./, {
      timeout: 1000,
    });
    await expect(page.locator("#contagem")).toHaveText("Palpite 237 de 500");
    // Pulada, a repetição não diz quantas vezes foi mais lenta.
    await expect(page.locator("#status")).not.toHaveText(/repetição/);
  });

  test("sem o pulo, a repetição diz quantas vezes foi mais lenta que o ataque", async ({
    page,
  }) => {
    test.setTimeout(30_000);
    await page.goto("/nivel-3");
    await page.getByLabel("1, 12, 123 e 1234").check();
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await expect(page.locator("#status")).toHaveText(
      new RegExp(
        `^A senha mestra era girassol123\\. Caiu no palpite 237, em ${TEMPO} neste aparelho\\. A repetição foi cerca de [\\d.]+ vezes mais lenta\\. Agora vá à etapa 2 e tranque melhor\\.$`,
      ),
      { timeout: 20_000 },
    );
  });
});

test.describe("nível 3: movimento reduzido", () => {
  test.use({ reducedMotion: "reduce" });

  test("mostra o resultado sem a câmera lenta: o visor vai direto ao último palpite", async ({
    page,
  }) => {
    await page.goto("/nivel-3");
    await anotarVisor(page);
    await page.getByLabel("1, 12, 123 e 1234").check();
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    // O último palpite aparece duas vezes: no fim da câmera, que não andou, e no resultado.
    expect(await vistosNoVisor(page)).toEqual(["girassol123", "girassol123"]);
  });
});

test('sem a Web Crypto, o ataque para com o erro e o botão vira "Tentar de novo" (RF-03)', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis.crypto, "subtle", { value: undefined });
  });
  await page.goto("/nivel-3");
  await page.getByRole("button", { name: "Atacar o cofre" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-fase", "erro");
  await expect(page.locator("#status")).toHaveText(ERRO);
  await expect(page.getByRole("button", { name: "Tentar de novo" })).toBeVisible();
});

test("sem JavaScript, o botão fica desabilitado e o resto se lê (RF-02)", async ({ browser }) => {
  const contexto = await browser.newContext({ javaScriptEnabled: false });
  const page = await contexto.newPage();
  await page.goto("/nivel-3");
  await expect(page.getByRole("button", { name: "Atacar o cofre" })).toBeDisabled();
  // Pelo texto desenhado: com o JavaScript desligado por emulação, o Chromium do Playwright mostra
  // o <noscript>, mas o deixa fora do textContent do parágrafo.
  await expect(page.locator("#status")).toHaveText(
    "Esta parte roda no seu navegador e precisa de JavaScript. Com ele ligado, recarregue a página.",
    { useInnerText: true },
  );
  // A tabela só aparece com JavaScript, porque cada botão dispara um ataque.
  await expect(page.getByRole("table")).toBeHidden();
  await expect(page.locator("code[data-codigo='nivel-3/erro']")).toBeVisible();
  const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
  for (const senha of SENHAS_DA_DORA) await expect(folha).not.toContainText(senha);
  await contexto.close();
});

test("o papel sem JavaScript é o mesmo que o JavaScript embaralha", async ({ browser, page }) => {
  const contexto = await browser.newContext({ javaScriptEnabled: false });
  const semJs = await contexto.newPage();
  await semJs.goto("/nivel-3");
  const estatico = await semJs.locator("#folha").innerText();
  await contexto.close();
  await page.goto("/nivel-3");
  await expect(page.locator("#acao")).toBeEnabled();
  expect(await page.locator("#folha").innerText()).toBe(estatico);
});
