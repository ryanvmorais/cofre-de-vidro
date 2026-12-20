/**
 * @file Nível 5, computador infectado (spec 002, RF-11): os três problemas e as proteções.
 *
 * Na etapa "Atacar", cada problema mostra o resultado com o cofre intacto: o vírus leva as quatro
 * contas, a página falsa leva a do banco, e a senha esquecida deixa o cofre fechado. Na etapa
 * "Proteger", sem proteção nada se resolve, só a senha mais longa também não, e com todas a
 * tabela e o visor batem com `protecoes.js`. O que vale em toda página (CSP, rede, axe, 360 px,
 * foco, página sem JavaScript) fica no `e2e/geral.spec.js`.
 */

// @ts-check

import { expect, test } from "@playwright/test";

import { PROBLEMAS, avaliarProtecoes } from "../public/js/logica/protecoes.js";

// ---------------------------------------------------------------------------
// DADOS
// ---------------------------------------------------------------------------

// As senhas da Dora, escritas aqui e não lidas de `public/js/dados/arquivos.js`.
const SENHAS = ["Lua-cheia-47", "cafe.com.bolo", "Meia9furada", "rede&sombra22"];

// As cinco proteções, pelo rótulo da caixa.
const PROTECOES = {
  longa: "Usar senha mestra mais longa",
  atualizar: "Atualizar o sistema e evitar programa pirata",
  endereco: "Usar gerenciador que confere o endereço",
  duas: "Ligar a verificação em duas etapas",
  papel: "Guardar a senha mestra em papel, em casa",
};

// O que a tabela mostra com uma proteção só, na ordem das linhas: vírus, página falsa e senha
// esquecida. A senha mais longa, que não muda nada, tem um teste próprio.
/** @type {[keyof typeof PROTECOES, [string, string, string]][]} */
const SOZINHAS = [
  [
    "atualizar",
    [
      "AjudaO vírus tem menos chance de entrar",
      "FalhaVaza a senha do banco",
      "FalhaPerde todas as contas",
    ],
  ],
  [
    "endereco",
    [
      "FalhaVazam todas as senhas",
      "ResolveO gerenciador não preenche no endereço errado",
      "FalhaPerde todas as contas",
    ],
  ],
  [
    "duas",
    [
      "AjudaAs senhas vazam, mas as contas pedem mais um passo",
      "AjudaA senha vaza, mas o banco pede mais um passo",
      "FalhaPerde todas as contas",
    ],
  ],
  [
    "papel",
    [
      "FalhaVazam todas as senhas",
      "FalhaVaza a senha do banco",
      "ResolveA Dora lê o papel e abre o cofre",
    ],
  ],
];

// A linha de cada problema na tabela, pelo cabeçalho da linha.
const LINHAS = { virus: "Vírus", phishing: "Página falsa", esquecida: "Senha esquecida" };

/**
 * A célula "Com as suas escolhas" de um problema na tabela.
 *
 * @param {import("@playwright/test").Page} page A página.
 * @param {keyof typeof LINHAS} problema O problema.
 * @returns {import("@playwright/test").Locator} A célula.
 */
const celula = (page, problema) =>
  page
    .getByRole("row", { name: new RegExp(`^${LINHAS[problema]}`) })
    .getByRole("cell")
    .nth(1);

/**
 * Vai à etapa "Proteger", marca as proteções e repete os três problemas.
 *
 * @param {import("@playwright/test").Page} page A página.
 * @param {(keyof typeof PROTECOES)[]} marcadas As proteções a marcar.
 * @returns {Promise<void>} Resolve com o resultado na página.
 */
const repetir = async (page, marcadas) => {
  await page.goto("/nivel-5");
  await page.getByRole("button", { name: "2. Proteger" }).click();
  for (const nome of marcadas) await page.getByLabel(PROTECOES[nome]).check();
  await page.getByRole("button", { name: "Repetir os três problemas" }).click();
  await expect(page.getByRole("button", { name: "Repetir de novo" })).toBeVisible();
};

// ---------------------------------------------------------------------------
// ETAPA 1: ATACAR
// ---------------------------------------------------------------------------

