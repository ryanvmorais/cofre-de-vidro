/**
 * @file O que vale para toda página de `public/`, conferido num navegador de verdade (spec 002).
 *
 * Para cada página: nenhuma violação da CSP (RNF-01), nenhum pedido a outra origem (RNF-01),
 * nenhuma violação do axe nos temas claro e escuro (RNF-05), nenhuma rolagem horizontal a 360 px
 * (RNF-07), contorno de foco em cada elemento alcançado pelo Tab (RNF-05) e a página inteira com
 * o JavaScript desligado (RF-02). O tema vem do sistema emulado, não de um atributo (RNF-06).
 *
 * Cada detector tem o controle positivo: uma página de exemplo, servida na mesma origem por
 * `page.route` e nunca gravada em `public/`, com o defeito que ele procura (script inline,
 * recurso de outra origem, imagem sem `alt`).
 */

// @ts-check

import { readdirSync } from "node:fs";

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { enderecoDe } from "../scripts/hospedagem.mjs";

// ---------------------------------------------------------------------------
// AS PÁGINAS
// ---------------------------------------------------------------------------

// Toda página de public/, com o endereço que o servidor usa para ela.
const PAGINAS = readdirSync(new URL("../public/", import.meta.url))
  .filter((nome) => nome.endsWith(".html"))
  .map(enderecoDe);

// As regras da WCAG 2.2 até o nível AA que o axe confere (RNF-05).
const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

// A CSP das páginas, repetida nas páginas de exemplo para o controle valer nas mesmas condições.
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; " +
  "worker-src 'self'; base-uri 'none'; form-action 'none'";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

/**
 * Serve uma página de exemplo num endereço da mesma origem, só para este teste.
 *
 * @param {import("@playwright/test").Page} page A página do teste.
 * @param {string} caminho O endereço, como `/exemplo.html`.
 * @param {string} corpo O HTML do `<body>`.
 * @param {{ comCsp?: boolean }} [opcoes={}] Se a página de exemplo declara a CSP do site.
 * @returns {Promise<void>} Quando a rota está pronta.
 */
const servirExemplo = async (page, caminho, corpo, { comCsp = true } = {}) => {
  const csp = comCsp ? `<meta http-equiv="Content-Security-Policy" content="${CSP}">` : "";
  await page.route(caminho, (rota) =>
    rota.fulfill({
      contentType: "text/html; charset=utf-8",
      body: `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">${csp}<title>Exemplo</title></head><body><main><h1>Exemplo</h1>${corpo}</main></body></html>`,
    }),
  );
};

/** O `id` do script inline que o detector põe na página para saber que os avisos chegaram. */
const SENTINELA = "sentinela-da-csp";

/**
 * Abre uma página contando as violações da CSP que ela dispara. O ouvinte entra antes de
 * qualquer script da página, por `addInitScript`, que a CSP da página não alcança.
 *
 * O aviso de violação chega numa tarefa enfileirada, e o WebKit pode disparar o `load` antes dela:
 * ler a lista logo depois do `load` perderia o aviso. Por isso, depois do `load`, o detector põe
 * um script inline, a sentinela, que a CSP recusa, e espera o aviso dela. Os avisos chegam na ordem
 * em que foram enfileirados: quando o da sentinela chega, os da página já chegaram. O aviso da
 * sentinela fica fora da lista.
 *
 * A página tem duas políticas, a da `<meta>` e a do cabeçalho, e cada uma avisa da sentinela. O
 * segundo aviso chega com ela já fora da página, e o navegador o entrega ao documento: por isso a
 * lista é copiada no primeiro.
 *
 * @param {import("@playwright/test").Page} page A página do teste.
 * @param {string} caminho O endereço a abrir.
 * @returns {Promise<string[]>} As diretivas violadas, com o recurso bloqueado.
 */
