/**
 * @file Nível 4, Argon2id (spec 002, RF-09, RF-10, RF-03): atacar os dois cofres em velocidade
 * real, preencher a tabela de custos e adulterar o arquivo cifrado.
 *
 * Os ataques são de verdade: cada palpite vai ao Worker do Argon2id (19 MiB, 2 passadas), e a
 * página tenta o AES-GCM. O cofre da Dora cai no palpite 237, numa rodada inteira em velocidade
 * real; o do Caio é atacado com "Pular para o fim", que estima a lista inteira com a conta. A
 * adulteração troca bits do arquivo cifrado: o AES-CTR abre com a senha mudada, o AES-GCM recusa.
 * O que vale em toda página (CSP da página, rede, axe, 360 px, foco) fica no `e2e/geral.spec.js`.
 */

// @ts-check

import { expect, test } from "@playwright/test";

// ---------------------------------------------------------------------------
// DADOS
// ---------------------------------------------------------------------------

// As senhas das contas da Dora, escritas aqui e não lidas dos arquivos do site.
const SENHAS_DA_DORA = ["Lua-cheia-47", "cafe.com.bolo", "Meia9furada", "rede&sombra22"];

// A senha do banco com o último bit do 1º e do 5º byte trocados: L (4C) vira M (4D) e c (63)
// vira b (62). Calculada à mão, e não pela mesma função da página.
const BANCO_ADULTERADO = "Mua-bheia-47";

// Um tempo medido ou estimado, com a unidade colada por espaço sem quebra.
const TEMPO = "(?:menos de )?[\\d.,]+\\xa0(?:ms|s|min)";

// O que o status diz quando o navegador não roda a criptografia da página (RF-03).
const ERRO =
  "O ataque não rodou: este navegador não oferece a criptografia que a página usa. Abra a página num navegador atualizado.";

// O que o status diz quando o Worker não responde ao primeiro pedido, e o prazo dele (RF-03). O
// prazo é escrito aqui, e não lido da página: mudá-lo pede uma medida nova.
const SEM_RESPOSTA =
  "O cálculo do Argon2id não respondeu, e a página parou de esperar. Tente de novo: ele recomeça do zero.";
const PRAZO_MS = 20_000;

// O script do Worker, que os testes do prazo calam ou atrasam.
const TRABALHADOR = "**/js/argon2-trabalhador.js";

// Os textos do fim de cada ataque, sem a frase do tempo.
const DORA_CAIU =
  "O Argon2id atrasou o ataque, mas a senha estava na lista. Tente o cofre do Caio.";
const CAIO_RESISTIU =
  "A tranca é a mesma da Dora. O que mudou foi a senha: cinco palavras sorteadas.";

// Uma rodada inteira de 237 palpites de Argon2id leva dezenas de segundos, mais no CI.
const RODADA_INTEIRA_MS = 240_000;

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

/**
 * Passa a anotar, na página, cada texto que o visor mostra.
 *
 * @param {import("@playwright/test").Page} page A página do nível 4, já carregada.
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
 * @param {import("@playwright/test").Page} page A página do nível 4.
 * @returns {Promise<string[]>} Os textos, na ordem.
 */
const vistosNoVisor = async (page) => {
  const vistos = await page.evaluate(
    () => /** @type {string[]} */ (/** @type {{ vistos?: string[] }} */ (window).vistos ?? []),
  );
  return vistos.filter((texto) => texto !== "senha?");
};

/**
 * Vai à etapa "Adulterar", escolhe a cifra e espera os bytes do arquivo aparecerem.
 *
 * @param {import("@playwright/test").Page} page A página do nível 4, já carregada.
 * @param {"AES-CTR" | "AES-GCM"} modo A cifra.
 * @returns {Promise<void>} Resolve com os doze bytes escritos.
 */
const irParaAdulterar = async (page, modo) => {
  await page.getByRole("button", { name: "2. Adulterar" }).click();
  await page
    .getByLabel(modo === "AES-CTR" ? "AES-CTR, sem conferência" : "AES-GCM, com conferência")
    .check();
  await expect(page.locator("#bytes button").first()).toHaveText(/^[0-9a-f]{2}$/);
};

