/**
 * @file Nível 2, Base64 (spec 002, RF-06): abrir o cofre, disfarçar o arquivo e ver os bits.
 *
 * Na etapa "Atacar", testar senhas não abre o cofre, porque o Base64 não tem chave, e desfazer
 * abre sem pedir senha nenhuma. Na etapa "Disfarçar", o atacante desfaz cada um dos quatro
 * disfarces e mostra os passos. Na seção dos bits, cada palavra mostra os mesmos 24 bits em três
 * letras e em quatro. A página tem duas regiões de status, a do cofre (`#status`) e a dos bits
 * (`#resumo`); os testes as acham pelo `id`. O que vale em toda página (CSP, rede, axe, 360 px,
 * foco) fica no `e2e/geral.spec.js`.
 */

// @ts-check

import { expect, test } from "@playwright/test";

// ---------------------------------------------------------------------------
// DADOS
// ---------------------------------------------------------------------------

// As senhas da Dora, escritas aqui e não lidas de `public/js/dados/arquivos.js`.
const SENHAS = ["Lua-cheia-47", "cafe.com.bolo", "Meia9furada", "rede&sombra22"];

// O arquivo das contas tem 245 bytes: 328 letras em Base64, 440 em Base64 duas vezes e 490 em
// hexadecimal. Os passos e as tentativas seguem a ordem das ferramentas do atacante (disfarce.js).
const DISFARCES = [
  { rotulo: "Base64", letras: "328", passos: "Base64", tentativas: "2 tentativas" },
  {
    rotulo: "Base64 duas vezes",
    letras: "440",
    passos: "Base64, depois Base64",
    tentativas: "5 tentativas",
  },
  { rotulo: "Hexadecimal", letras: "490", passos: "hexadecimal", tentativas: "1 tentativa" },
  {
    rotulo: "De trás para a frente, em Base64",
    letras: "328",
    passos: "Base64, depois de trás para a frente",
    tentativas: "6 tentativas",
  },
];

// As palavras da seção dos bits, com os 24 bits e o Base64 escritos aqui.
const PALAVRAS = [
  { palavra: "Sol", bits: "010100110110111101101100", saida: "U29s" },
  { palavra: "Mar", bits: "010011010110000101110010", saida: "TWFy" },
  { palavra: "Rio", bits: "010100100110100101101111", saida: "Umlv" },
];

// Um tempo medido, com a unidade colada por espaço sem quebra.
const TEMPO = "(?:menos de )?[\\d,]+\\xa0(?:ms|s|min)";

// O status da etapa "Atacar" depois de desfazer o Base64.
const VOLTOU = new RegExp(
  `^Voltou ao normal em ${TEMPO}, na média de 2\\.000 repetições neste aparelho\\. Nenhuma senha foi pedida\\.`,
);

/**
 * O status da etapa "Disfarçar" depois do ataque, com os passos dados.
 *
 * @param {string} passos Os passos, como "Base64, depois Base64".
 * @returns {RegExp} A expressão do status inteiro.
 */
const desfeito = (passos) =>
  new RegExp(
    `^Desfeito em ${TEMPO} neste aparelho: ${passos}\\. O disfarce muda a aparência, mas não pede nada que só a Dora saiba\\.$`,
  );

// ---------------------------------------------------------------------------
// ETAPA 1: ATACAR
// ---------------------------------------------------------------------------