const violacoesDaCsp = async (page, caminho) => {
  await page.addInitScript((sentinela) => {
    /** @type {string[]} */
    const violacoes = [];
    Object.defineProperty(window, "__violacoes", { value: violacoes });
    document.addEventListener("securitypolicyviolation", (e) => {
      if (e.target instanceof Element && e.target.id === sentinela) return;
      violacoes.push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  }, SENTINELA);
  await page.goto(caminho);
  await page.waitForLoadState("load");
  return page.evaluate(
    (id) =>
      new Promise((pronto) => {
        const sentinela = document.createElement("script");
        sentinela.id = id;
        // Um script inline vazio nem passa pela CSP: a sentinela precisa de algum texto.
        sentinela.textContent = ";";
        document.addEventListener("securitypolicyviolation", function ouvir(e) {
          if (e.target !== sentinela) return;
          document.removeEventListener("securitypolicyviolation", ouvir);
          sentinela.remove();
          pronto([.../** @type {string[]} */ (Reflect.get(window, "__violacoes"))]);
        });
        document.body.append(sentinela);
      }),
    SENTINELA,
  );
};

/**
 * Abre uma página registrando todo pedido que sai para outra origem. O pedido é cortado antes de
 * chegar à rede: nenhum teste fala com a rede de verdade.
 *
 * @param {import("@playwright/test").Page} page A página do teste.
 * @param {string} caminho O endereço a abrir.
 * @param {string} origem A origem do site, que pode ser pedida.
 * @returns {Promise<string[]>} Os endereços de fora que a página pediu.
 */
const pedidosDeFora = async (page, caminho, origem) => {
  /** @type {string[]} */
  const deFora = [];
  await page.context().route("**/*", (rota) => {
    const endereco = rota.request().url();
    if (new URL(endereco).origin === origem) {
      return rota.fallback();
    }
    deFora.push(endereco);
    return rota.abort();
  });
  await page.goto(caminho);
  await page.waitForLoadState("load");
  return deFora;
};

/**
 * Passa o axe na página aberta, com as regras da WCAG 2.2 AA.
 *
 * @param {import("@playwright/test").Page} page A página do teste.
 * @returns {Promise<string[]>} Cada violação, com a regra e os seletores dos elementos.
 */
const violacoesDoAxe = async (page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
};

// ---------------------------------------------------------------------------
// OS TESTES, PÁGINA POR PÁGINA
// ---------------------------------------------------------------------------

for (const caminho of PAGINAS) {
  test.describe(`página ${caminho}`, () => {
    test("não dispara violação da CSP (RNF-01)", async ({ page }) => {
      expect(await violacoesDaCsp(page, caminho)).toEqual([]);
    });

    test("não pede nada a outra origem (RNF-01)", async ({ page, baseURL }) => {
      expect(await pedidosDeFora(page, caminho, new URL(baseURL ?? "").origin)).toEqual([]);
    });

    for (const tema of /** @type {const} */ (["light", "dark"])) {
      test(`passa no axe sem violação, no tema ${tema === "light" ? "claro" : "escuro"} (RNF-05)`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: tema });
        await page.goto(caminho);
        expect(await violacoesDoAxe(page)).toEqual([]);
      });
    }

    test("não rola na horizontal a 360 px (RNF-07)", async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto(caminho);
      const larguras = await page.evaluate(() => ({
        rolagem: document.documentElement.scrollWidth,
        tela: document.documentElement.clientWidth,
      }));
      expect(larguras.rolagem).toBeLessThanOrEqual(larguras.tela);
    });

    test("mostra o contorno de foco em cada elemento alcançado pelo Tab (RNF-05)", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(caminho);
      // Um cartão inteiro pode levar o contorno do link que tem dentro (`li:has(:focus-visible)`).
      // Conta o contorno de um ancestral, desde que ele não exista antes de qualquer foco: um
      // contorno fixo não mostra onde o foco está.
      const fixos = await page.evaluate(
        () =>
          [...document.querySelectorAll("*")].filter((el) => {
            const estilo = getComputedStyle(el);
            return estilo.outlineStyle !== "none" && parseFloat(estilo.outlineWidth) >= 2;
          }).length,
      );
      expect(fixos).toBe(0);
      /** @type {string[]} */
      const semContorno = [];
      let alcancados = 0;
      // O laço para ao voltar ao primeiro elemento ou ao sair da página.
      for (let i = 0; i < 100; i += 1) {
        await page.keyboard.press("Tab");
        const foco = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) {
            return null;
          }
          /** @param {Element} alvo */
          const temContorno = (alvo) => {
            const estilo = getComputedStyle(alvo);
            return estilo.outlineStyle !== "none" && parseFloat(estilo.outlineWidth) >= 2;
          };
          let contorno = false;
          for (let alvo = /** @type {Element | null} */ (el); alvo; alvo = alvo.parentElement) {
            if (temContorno(alvo)) {
              contorno = true;
              break;
            }
          }
          return {
            nome: `${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 40)}"`,
            contorno,
            primeiro: el === document.querySelector("a, button, summary"),
          };
        });
        if (foco === null || (foco.primeiro && alcancados > 0)) {
          break;
        }
        alcancados += 1;
        if (!foco.contorno) {
          semContorno.push(foco.nome);
        }
      }
      expect(alcancados).toBeGreaterThan(0);
      expect(semContorno).toEqual([]);
    });

    test("aparece inteira com o JavaScript desligado (RF-02)", async ({ browser }) => {
      const contexto = await browser.newContext({ javaScriptEnabled: false });
      const page = await contexto.newPage();
      await page.goto(caminho);
      await expect(page.locator("main h1")).toBeVisible();
      await expect(page.locator("header .marca")).toBeVisible();
      await expect(page.locator("footer")).toContainText("Código aberto · Apache-2.0");
      // Nenhum título de seção espera o JavaScript para aparecer, menos o da tabela de ataques do
      // nível 3, em que cada botão dispara um.
      const escondidos = page.locator("main :is(h2, h3)").filter({ visible: false });
      expect(await escondidos.allTextContents()).toEqual(
        caminho === "/nivel-3" ? ["O que segura o cofre?"] : [],
      );
      await contexto.close();
    });
  });
}

