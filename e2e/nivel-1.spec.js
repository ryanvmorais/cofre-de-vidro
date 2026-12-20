/**
 * @file Nível 1, texto puro (spec 002, RF-05): levar um arquivo e esconder o das contas.
 *
 * Na etapa "Atacar", só o arquivo das contas mostra as senhas. Na etapa "Esconder", cada disfarce
 * e todos juntos são achados pela busca, e sem disfarce o status diz que nada foi escondido. O
 * resultado sai na região de status (RNF-05). A câmera lenta é pulada com movimento reduzido e
 * pelo botão "Pular para o fim". O que vale em toda página (CSP, rede, axe, 360 px, foco, página
 * sem JavaScript) fica no `e2e/geral.spec.js`.
 */

// @ts-check

import { expect, test } from "@playwright/test";

// ---------------------------------------------------------------------------
// DADOS
// ---------------------------------------------------------------------------

// As senhas da Dora, escritas aqui e não lidas de `public/js/dados/arquivos.js`.
const SENHAS = ["Lua-cheia-47", "cafe.com.bolo", "Meia9furada", "rede&sombra22"];

// Os arquivos da pasta e uma linha que só o papel de cada um tem.
const ARQUIVOS = [
  { nome: "mercado.txt", linha: "Farinha de trigo" },
  { nome: "bolo.txt", linha: "Cenoura" },
  { nome: "contas.txt", linha: "Banco Girândola" },
  { nome: "viagem.txt", linha: "Chapada" },
];

// Os disfarces, pelo rótulo da caixa, e o que o status diz de cada um sozinho.
const DISFARCES = [
  { rotulo: "Trocar o nome para bolo.txt", efeito: "o nome novo não segurou nada" },
  { rotulo: "Guardar dez pastas abaixo", efeito: "as dez pastas não seguraram nada" },
  { rotulo: "Marcar como oculto", efeito: "a marca de oculto não segurou nada" },
  { rotulo: "Misturar com 5.000 arquivos", efeito: "os 5.000 arquivos não seguraram nada" },
];

// O status do fim da busca: a posição, o total e o tempo medido, com a unidade colada.
const ACHOU =
  /^Achou no arquivo ([\d.]+) de ([\d.]+), em (menos de )?[\d,]+\xa0(ms|s|min) neste aparelho\. /;

/**
 * Lê um número escrito em português, com ponto nos milhares.
 *
 * @param {string | undefined} texto O número escrito.
 * @returns {number} O número.
 */
const lerNumero = (texto) => Number((texto ?? "").replaceAll(".", ""));

// ---------------------------------------------------------------------------
// ETAPA 1: ATACAR
// ---------------------------------------------------------------------------