/**
 * Marca bytes do arquivo, pelo número de 1 a 12.
 *
 * @param {import("@playwright/test").Page} page A página do nível 4, na etapa "Adulterar".
 * @param {number[]} numeros Os bytes a marcar.
 * @returns {Promise<void>} Resolve com os bytes marcados.
 */
const trocarBytes = async (page, numeros) => {
  for (const n of numeros) {
    const byte = page.locator("#bytes button").nth(n - 1);
    await byte.click();
    await expect(byte).toHaveAttribute("aria-pressed", "true");
  }
};

/**
 * Troca o script do primeiro Worker por um que recebe os pedidos e nunca responde; os seguintes são
 * os de verdade.
 *
 * Antes de andar com o relógio até o prazo, espere `pedidos()` chegar a 1. O Firefox mostra o
 * Worker antes de pedir o script: encerrado nesse intervalo, o primeiro nunca pede, e o mudo vai
 * para o segundo, que também não responde.
 *
 * @param {import("@playwright/test").Page} page A página, antes de carregar.
 * @returns {Promise<() => number>} Diz quantos Workers a página já pediu.
 */
const calarPrimeiroWorker = async (page) => {
  let pedidos = 0;
  await page.route(TRABALHADOR, (rota) => {
    pedidos += 1;
    if (pedidos > 1) return rota.continue();
    return rota.fulfill({ contentType: "text/javascript", body: "self.onmessage = () => {};" });
  });
  return () => pedidos;
};

/**
 * Faz cada resposta do Worker passar por um código do teste antes de chegar à página. O Argon2id
 * roda de verdade.
 *
 * @param {import("@playwright/test").Page} page A página, antes de carregar.
 * @param {string} corpo O corpo de uma função que recebe a `resposta` e o `enviar` original.
 * @returns {Promise<void>} Resolve com a troca ligada.
 */
const passarRespostasPor = async (page, corpo) => {
  await page.route(TRABALHADOR, async (rota) => {
    const resposta = await rota.fetch();
    const script = await resposta.text();
    await rota.fulfill({
      response: resposta,
      body: `${script}
{
  const enviar = self.postMessage.bind(self);
  self.postMessage = (resposta) => {
    ${corpo}
  };
}
`,
    });
  });
};

/**
 * Abre o nível 4 com o relógio da página parado: o prazo só anda quando o teste manda, sem espera
 * real. O relógio do Worker não muda.
 *
 * @param {import("@playwright/test").Page} page A página.
 * @returns {Promise<void>} Resolve com a página pronta para atacar.
 */
const abrirComRelogioParado = async (page) => {
  await page.clock.install();
  await page.goto("/nivel-4");
  await expect(page.locator("#acao")).toBeEnabled();
  await page.clock.pauseAt(Date.now() + 60_000);
};

// ---------------------------------------------------------------------------
// ETAPA 1: ATACAR
// ---------------------------------------------------------------------------