test.describe("nível 2: abrir o cofre", () => {
  test.use({ reducedMotion: "reduce" });

  test("testar senhas não abre: o Base64 não usa chave", async ({ page }) => {
    await page.goto("/nivel-2");
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    await expect(page.locator("#contagem")).toHaveText("328 letras embaralhadas");
    await page.getByLabel("Testar senhas, uma a uma").check();
    await page.getByRole("button", { name: "Abrir o cofre" }).click();

    await expect(page.locator("body")).toHaveAttribute("data-fase", "resistiu");
    await expect(page.locator("#palpite")).toHaveText("sem chave");
    await expect(page.locator("#status")).toHaveText(
      "Não há senha para testar. A tranca é um desenho: o Base64 não usa chave nenhuma. Tente só desfazer.",
    );
    for (const senha of SENHAS) await expect(folha).not.toContainText(senha);
  });

  test("desfazer o Base64 abre o cofre sem pedir senha", async ({ page }) => {
    await page.goto("/nivel-2");
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    // Fechado, o papel não mostra senha nenhuma: é o que torna o "abre" abaixo uma mudança.
    for (const senha of SENHAS) await expect(folha).not.toContainText(senha);
    await page.getByLabel("Desfazer o Base64").check();
    await page.getByRole("button", { name: "Abrir o cofre" }).click();

    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    await expect(page.locator("#palpite")).toHaveText("aberto");
    await expect(page.locator("#status")).toHaveText(VOLTOU);
    await expect(page.getByRole("button", { name: "Abrir de novo" })).toBeVisible();
    for (const senha of SENHAS) await expect(folha).toContainText(senha);
    // O papel revelado diz ao leitor de tela o que é usuário e o que é senha.
    await expect(folha.getByRole("listitem").first()).toHaveText(
      "Banco Girândolausuário: dora.exemplo, senha: Lua-cheia-47",
    );
  });

  test("o resultado sai na região de status do cofre, que o leitor de tela anuncia", async ({
    page,
  }) => {
    await page.goto("/nivel-2");
    await expect(page.locator("#status")).toHaveRole("status");
    await expect(page.locator("#status")).toHaveText("Repare na tranca antes de escolher.");
  });

  test("voltar à etapa 1 reescreve a introdução: o Base64 guarda, não embaralha", async ({
    page,
  }) => {
    await page.goto("/nivel-2");
    await page.getByRole("button", { name: "2. Disfarçar" }).click();
    await expect(page.locator("#intro")).toHaveText(/^Agora o arquivo é seu\./);
    await page.getByRole("button", { name: "1. Atacar" }).click();
    await expect(page.locator("#intro")).toHaveText(
      "Dora guardou o arquivo em Base64, e de fora não dá para ler nada. Como você abriria?",
    );
  });

  test("trocar de escolha depois de abrir fecha e embaralha de novo", async ({ page }) => {
    await page.goto("/nivel-2");
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    await page.getByLabel("Desfazer o Base64").check();
    await page.getByRole("button", { name: "Abrir o cofre" }).click();
    await expect(folha).toContainText(SENHAS[0] ?? "");
    await page.getByLabel("Testar senhas, uma a uma").check();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "fechado");
    await expect(page.locator("#palpite")).toHaveText("base64");
    for (const senha of SENHAS) await expect(folha).not.toContainText(senha);
  });
});

// ---------------------------------------------------------------------------
// ETAPA 2: DISFARÇAR
// ---------------------------------------------------------------------------