test.describe("nível 1: levar um arquivo", () => {
  test.use({ reducedMotion: "reduce" });

  for (const arquivo of ARQUIVOS) {
    test(`levar ${arquivo.nome} abre o cofre e mostra o papel dele`, async ({ page }) => {
      await page.goto("/nivel-1");
      // Exato: "bolo.txt" também está no rótulo do disfarce "Trocar o nome para bolo.txt".
      await page.getByLabel(arquivo.nome, { exact: true }).check();
      const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
      // O papel se lê pelo vidro antes de abrir: é a lição do nível.
      await expect(folha).toContainText(arquivo.linha);
      await page.getByRole("button", { name: "Levar este arquivo" }).click();

      await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
      await expect(page.locator("#palpite")).toHaveText(arquivo.nome);
      await expect(page.getByRole("button", { name: "Levar de novo" })).toBeVisible();
      const status = page.getByRole("status");
      if (arquivo.nome === "contas.txt") {
        for (const senha of SENHAS) await expect(folha).toContainText(senha);
        await expect(status).toHaveText(/^Quatro senhas num clique\./);
      } else {
        for (const senha of SENHAS) await expect(folha).not.toContainText(senha);
        await expect(status).toHaveText(/^Nenhuma senha neste papel\./);
      }
    });
  }

  test("o papel separa os campos para o leitor de tela, sem mostrar nada a mais", async ({
    page,
  }) => {
    await page.goto("/nivel-1");
    const linha = page.locator("#folha li").first();
    await expect(linha).toHaveText("Farinha de trigo2 kg, corredor 3");
    await page.getByLabel("contas.txt", { exact: true }).check();
    await expect(linha).toHaveText("Banco Girândolausuário: dora.exemplo, senha: Lua-cheia-47");
    const escondidos = linha.locator(".oculto");
    await expect(escondidos).toHaveCount(2);
    for (const escondido of await escondidos.all()) {
      await expect(escondido).toHaveCSS("position", "absolute");
      await expect(escondido).toHaveCSS("width", "1px");
      await expect(escondido).toHaveCSS("white-space", "pre");
      await expect(escondido).toHaveCSS("clip-path", "inset(50%)");
    }
    // A etapa "Esconder" mostra as mesmas contas.
    await page.getByRole("button", { name: "2. Esconder" }).click();
    await expect(linha).toHaveText("Banco Girândolausuário: dora.exemplo, senha: Lua-cheia-47");
  });

  test("trocar de arquivo depois de abrir fecha o cofre de novo", async ({ page }) => {
    await page.goto("/nivel-1");
    await page.getByRole("button", { name: "Levar este arquivo" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    await page.getByLabel("bolo.txt", { exact: true }).check();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "fechado");
    await expect(page.getByRole("status")).toHaveText(/^O papel aparece através do vidro\./);
  });
});

// ---------------------------------------------------------------------------
// ETAPA 2: ESCONDER
// ---------------------------------------------------------------------------

test.describe("nível 1: esconder o arquivo", () => {
  test.use({ reducedMotion: "reduce" });

  test.beforeEach(async ({ page }) => {
    await page.goto("/nivel-1");
    await page.getByRole("button", { name: "2. Esconder" }).click();
    await expect(page.getByRole("button", { name: "2. Esconder" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("a etapa põe a pessoa no lugar da Dora, com a palavra entre aspas tipográficas", async ({
    page,
  }) => {
    // As aspas curvas são a tipografia escolhida para o texto da página; aqui, por escape.
    await expect(page.locator("#intro")).toHaveText(
      "Agora você está no lugar da Dora. Esconda o arquivo como quiser, e o atacante procura pela palavra \u{201c}senha\u{201d}.",
    );
  });

  for (const disfarce of DISFARCES) {
    test(`a busca acha o arquivo com "${disfarce.rotulo}"`, async ({ page }) => {
      const nome = disfarce.rotulo.startsWith("Trocar") ? "bolo.txt" : "contas.txt";
      await expect(page.locator("#palpite")).toHaveText("contas.txt");
      await page.getByLabel(disfarce.rotulo).check();
      // Em repouso, o visor já mostra o nome com que o arquivo foi guardado.
      await expect(page.locator("#palpite")).toHaveText(nome);
      await page.getByRole("button", { name: "Esconder e deixar procurar" }).click();

      const status = page.getByRole("status");
      await expect(status).toHaveText(ACHOU);
      await expect(status).toContainText(
        `A busca lê o conteúdo, então ${disfarce.efeito}: esconder não é trancar.`,
      );
      const [, posicao, total] = ACHOU.exec((await status.textContent()) ?? "") ?? [];
      const multidao = disfarce.rotulo.startsWith("Misturar");
      expect(lerNumero(total)).toBe(multidao ? 5000 : 40);
      // O arquivo das contas cai entre 55% e 95% da pilha (esconderijo.js).
      expect(lerNumero(posicao)).toBeGreaterThan(lerNumero(total) * 0.55);
      expect(lerNumero(posicao)).toBeLessThanOrEqual(Math.ceil(lerNumero(total) * 0.95));
      await expect(page.locator("#palpite")).toHaveText(nome);
      await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    });
  }

  test("a busca acha o arquivo com os quatro disfarces juntos", async ({ page }) => {
    for (const disfarce of DISFARCES) await page.getByLabel(disfarce.rotulo).check();
    await expect(page.locator("#contagem")).toHaveText("5.000 arquivos fictícios para procurar");
    await page.getByRole("button", { name: "Esconder e deixar procurar" }).click();
    await expect(page.getByRole("status")).toHaveText(ACHOU);
    await expect(page.getByRole("status")).toContainText(
      "o nome novo, as dez pastas, a marca de oculto e os 5.000 arquivos não seguraram nada: esconder não é trancar.",
    );
    await expect(page.locator("#palpite")).toHaveText("bolo.txt");
  });

  test("sem disfarce, o status diz que nada foi escondido", async ({ page }) => {
    await expect(page.locator("#contagem")).toHaveText("40 arquivos fictícios para procurar");
    await page.getByRole("button", { name: "Esconder e deixar procurar" }).click();
    await expect(page.getByRole("status")).toHaveText(ACHOU);
    await expect(page.getByRole("status")).toContainText(
      "Você ainda não escondeu nada. Marque uma opção e tente de novo.",
    );
    // A contagem fica no arquivo em que a busca parou.
    await expect(page.locator("#contagem")).toHaveText(/^Arquivo [\d.]+ de 40$/);
  });
});

// ---------------------------------------------------------------------------
// CÂMERA LENTA E SEM JAVASCRIPT
// ---------------------------------------------------------------------------

test.describe("nível 1: câmera lenta", () => {
  test.use({ reducedMotion: "no-preference" });

  test("mostra a busca arquivo a arquivo, e o botão pula para o fim", async ({ page }) => {
    await page.goto("/nivel-1");
    await page.getByRole("button", { name: "2. Esconder" }).click();
    await page.getByLabel("Misturar com 5.000 arquivos").check();
    await page.getByRole("button", { name: "Esconder e deixar procurar" }).click();

    await expect(page.locator("body")).toHaveAttribute("data-fase", "atacando");
    await expect(page.getByRole("status")).toHaveText("Busca em câmera lenta.");
    await expect(page.locator("#contagem")).toHaveText(/^Arquivo [\d.]+ de 5\.000$/);
    await page.getByRole("button", { name: "Pular para o fim" }).click();
    // A câmera inteira leva uns 6 s; o pulo chega ao fim bem antes de 1 s.
    await expect(page.getByRole("status")).toHaveText(ACHOU, { timeout: 1000 });
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    await expect(page.getByRole("button", { name: "Procurar de novo" })).toBeVisible();
  });
});

test("sem JavaScript, o botão fica desabilitado e o status avisa (RF-02)", async ({ browser }) => {
  const contexto = await browser.newContext({ javaScriptEnabled: false });
  const page = await contexto.newPage();
  await page.goto("/nivel-1");
  await expect(page.getByRole("button", { name: "Levar este arquivo" })).toBeDisabled();
  // Pelo texto desenhado: com o JavaScript desligado por emulação, o Chromium do Playwright mostra
  // o <noscript>, mas o deixa fora do textContent do parágrafo.
  await expect(page.locator("#status")).toHaveText(
    "Esta parte roda no seu navegador e precisa de JavaScript. Com ele ligado, recarregue a página.",
    { useInnerText: true },
  );
  await expect(page.getByRole("list", { name: "Papel dentro do cofre" })).toContainText(
    "Farinha de trigo",
  );
  // Também sem JavaScript os campos chegam separados ao leitor de tela.
  await expect(page.locator("#folha li")).toHaveText([
    "Farinha de trigo2 kg, corredor 3",
    "Café torrado500 g, corredor 5",
    "Banana-prata1 dúzia, na feira",
    "Sabão em pó1 caixa, corredor 8",
  ]);
  await expect(page.locator('[data-codigo="nivel-1/erro"]')).toBeVisible();
  await contexto.close();
});