test.describe("nível 4: atacar em velocidade real", () => {
  test("o cofre da Dora cai no palpite 237 e mostra as contas, com o tempo medido", async ({
    page,
  }) => {
    test.setTimeout(RODADA_INTEIRA_MS + 30_000);
    await page.goto("/nivel-4");
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    for (const senha of SENHAS_DA_DORA) await expect(folha).not.toContainText(senha);
    await expect(page.locator("#contagem")).toHaveText(
      "500 palpites, com 19 MiB de memória em cada um",
    );
    await anotarVisor(page);
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await expect(page.getByRole("button", { name: "Pular para o fim" })).toBeVisible();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto", {
      timeout: RODADA_INTEIRA_MS,
    });
    await expect(page.locator("#palpite")).toHaveText("girassol123");
    await expect(page.locator("#contagem")).toHaveText("Palpite 237 de 500");
    await expect(page.locator("#status")).toHaveText(
      new RegExp(
        `^A senha girassol123 caiu de novo\\. Foram ${TEMPO} neste aparelho, a [\\d.]+\\xa0ms por palpite\\. ${DORA_CAIU.replaceAll(".", "\\.")}$`,
      ),
    );
    // Sem câmera lenta: o visor mostrou os palpites um a um, do primeiro ao 237º.
    const vistos = await vistosNoVisor(page);
    expect(vistos[0]).toBe("senha");
    expect(new Set(vistos).size).toBe(237);
    for (const senha of SENHAS_DA_DORA) await expect(folha).toContainText(senha);
    // O ataque também preenche a tabela de custos.
    for (const celula of ["p1", "p237", "a1", "a237"]) {
      await expect(page.locator(`[data-celula="${celula}"]`)).toHaveText(new RegExp(`^${TEMPO}$`));
    }
    await expect(page.getByRole("button", { name: "Medir neste aparelho" })).toBeHidden();
  });

  test('"Pular para o fim" no cofre do Caio para o ataque e estima a lista inteira com a conta', async ({
    page,
  }) => {
    await page.goto("/nivel-4");
    await page.getByLabel("O do Caio").check();
    await anotarVisor(page);
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    // A página segue respondendo durante o ataque, e o pulo chega entre dois palpites (RNF-08).
    await expect(page.locator("#contagem")).toHaveText(/^Palpite \d+ de 500$/);
    await page.getByRole("button", { name: "Pular para o fim" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "resistiu");
    await expect(page.locator("#palpite")).toHaveText("não abriu");
    await expect(page.locator("#contagem")).toHaveText("Palpite 500 de 500");
    await expect(page.locator("#status")).toHaveText(
      new RegExp(
        `^A lista acabou, e o cofre do Caio não abriu\\. Pela conta, 500 palpites × [\\d.]+\\xa0ms = ${TEMPO} neste aparelho\\. ${CAIO_RESISTIU.replaceAll(".", "\\.")}$`,
      ),
    );
    // Parou de verdade: bem antes do fim da lista.
    expect((await vistosNoVisor(page)).length).toBeLessThan(20);
  });

  test('"Pular para o fim" no cofre da Dora estima até o palpite 237 e abre com a senha de verdade', async ({
    page,
  }) => {
    await page.goto("/nivel-4");
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await expect(page.locator("#contagem")).toHaveText(/^Palpite \d+ de 500$/);
    await page.getByRole("button", { name: "Pular para o fim" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    await expect(page.locator("#contagem")).toHaveText("Palpite 237 de 500");
    await expect(page.locator("#status")).toHaveText(
      new RegExp(
        `^A senha girassol123 caiu de novo\\. Pela conta, 237 palpites × [\\d.]+\\xa0ms = ${TEMPO} neste aparelho\\. ${DORA_CAIU.replaceAll(".", "\\.")}$`,
      ),
    );
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    for (const senha of SENHAS_DA_DORA) await expect(folha).toContainText(senha);
  });

  test("o aro do disco gira a cada palpite", async ({ page }) => {
    await page.goto("/nivel-4");
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await expect(page.locator("#contagem")).toHaveText(/^Palpite ([3-9]|\d\d+) de 500$/);
    // Lidos no mesmo instante: o palpite n gira o aro (n − 1) × 24° para trás.
    const { contagem, giro } = await page.evaluate(() => ({
      contagem: document.getElementById("contagem")?.textContent ?? "",
      giro: document.getElementById("aro")?.style.transform ?? "",
    }));
    const n = Number(/Palpite (\d+)/.exec(contagem)?.[1]);
    expect(giro).toBe(`rotate(${-(n - 1) * 24}deg)`);
    await page.getByRole("button", { name: "Pular para o fim" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
  });

  test("trocar de cofre embaralha o papel com as letras do outro", async ({ page }) => {
    await page.goto("/nivel-4");
    await expect(page.locator("#acao")).toBeEnabled();
    const daDora = await page.locator("#folha").innerText();
    await page.getByLabel("O do Caio").check();
    await expect(page.locator("#folha")).not.toHaveText(daDora);
    await page.getByLabel("O da Dora").check();
    expect(await page.locator("#folha").innerText()).toBe(daDora);
  });
});

test.describe("nível 4: movimento reduzido", () => {
  test.use({ reducedMotion: "reduce" });

  test("o ataque segue em velocidade real, e o visor só muda a cada 25 palpites", async ({
    page,
  }) => {
    await page.goto("/nivel-4");
    await anotarVisor(page);
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    // Passou dos palpites que o pulo mede: o movimento reduzido não pulou o ataque.
    await expect(page.locator("#contagem")).toHaveText("Palpite 26 de 500", { timeout: 60_000 });
    await page.getByRole("button", { name: "Pular para o fim" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    // O 1º e o 26º palpites, e depois a senha que abriu.
    expect(await vistosNoVisor(page)).toEqual(["senha", "abacaxi", "girassol123"]);
  });
});

// ---------------------------------------------------------------------------
// A TABELA DE CUSTOS
// ---------------------------------------------------------------------------

test.describe("nível 4: a tabela de custos", () => {
  test('"Medir neste aparelho" preenche os quatro tempos e some', async ({ page }) => {
    await page.goto("/nivel-4");
    const tabela = page.getByRole("table");
    await expect(tabela).toContainText("a medir");
    await expect(tabela.getByRole("row", { name: /Memória por palpite/ })).toContainText(
      "quase nenhuma",
    );
    await expect(tabela.getByRole("row", { name: /Memória por palpite/ })).toContainText("19 MiB");
    await page.getByRole("button", { name: "Medir neste aparelho" }).click();
    for (const celula of ["p1", "p237", "a1", "a237"]) {
      await expect(page.locator(`[data-celula="${celula}"]`)).toHaveText(new RegExp(`^${TEMPO}$`));
    }
    await expect(tabela).not.toContainText("a medir");
    await expect(page.locator("#medir")).toBeHidden();
  });

  test("medir pelo teclado leva o foco à tabela e conta os tempos ao leitor de tela", async ({
    page,
  }) => {
    await page.goto("/nivel-4");
    const medida = page.locator("#medida");
    await expect(medida).toHaveAttribute("aria-live", "polite");
    await expect(medida).toHaveText("");
    await page.getByRole("button", { name: "Medir neste aparelho" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#medir")).toBeHidden();
    await expect(page.getByRole("table")).toBeFocused();
    const tempos = await page.locator('[data-celula="p1"], [data-celula="a1"]').allTextContents();
    expect(tempos).toHaveLength(2);
    await expect(medida).toHaveText(
      `Medido. Um palpite leva ${tempos[0]} no nível 3 e ${tempos[1]} no nível 4.`,
    );
  });

  test("o fim de um ataque preenche a tabela sem tirar o foco de onde ele está", async ({
    page,
  }) => {
    await page.goto("/nivel-4");
    const acao = page.locator("#acao");
    await acao.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#contagem")).toHaveText(/^Palpite \d+ de 500$/);
    await page.keyboard.press("Enter");
    // O "Medir" some: a tabela foi preenchida, e o foco teve a chance de ir para ela.
    await expect(page.locator("#medir")).toBeHidden();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    await expect(acao).toBeFocused();
  });

  test("a tabela e a conta do status repetem os tempos medidos, sem o da compilação", async ({
    page,
  }) => {
    // A primeira derivação, que também compila o WebAssembly, diz ter levado 5 s; as outras, 10 ms.
    await passarRespostasPor(page, "enviar({ ...resposta, ms: resposta.id === 1 ? 5000 : 10 });");
    // O relógio da página anda 120 ms a cada leitura, e a medida do PBKDF2 o lê no começo e no
    // fim: 60 derivações em 120 ms dão 2 ms cada.
    await page.addInitScript(() => {
      let agora = 0;
      performance.now = () => (agora += 120);
      /** @type {number[]} */
      const iteracoes = [];
      Object.assign(window, { iteracoes });
      const original = crypto.subtle.deriveKey.bind(crypto.subtle);
      crypto.subtle.deriveKey = (...argumentos) => {
        iteracoes.push(/** @type {Pbkdf2Params} */ (argumentos[0]).iterations);
        return original(...argumentos);
      };
    });
    await page.goto("/nivel-4");
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await page.getByRole("button", { name: "Pular para o fim" }).click();
    // 237 × 10 ms = 2.370 ms, e 237 × 2 ms = 474 ms.
    await expect(page.locator("#status")).toContainText(
      "Pela conta, 237 palpites × 10\xa0ms = 2,4\xa0s neste aparelho.",
    );
    for (const [celula, tempo] of [
      ["p1", "2,0\xa0ms"],
      ["p237", "0,5\xa0s"],
      ["a1", "10\xa0ms"],
      ["a237", "2,4\xa0s"],
    ]) {
      await expect(page.locator(`[data-celula="${celula}"]`)).toHaveText(tempo ?? "");
    }
    // O PBKDF2 da tabela é o do cofre do nível 3, com 1.000 iterações.
    expect(await page.evaluate(() => Reflect.get(window, "iteracoes"))).toEqual(
      Array.from({ length: 60 }, () => 1000),
    );
  });
});

// ---------------------------------------------------------------------------
// ETAPA 2: ADULTERAR
// ---------------------------------------------------------------------------

test.describe("nível 4: adulterar o arquivo", () => {
  test.use({ reducedMotion: "reduce" });

  for (const modo of /** @type {const} */ (["AES-CTR", "AES-GCM"])) {
    test(`sem byte trocado, o ${modo} abre normalmente`, async ({ page }) => {
      await page.goto("/nivel-4");
      await irParaAdulterar(page, modo);
      await expect(page.locator("#contagem")).toHaveText("Nenhum byte trocado");
      await page.getByRole("button", { name: "Deixar a Dora abrir" }).click();
      await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
      await expect(page.locator("#status")).toHaveText(
        "O arquivo está como a Dora deixou, e abriu. Agora troque um byte e deixe a Dora abrir de novo.",
      );
      const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
      for (const senha of SENHAS_DA_DORA) await expect(folha).toContainText(senha);
      await expect(folha.locator(".mudou")).toHaveCount(0);
    });
  }

  test("com AES-CTR, o arquivo adulterado abre sem aviso, com a senha do banco trocada em destaque", async ({
    page,
  }) => {
    await page.goto("/nivel-4");
    await irParaAdulterar(page, "AES-CTR");
    await trocarBytes(page, [1, 5]);
    await expect(page.locator("#contagem")).toHaveText("2 bytes trocados");
    await page.getByRole("button", { name: "Deixar a Dora abrir" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    await expect(page.locator("#palpite")).toHaveText("aberto");
    await expect(page.locator("#status")).toHaveText(
      `Abriu sem reclamar, com a senha do banco trocada: era Lua-cheia-47 e virou ${BANCO_ADULTERADO}. Ninguém avisou a Dora. Repita com o AES-GCM.`,
    );
    const destaque = page.locator("#folha li").first().locator(".mudou");
    // O ", senha: " é só para o leitor de tela (nivel-1.spec.js).
    await expect(destaque).toHaveText(`, senha: ${BANCO_ADULTERADO}`);
    await expect(page.locator("#folha")).not.toContainText("Lua-cheia-47");
  });

  test("no alto contraste, que apaga o fundo, um contorno marca a senha trocada", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === "webkit", "o WebKit não tem forced-colors");
    await page.emulateMedia({ forcedColors: "active" });
    await page.goto("/nivel-4");
    await irParaAdulterar(page, "AES-CTR");
    await trocarBytes(page, [1]);
    await page.getByRole("button", { name: "Deixar a Dora abrir" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    const contornos = await page
      .locator("#folha li > *")
      .evaluateAll((campos) =>
        campos.map((campo) => [
          campo.classList.contains("mudou"),
          getComputedStyle(campo).outlineStyle,
          getComputedStyle(campo).outlineWidth,
        ]),
      );
    expect(contornos.filter(([mudou]) => mudou)).toEqual([[true, "solid", "3px"]]);
    expect(contornos.filter(([, estilo]) => estilo !== "none")).toHaveLength(1);
  });

  test("com AES-GCM, o arquivo adulterado é recusado mesmo com a senha certa", async ({ page }) => {
    await page.goto("/nivel-4");
    await irParaAdulterar(page, "AES-GCM");
    await trocarBytes(page, [1, 5]);
    await page.getByRole("button", { name: "Deixar a Dora abrir" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "resistiu");
    await expect(page.locator("#palpite")).toHaveText("recusado");
    await expect(page.locator("#status")).toHaveText(
      "A senha está certa, e mesmo assim o cofre recusou: 2 bytes mudaram. A etiqueta do AES-GCM não bateu, e a Dora sabe que o arquivo foi adulterado.",
    );
    const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
    for (const senha of SENHAS_DA_DORA) await expect(folha).not.toContainText(senha);
  });

  test('com um byte só, o status diz "1 byte mudou"', async ({ page }) => {
    await page.goto("/nivel-4");
    await irParaAdulterar(page, "AES-GCM");
    await trocarBytes(page, [7]);
    await expect(page.locator("#contagem")).toHaveText("1 byte trocado");
    await page.getByRole("button", { name: "Deixar a Dora abrir" }).click();
    await expect(page.locator("#status")).toContainText("recusou: 1 byte mudou.");
  });

  test("cada botão mostra o byte do arquivo, e trocá-lo muda o último bit", async ({ page }) => {
    await page.goto("/nivel-4");
    await irParaAdulterar(page, "AES-CTR");
    const byte = page.locator("#bytes button").nth(2);
    const antes = (await byte.textContent()) ?? "";
    await expect(byte).toHaveAttribute("aria-label", `Byte 3: ${antes}`);
    await byte.click();
    const depois = (Number.parseInt(antes, 16) ^ 1).toString(16).padStart(2, "0");
    await expect(byte).toHaveText(depois);
    await expect(byte).toHaveAttribute("aria-label", `Byte 3: ${depois}`);
    // Clicar de novo desfaz a troca.
    await byte.click();
    await expect(byte).toHaveAttribute("aria-pressed", "false");
    await expect(byte).toHaveText(antes);
  });
});

// ---------------------------------------------------------------------------
// ERROS, CSP E SEM JAVASCRIPT
// ---------------------------------------------------------------------------

test.describe("nível 4: quando o navegador não roda o Argon2id (RF-03)", () => {
  test.use({ reducedMotion: "reduce" });

  test('sem Worker, o ataque e a abertura param com o erro, e o botão vira "Tentar de novo"', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "Worker", { value: undefined });
    });
    await page.goto("/nivel-4");
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "erro");
    await expect(page.locator("#status")).toHaveText(ERRO);
    await expect(page.getByRole("button", { name: "Tentar de novo" })).toBeVisible();
    await page.getByRole("button", { name: "2. Adulterar" }).click();
    await page.getByRole("button", { name: "Deixar a Dora abrir" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "erro");
    await expect(page.locator("#status")).toHaveText(ERRO);
  });

  test("um erro que se repete some por um instante, para o leitor de tela o ler de novo", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "Worker", { value: undefined });
    });
    await abrirComRelogioParado(page);
    const status = page.locator("#status");
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    // Controle: o primeiro erro não espera nada.
    await expect(status).toHaveText(ERRO);

    await page.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "atacando");
    await page.clock.runFor(149);
    await expect(status).toHaveText("");
    await page.clock.runFor(1);
    await expect(status).toHaveText(ERRO);
    await expect(page.locator("body")).toHaveAttribute("data-fase", "erro");
  });

  test("trocar de cofre no instante entre dois erros cancela a nova tentativa", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "Worker", { value: undefined });
    });
    await abrirComRelogioParado(page);
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await page.getByRole("button", { name: "Tentar de novo" }).click();
    await page.getByLabel("O do Caio").check();
    await page.clock.runFor(1000);
    await expect(page.locator("body")).toHaveAttribute("data-fase", "fechado");
    // A tentativa cancelada escreveria "Velocidade real, um palpite por vez." por cima da dica.
    await expect(page.locator("#status")).toHaveText(
      "Desta vez não há câmera lenta: o que você vai ver é a velocidade real.",
    );
  });

  test("se a biblioteca não carrega no Worker, o ataque para com o erro", async ({ page }) => {
    await page.route("**/vendor/hash-wasm/argon2.umd.min.js", (rota) =>
      rota.fulfill({ status: 404 }),
    );
    await page.goto("/nivel-4");
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "erro");
    await expect(page.locator("#status")).toHaveText(ERRO);
  });

  test("se a biblioteca falha ao derivar, o ataque para com o erro", async ({ page }) => {
    // Uma biblioteca que carrega, mas recusa derivar, como um navegador sem WebAssembly.
    await page.route("**/vendor/hash-wasm/argon2.umd.min.js", (rota) =>
      rota.fulfill({
        contentType: "text/javascript",
        body: "self.hashwasm = { argon2id: () => Promise.reject(new Error('sem WebAssembly')) };",
      }),
    );
    await page.goto("/nivel-4");
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "erro");
    await expect(page.locator("#status")).toHaveText(ERRO);
  });
});