test.describe("nível 5: os três problemas", () => {
  test.use({ reducedMotion: "reduce" });

  test("a página diz que é uma encenação", async ({ page }) => {
    await page.goto("/nivel-5");
    await expect(page.locator("#intro")).toHaveText(
      "O cofre da Dora é o do nível 4, agora com uma senha forte. Este nível é uma encenação: nenhum vírus roda aqui.",
    );
  });

  test("o vírus abre o cofre com a senha certa e leva as quatro contas", async ({ page }) => {
    await page.goto("/nivel-5");
    await page.getByRole("button", { name: "Ver o que acontece" }).click();

    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    await expect(page.locator("#palpite")).toHaveText("aberto");
    await expect(page.getByRole("status")).toHaveText(
      /^A Dora abriu com a senha certa, e o vírus copiou o que ela viu\./,
    );
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    for (const senha of SENHAS) await expect(folha).toContainText(senha);
    // O papel que escapa aparece depois de o papel de dentro se revelar inteiro.
    await expect(page.locator("body")).toHaveAttribute("data-vazou", "");
    await expect(page.locator("#vazada")).toBeVisible();
    for (const senha of SENHAS) await expect(page.locator("#vazada")).toContainText(senha);
  });

  test("a página falsa leva só a conta do banco, com o cofre fechado", async ({ page }) => {
    await page.goto("/nivel-5");
    await page.getByLabel("Página falsa do banco").check();
    await page.getByRole("button", { name: "Ver o que acontece" }).click();

    await expect(page.getByRole("status")).toHaveText(
      /^A Dora digitou a senha do banco na página falsa\./,
    );
    await expect(page.locator("body")).toHaveAttribute("data-fase", "fechado");
    await expect(page.locator("#palpite")).toHaveText("fechado");
    const vazada = page.locator("#vazada");
    await expect(vazada).toBeVisible();
    await expect(vazada.locator("li")).toHaveCount(1);
    await expect(vazada).toContainText("Lua-cheia-47");
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    for (const senha of SENHAS) await expect(folha).not.toContainText(senha);
  });

  test("a senha esquecida deixa o cofre fechado para a Dora também", async ({ page }) => {
    await page.goto("/nivel-5");
    await page.getByLabel("Senha mestra esquecida").check();
    await page.getByRole("button", { name: "Ver o que acontece" }).click();

    await expect(page.locator("body")).toHaveAttribute("data-fase", "resistiu");
    await expect(page.locator("#palpite")).toHaveText("não abriu");
    await expect(page.getByRole("status")).toHaveText(
      /^A tranca que barra o atacante barra a Dora também\./,
    );
    await expect(page.locator("body")).not.toHaveAttribute("data-vazou");
    await expect(page.locator("#vazada")).toBeHidden();
  });

  test("trocar de problema depois do vírus fecha o cofre e recolhe o papel vazado", async ({
    page,
  }) => {
    await page.goto("/nivel-5");
    await page.getByRole("button", { name: "Ver o que acontece" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-vazou", "");
    await page.getByLabel("Senha mestra esquecida").check();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "fechado");
    await expect(page.locator("body")).not.toHaveAttribute("data-vazou");
    await expect(page.locator("#palpite")).toHaveText("senha?");
    await expect(page.getByRole("status")).toHaveText("Em qual deles a criptografia falha?");
  });
});

// ---------------------------------------------------------------------------
// ETAPA 2: PROTEGER
// ---------------------------------------------------------------------------

test.describe("nível 5: as proteções", () => {
  test.use({ reducedMotion: "reduce" });

  test("a contagem acompanha as caixas marcadas, antes de repetir", async ({ page }) => {
    await page.goto("/nivel-5");
    await page.getByRole("button", { name: "2. Proteger" }).click();
    await expect(page.locator("#contagem")).toHaveText("Nenhuma proteção escolhida");
    await page.getByLabel(PROTECOES.papel).check();
    await page.getByLabel(PROTECOES.duas).check();
    await expect(page.locator("#contagem")).toHaveText("2 de 5 proteções");
  });

  test("sem proteção, nada se resolve, e o status diz por quê", async ({ page }) => {
    await repetir(page, []);
    for (const problema of PROBLEMAS) await expect(celula(page, problema)).toHaveText(/^Falha/);
    await expect(page.locator("#palpite")).toHaveText("0 de 3");
    await expect(page.getByRole("status")).toHaveText(
      "Sem mudar nada em volta, o cofre forte não evita nenhum dos três. Marque uma opção e repita.",
    );
  });

  test("só a senha mais longa também não resolve nada, e o status diz por quê", async ({
    page,
  }) => {
    await repetir(page, ["longa"]);
    for (const problema of PROBLEMAS) await expect(celula(page, problema)).toHaveText(/^Falha/);
    await expect(page.locator("#palpite")).toHaveText("0 de 3");
    await expect(page.getByRole("status")).toHaveText(
      /^Nenhum dos três problemas foi resolvido\. .* A senha mais longa não mudou nada aqui:/,
    );
  });

  for (const [nome, [virus, phishing, esquecida]] of SOZINHAS) {
    test(`só com "${PROTECOES[nome]}", a tabela mostra o efeito dela`, async ({ page }) => {
      await repetir(page, [nome]);
      await expect(celula(page, "virus")).toHaveText(virus);
      await expect(celula(page, "phishing")).toHaveText(phishing);
      await expect(celula(page, "esquecida")).toHaveText(esquecida);
    });
  }

  test("com todas, a tabela e o visor batem com as regras de protecoes.js", async ({ page }) => {
    await repetir(page, ["longa", "atualizar", "endereco", "duas", "papel"]);
    const { efeitos, resolvidos, status } = avaliarProtecoes({
      longa: true,
      atualizar: true,
      endereco: true,
      duas: true,
      papel: true,
    });
    for (const problema of PROBLEMAS) {
      const { fim, rotulo, texto } = efeitos[problema];
      await expect(celula(page, problema)).toHaveText(`${rotulo}${texto}`);
      await expect(celula(page, problema)).toHaveAttribute("data-fim", fim);
    }
    await expect(page.locator("#palpite")).toHaveText(`${resolvidos} de 3`);
    await expect(page.getByRole("status")).toHaveText(status);
    // Controle das regras: o vírus só diminui, e os outros dois se resolvem.
    await expect(celula(page, "virus")).toHaveText(/^Ajuda/);
    await expect(page.locator("#palpite")).toHaveText("2 de 3");
  });

  test("a coluna do cofre forte sozinho não muda com as proteções", async ({ page }) => {
    await repetir(page, ["endereco", "papel"]);
    const sozinho = page.getByRole("row").getByRole("cell").nth(0);
    await expect(sozinho).toHaveText("FalhaVazam todas as senhas");
    await expect(celula(page, "phishing")).toHaveText(/^Resolve/);
  });
});

// ---------------------------------------------------------------------------
// MOVIMENTO
// ---------------------------------------------------------------------------

test.describe("nível 5: sem movimento reduzido", () => {
  test.use({ reducedMotion: "no-preference" });

  test("a Dora tenta lembrar a senha no visor, e o botão pula para o fim", async ({ page }) => {
    await page.goto("/nivel-5");
    await page.getByLabel("Senha mestra esquecida").check();
    await page.getByRole("button", { name: "Ver o que acontece" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "atacando");
    await expect(page.locator("#status")).toHaveText("A Dora tenta lembrar a senha mestra.");
    await expect(page.locator("#palpite")).toHaveText("era com rede?");
    // O aro gira 24° por letra da tentativa: 13 letras, -312°.
    expect(await page.locator("#aro").evaluate((aro) => aro.style.transform)).toBe(
      "rotate(-312deg)",
    );
    await page.getByRole("button", { name: "Pular para o fim" }).click();
    // A encenação inteira leva uns 2 s; o pulo termina na pausa da tentativa em curso.
    await expect(page.locator("body")).toHaveAttribute("data-fase", "resistiu", { timeout: 1000 });
    await expect(page.locator("#palpite")).toHaveText("não abriu");
  });

  test("trocar de problema no meio da encenação descarta o resultado dela", async ({ page }) => {
    // Com o relógio da página parado, a encenação só anda quando o teste manda.
    await page.clock.install();
    await page.goto("/nivel-5");
    await expect(page.locator("#acao")).toBeEnabled();
    await page.clock.pauseAt(Date.now() + 60_000);
    await page.getByRole("button", { name: "Ver o que acontece" }).click();
    await expect(page.locator("#palpite")).toHaveText("senha certa");

    await page.getByLabel("Senha mestra esquecida").check();
    await page.clock.runFor(5000);
    await expect(page.locator("body")).toHaveAttribute("data-fase", "fechado");
    await expect(page.locator("body")).not.toHaveAttribute("data-vazou");
    await expect(page.locator("#palpite")).toHaveText("senha?");
    await expect(page.locator("#status")).toHaveText("Em qual deles a criptografia falha?");

    // Controle: sem a troca, o mesmo tempo leva a encenação do vírus até o fim.
    await page.getByLabel("Vírus no computador").check();
    await page.getByRole("button", { name: "Ver o que acontece" }).click();
    await expect(page.locator("#palpite")).toHaveText("senha certa");
    await page.clock.runFor(5000);
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
  });
});

// ---------------------------------------------------------------------------
// SEM JAVASCRIPT
// ---------------------------------------------------------------------------

test("sem JavaScript, o botão fica desabilitado e o resto se lê (RF-02)", async ({ browser }) => {
  const contexto = await browser.newContext({ javaScriptEnabled: false });
  const page = await contexto.newPage();
  await page.goto("/nivel-5");
  await expect(page.getByRole("button", { name: "Ver o que acontece" })).toBeDisabled();
  // Pelo texto desenhado: com o JavaScript desligado por emulação, o Chromium do Playwright mostra
  // o <noscript>, mas o deixa fora do textContent do parágrafo.
  await expect(page.locator("#status")).toHaveText(
    "Esta parte roda no seu navegador e precisa de JavaScript. Com ele ligado, recarregue a página.",
    { useInnerText: true },
  );
  // A tabela se lê sem JavaScript: o cofre forte sozinho falha nos três.
  await expect(page.getByRole("table")).toBeVisible();
  await expect(celula(page, "virus")).toHaveText("a testar");
  await expect(page.locator("code[data-codigo='nivel-5/erro']")).toBeVisible();
  await expect(page.locator("#vazada")).toBeHidden();
  const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
  for (const senha of SENHAS) await expect(folha).not.toContainText(senha);
  await contexto.close();
});

test("o papel sem JavaScript é o mesmo que o JavaScript embaralha", async ({ browser, page }) => {
  const contexto = await browser.newContext({ javaScriptEnabled: false });
  const semJs = await contexto.newPage();
  await semJs.goto("/nivel-5");
  const estatico = await semJs.locator("#folha").innerText();
  await contexto.close();
  await page.goto("/nivel-5");
  await expect(page.locator("#acao")).toBeEnabled();
  expect(await page.locator("#folha").innerText()).toBe(estatico);
});