test.describe("nível 2: disfarçar o arquivo", () => {
  test.use({ reducedMotion: "reduce" });

  test.beforeEach(async ({ page }) => {
    await page.goto("/nivel-2");
    await page.getByRole("button", { name: "2. Disfarçar" }).click();
    await expect(page.getByRole("button", { name: "2. Disfarçar" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  for (const disfarce of DISFARCES) {
    test(`o atacante desfaz "${disfarce.rotulo}" e mostra os passos`, async ({ page }) => {
      const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
      await page.getByLabel(disfarce.rotulo, { exact: true }).check();
      await expect(page.locator("#contagem")).toHaveText(`${disfarce.letras} letras embaralhadas`);
      await expect(page.locator("#palpite")).toHaveText("disfarçado");
      for (const senha of SENHAS) await expect(folha).not.toContainText(senha);
      await page.getByRole("button", { name: "Disfarçar e deixar atacar" }).click();

      await expect(page.locator("#status")).toHaveText(desfeito(disfarce.passos));
      await expect(page.locator("#contagem")).toHaveText(disfarce.tentativas);
      await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
      await expect(page.getByRole("button", { name: "Atacar de novo" })).toBeVisible();
      for (const senha of SENHAS) await expect(folha).toContainText(senha);
    });
  }
});

// ---------------------------------------------------------------------------
// TRÊS LETRAS VIRAM QUATRO
// ---------------------------------------------------------------------------

test.describe("nível 2: os bits", () => {
  for (const { palavra, bits, saida } of PALAVRAS) {
    test(`${palavra} mostra os mesmos 24 bits em três letras e em ${saida}`, async ({ page }) => {
      await page.goto("/nivel-2");
      // Começa por outra palavra, para o clique em "Sol" também mudar alguma coisa.
      const outra = palavra === "Sol" ? "Mar" : "Sol";
      await page.getByRole("button", { name: outra, exact: true }).click();
      await page.getByRole("button", { name: palavra, exact: true }).click();

      await expect(page.getByRole("button", { name: palavra, exact: true })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(page.getByRole("button", { name: outra, exact: true })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
      await expect(page.locator(".fileira.tres strong")).toHaveText([...palavra]);
      await expect(page.locator(".fileira.quatro strong")).toHaveText([...saida]);
      await expect(page.locator(".fileira.tres i")).toHaveText([...bits]);
      await expect(page.locator(".fileira.quatro i")).toHaveText([...bits]);
      await expect(page.locator("#resumo")).toHaveText(
        `${palavra} vira ${saida}. São os mesmos 24 bits, na mesma ordem: só mudou onde cortar.`,
      );
      await expect(page.locator("#resumo")).toHaveRole("status");
    });
  }

  test("cada bit do Base64 leva a cor da letra de onde veio", async ({ page }) => {
    await page.goto("/nivel-2");
    await page.getByRole("button", { name: "Rio", exact: true }).click();
    const origens = await page
      .locator(".fileira.quatro i")
      .evaluateAll((bits) => bits.map((bit) => bit.getAttribute("data-letra")).join(""));
    expect(origens).toBe("000000001111111122222222");
  });
});

// ---------------------------------------------------------------------------
// ANIMAÇÃO E SEM JAVASCRIPT
// ---------------------------------------------------------------------------

test.describe("nível 2: animação", () => {
  test.use({ reducedMotion: "no-preference" });

  test("mostra cada passo do atacante no visor, e o botão pula para o fim", async ({ page }) => {
    await page.goto("/nivel-2");
    await page.getByRole("button", { name: "2. Disfarçar" }).click();
    await page.getByLabel("De trás para a frente, em Base64").check();
    await page.getByRole("button", { name: "Disfarçar e deixar atacar" }).click();

    await expect(page.locator("body")).toHaveAttribute("data-fase", "atacando");
    await expect(page.locator("#status")).toHaveText("O atacante está testando as ferramentas.");
    await expect(page.locator("#palpite")).toHaveText("base64");
    await expect(page.locator("#palpite")).toHaveText("invertendo");
    await page.getByRole("button", { name: "Pular para o fim" }).click();
    await expect(page.locator("#status")).toHaveText(
      desfeito("Base64, depois de trás para a frente"),
    );
    await expect(page.locator("#palpite")).toHaveText("aberto");
  });

  test("o pulo chega ao fim antes de mostrar todos os passos", async ({ page }) => {
    await page.goto("/nivel-2");
    await page.getByRole("button", { name: "2. Disfarçar" }).click();
    await page.getByLabel("Base64 duas vezes").check();
    await page.getByRole("button", { name: "Disfarçar e deixar atacar" }).click();
    await expect(page.locator("#palpite")).toHaveText("base64");
    await page.getByRole("button", { name: "Pular para o fim" }).click();
    // Dois passos de 700 ms levariam 1,4 s; o pulo termina no passo em que está.
    await expect(page.locator("#status")).toHaveText(desfeito("Base64, depois Base64"), {
      timeout: 1000,
    });
  });

  test("as senhas aparecem no papel aos poucos depois de abrir", async ({ page }) => {
    await page.goto("/nivel-2");
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    await page.getByLabel("Desfazer o Base64").check();
    await page.getByRole("button", { name: "Abrir o cofre" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    // Logo depois de abrir, a revelação ainda espera a porta: nenhuma senha inteira à vista.
    await expect(folha).not.toContainText(SENHAS[0] ?? "");
    for (const senha of SENHAS) await expect(folha).toContainText(senha);
  });

  test("trocar de escolha no meio da revelação fecha o cofre sem mostrar as senhas", async ({
    page,
  }) => {
    // Com o relógio da página parado, a revelação só anda quando o teste manda.
    await page.clock.install();
    await page.goto("/nivel-2");
    await expect(page.locator("#acao")).toBeEnabled();
    await page.clock.pauseAt(Date.now() + 60_000);
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    const embaralhado = await folha.innerText();
    await page.getByLabel("Desfazer o Base64").check();
    await page.getByRole("button", { name: "Abrir o cofre" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    // A revelação já começou: metade das letras apareceu.
    await page.clock.runFor(950);
    await expect(folha).toContainText("Banco G");

    await page.getByLabel("Testar senhas, uma a uma").check();
    await page.clock.runFor(3000);
    expect(await folha.innerText()).toBe(embaralhado);

    // Controle: sem a troca, o mesmo tempo revela as contas inteiras.
    await page.getByLabel("Desfazer o Base64").check();
    await page.getByRole("button", { name: "Abrir o cofre" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    await page.clock.runFor(3000);
    for (const senha of SENHAS) await expect(folha).toContainText(senha);
  });
});

test("sem JavaScript, o botão fica desabilitado e o resto se lê (RF-02)", async ({ browser }) => {
  const contexto = await browser.newContext({ javaScriptEnabled: false });
  const page = await contexto.newPage();
  await page.goto("/nivel-2");
  await expect(page.getByRole("button", { name: "Abrir o cofre" })).toBeDisabled();
  // Pelo texto desenhado: com o JavaScript desligado por emulação, o Chromium do Playwright mostra
  // o <noscript>, mas o deixa fora do textContent do parágrafo.
  await expect(page.locator("#status")).toHaveText(
    "Esta parte roda no seu navegador e precisa de JavaScript. Com ele ligado, recarregue a página.",
    { useInnerText: true },
  );
  const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
  await expect(folha).toContainText("QmFuY28gR2lyw6JuZG9sYTsg");
  for (const senha of SENHAS) await expect(folha).not.toContainText(senha);
  await expect(page.locator(".fileira.quatro strong")).toHaveText(["U", "2", "9", "s"]);
  await expect(page.locator('[data-codigo="nivel-2/erro"]')).toBeVisible();
  await contexto.close();
});