test("a página ignora a resposta de um pedido que não é o atual", async ({ page }) => {
  // Antes de cada resposta, chega um erro com o id do pedido anterior.
  await passarRespostasPor(
    page,
    'enviar({ id: resposta.id - 1, erro: "de outro pedido" }); enviar(resposta);',
  );
  await page.goto("/nivel-4");
  await page.getByRole("button", { name: "Atacar o cofre" }).click();
  await expect(page.locator("#contagem")).toHaveText(/^Palpite \d+ de 500$/);
  await page.getByRole("button", { name: "Pular para o fim" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
  await expect(page.locator("#palpite")).toHaveText("girassol123");
});

test.describe("nível 4: quando o Worker não responde (RF-03)", () => {
  test.use({ reducedMotion: "reduce" });

  test('o ataque para no fim do prazo, e "Tentar de novo" abre o cofre com um Worker novo', async ({
    page,
  }) => {
    const pedidos = await calarPrimeiroWorker(page);
    await abrirComRelogioParado(page);
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await expect.poll(pedidos).toBe(1);
    await expect.poll(() => page.workers().length).toBe(1);
    // Um milissegundo antes do prazo, a página ainda espera.
    await page.clock.runFor(PRAZO_MS - 1);
    await expect(page.locator("body")).toHaveAttribute("data-fase", "atacando");
    await page.clock.runFor(1);
    await expect(page.locator("body")).toHaveAttribute("data-fase", "erro");
    await expect(page.locator("#status")).toHaveText(SEM_RESPOSTA);
    // O Worker calado foi encerrado, e não ficou ocupando memória.
    await expect.poll(() => page.workers().length).toBe(0);
    expect(pedidos()).toBe(1);

    await page.clock.resume();
    await page.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(page.locator("#contagem")).toHaveText(/^Palpite \d+ de 500$/);
    await page.getByRole("button", { name: "Pular para o fim" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
    expect(pedidos()).toBe(2);
  });

  test("um Worker lento, que responde dentro do prazo, ataca até o fim sem aviso", async ({
    page,
  }) => {
    /** @type {() => void} */
    let soltar = () => {};
    const solto = new Promise((pronto) => {
      soltar = () => pronto(undefined);
    });
    await page.route(TRABALHADOR, async (rota) => {
      await solto;
      await rota.continue();
    });
    await abrirComRelogioParado(page);
    await page.getByRole("button", { name: "Atacar o cofre" }).click();
    await page.clock.runFor(PRAZO_MS - 1);
    await expect(page.locator("body")).toHaveAttribute("data-fase", "atacando");
    soltar();
    await expect(page.locator("#contagem")).toHaveText(/^Palpite \d+ de 500$/);
    // Depois da primeira resposta não há mais prazo: o ataque passa dele e segue.
    await page.clock.runFor(PRAZO_MS);
    await page.clock.resume();
    await page.getByRole("button", { name: "Pular para o fim" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
  });

  test('"Medir neste aparelho" avisa no botão, que mede no segundo clique', async ({ page }) => {
    const pedidos = await calarPrimeiroWorker(page);
    await abrirComRelogioParado(page);
    const medir = page.locator("#medir");
    const medida = page.locator("#medida");
    await medir.focus();
    await page.keyboard.press("Enter");
    await expect(medir).toHaveText("Medindo…");
    await expect(medida).toHaveText("Medindo…");
    // Enquanto mede, o botão não aceita outro clique, mas continua com o foco.
    await expect(medir).toHaveAttribute("aria-disabled", "true");
    await expect(medir).toBeFocused();
    await expect.poll(pedidos).toBe(1);
    await page.clock.runFor(PRAZO_MS);
    await expect(medir).toHaveText("Sem resposta. Tentar de novo");
    await expect(medida).toHaveText("Sem resposta. Tentar de novo");
    await expect(medir).toBeFocused();
    await page.clock.resume();
    await medir.click();
    await expect(medir).toBeHidden();
    await expect(page.locator('[data-celula="a1"]')).toHaveText(new RegExp(`^${TEMPO}$`));
  });

  test('"Deixar a Dora abrir" avisa no status, e a nova tentativa abre o arquivo', async ({
    page,
  }) => {
    const pedidos = await calarPrimeiroWorker(page);
    await abrirComRelogioParado(page);
    // A etapa já pede a chave ao abrir, para mostrar os bytes: o clique espera o mesmo Worker.
    await page.getByRole("button", { name: "2. Adulterar" }).click();
    await page.getByRole("button", { name: "Deixar a Dora abrir" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "atacando");
    await expect.poll(pedidos).toBe(1);
    await page.clock.runFor(PRAZO_MS);
    await expect(page.locator("body")).toHaveAttribute("data-fase", "erro");
    await expect(page.locator("#status")).toHaveText(SEM_RESPOSTA);
    await page.clock.resume();
    await page.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
  });
});

test("o WebAssembly roda no Worker com os cabeçalhos da hospedagem, sem violar a CSP", async ({
  page,
}) => {
  /** @type {string[]} */
  const avisos = [];
  page.on("console", (mensagem) => {
    if (/content.security.policy/i.test(mensagem.text())) avisos.push(mensagem.text());
  });
  page.on("pageerror", (erro) => avisos.push(erro.message));
  await page.addInitScript(() => {
    /** @type {string[]} */
    const violacoes = [];
    Object.defineProperty(window, "__violacoes", { value: violacoes });
    document.addEventListener("securitypolicyviolation", (e) => {
      violacoes.push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  const resposta = await page.goto("/nivel-4");
  // Sem os cabeçalhos, o Worker não teria política nenhuma, e o teste passaria sem provar nada.
  expect(resposta?.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  await page.getByRole("button", { name: "Atacar o cofre" }).click();
  await expect(page.locator("#contagem")).toHaveText(/^Palpite \d+ de 500$/);
  await page.getByRole("button", { name: "Pular para o fim" }).click();
  // O cofre só abre se o Argon2id rodou de verdade no Worker.
  await expect(page.locator("body")).toHaveAttribute("data-fase", "aberto");
  expect(await page.evaluate(() => Reflect.get(window, "__violacoes"))).toEqual([]);
  expect(avisos).toEqual([]);
});

test("sem JavaScript, o botão fica desabilitado e o resto se lê (RF-02)", async ({ browser }) => {
  const contexto = await browser.newContext({ javaScriptEnabled: false });
  const page = await contexto.newPage();
  await page.goto("/nivel-4");
  await expect(page.getByRole("button", { name: "Atacar o cofre" })).toBeDisabled();
  await expect(page.locator("#status")).toHaveText(
    "Esta parte roda no seu navegador e precisa de JavaScript. Com ele ligado, recarregue a página.",
    { useInnerText: true },
  );
  // A tabela se lê, a medir; o botão de medir só aparece com JavaScript.
  await expect(page.getByRole("table")).toContainText("a medir");
  await expect(page.locator("#medir")).toBeHidden();
  await expect(page.locator("code[data-codigo='nivel-4/erro']")).toBeVisible();
  const folha = page.getByRole("list", { name: "Papel dentro do cofre" });
  for (const senha of SENHAS_DA_DORA) await expect(folha).not.toContainText(senha);
  await contexto.close();
});

test("o papel sem JavaScript é o mesmo que o JavaScript embaralha", async ({ browser, page }) => {
  const contexto = await browser.newContext({ javaScriptEnabled: false });
  const semJs = await contexto.newPage();
  await semJs.goto("/nivel-4");
  const estatico = await semJs.locator("#folha").innerText();
  await contexto.close();
  await page.goto("/nivel-4");
  await expect(page.locator("#acao")).toBeEnabled();
  expect(await page.locator("#folha").innerText()).toBe(estatico);
});