// ---------------------------------------------------------------------------
// CONTROLES POSITIVOS
// ---------------------------------------------------------------------------

test.describe("detectores no navegador", () => {
  test("a CSP dispara o detector com um script inline", async ({ page }) => {
    await servirExemplo(page, "/exemplo-inline.html", "<script>document.title = 'x';</script>");
    expect(await violacoesDaCsp(page, "/exemplo-inline.html")).toEqual([
      expect.stringMatching(/^script-src/),
    ]);
  });

  test("o detector de rede acha o recurso de outra origem", async ({ page, baseURL }) => {
    // Sem a CSP: com ela, o navegador nem faria o pedido.
    await servirExemplo(
      page,
      "/exemplo-externo.html",
      '<link rel="stylesheet" href="https://exemplo.invalid/estilo.css">',
      { comCsp: false },
    );
    expect(
      await pedidosDeFora(page, "/exemplo-externo.html", new URL(baseURL ?? "").origin),
    ).toEqual(["https://exemplo.invalid/estilo.css"]);
  });

  // Um defeito por nível da WCAG pedido: tirar um da lista derruba o caso dele. O 2.1 A fica de
  // fora porque a única regra dele no axe é experimental. Sem a CSP, que recusaria o `style`.
  for (const [nivel, defeito, corpo, regra] of /** @type {const} */ ([
    ["2.0 A", "a imagem sem alt", '<img src="/favicon.svg">', /^image-alt:/],
    [
      "2.0 AA",
      "o texto sem contraste",
      '<p style="color:#aaa;background:#fff">texto</p>',
      /^color-contrast:/,
    ],
    [
      "2.1 AA",
      "o espaço entre letras travado",
      '<p style="letter-spacing:0.1em !important">texto</p>',
      /^avoid-inline-spacing:/,
    ],
    [
      "2.2 AA",
      "os alvos pequenos e colados",
      '<button style="width:10px;height:10px;padding:0" aria-label="a"></button>'.repeat(2),
      /^target-size:/,
    ],
  ])) {
    test(`o axe aponta ${defeito} (WCAG ${nivel})`, async ({ page }) => {
      await servirExemplo(page, "/exemplo-axe.html", corpo, { comCsp: false });
      await page.goto("/exemplo-axe.html");
      expect(await violacoesDoAxe(page)).toEqual([expect.stringMatching(regra)]);
    });
  }
});
