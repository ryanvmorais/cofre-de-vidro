/**
 * @file Testes do logo oficial: a construção da marca no SVG de `docs/images/`.
 *
 * O logo é o ícone de 36 × 36 com o quadrado de fundo, o mesmo do favicon do site. Ele é lido
 * por leitor de tela (`role`, `aria-label` e `<title>`), aparece no título dos README e é a fonte
 * da imagem de social preview. Por isso o arquivo só pode ter elementos de desenho, nas cores da
 * paleta, sem script, sem CSS, sem atributo de evento e sem buscar nada fora dele. O título dos
 * dois README é conferido junto, com a linha de idioma logo abaixo dele.
 *
 * Cada detector devolve a lista do que achou: vazia no logo, e não vazia num exemplo ruim escrito
 * no próprio teste, o controle positivo de que o detector enxerga o que procura.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

// ---------------------------------------------------------------------------
// ARQUIVO E PALETA
// ---------------------------------------------------------------------------

// Relativo a este arquivo (e não ao diretório atual), para o teste rodar de qualquer pasta.
const CAMINHO_LOGO = new URL(
  "../docs/images/cofre-de-vidro-seguranca-de-senhas-logo.svg",
  import.meta.url,
);

// Os dois README cujo título mostra o logo: o português e a versão em inglês.
const READMES = ["../README.md", "../README.en.md"].map(
  (caminho) => new URL(caminho, import.meta.url),
);

// A primeira linha de cada README: o logo oficial, centrado na linha e com 30 px de largura,
// seguido só do nome. O texto alternativo muda com o idioma e não pode ficar vazio.
const TITULO_DO_README =
  /^# <img align="absmiddle" alt="[^"]+" src="docs\/images\/cofre-de-vidro-seguranca-de-senhas-logo\.svg" width="30"> Cofre de Vidro$/;

// A paleta do ícone, escrita aqui e não importada: uma cor nova no SVG pede mudança no teste.
const PALETA = new Set([
  "#0b4a4b",
  "#2fb5a0",
  "#d8f3ec",
  "#ffffff",
  "#e8eeee",
  "#66757a",
  "#2b3a3c",
  "#aab6b7",
]);

// Só elementos que desenham ou descrevem o desenho. `script`, `foreignObject`, `style`, `image`
// e `use` ficam de fora: executam código, embutem HTML, trazem CSS ou buscam outro arquivo.
const ELEMENTOS_PERMITIDOS = new Set([
  "svg",
  "title",
  "desc",
  "g",
  "defs",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "path",
  "linearGradient",
  "radialGradient",
  "stop",
]);

// Os elementos que pintam alguma coisa, para a pré-condição de que o arquivo tem desenho.
const ELEMENTOS_DE_DESENHO = /<(rect|circle|ellipse|line|polyline|polygon|path)\b/g;

// Os atributos que recebem cor. O lookbehind evita `fill-opacity` e `stroke-width`.
const ATRIBUTOS_DE_COR =
  /(?<![\w-])(fill|stroke|stop-color|flood-color|lighting-color|color)\s*=\s*(["'])(.*?)\2/g;

// ---------------------------------------------------------------------------
// DETECTORES
// ---------------------------------------------------------------------------

/**
 * Lista os elementos fora da lista dos permitidos.
 *
 * @param {string} svg O texto do arquivo.
 * @returns {string[]} Os nomes dos elementos recusados, na ordem em que aparecem.
 */
const elementosRecusados = (svg) =>
  [...svg.matchAll(/<([A-Za-z][\w:.-]*)/g)]
    .map(([, nome]) => nome ?? "")
    .filter((nome) => !ELEMENTOS_PERMITIDOS.has(nome));

/**
 * Lista os atributos de evento (`onload`, `onclick`…) e os atributos `style`, que trazem CSS.
 *
 * @param {string} svg O texto do arquivo.
 * @returns {string[]} Os atributos achados, como estão escritos.
 */
const atributosInseguros = (svg) =>
  [...svg.matchAll(/(?<![\w-])(on[a-z]+|style)\s*=/gi)].map(([, nome]) => nome ?? "");

/**
 * Lista as referências a algo de fora do arquivo: `href`, `xlink:href` e `src` que não apontam
 * para um `id` do próprio SVG (`#…`), `url(…)` idem, e `@import`.
 *
 * @param {string} svg O texto do arquivo.
 * @returns {string[]} As referências achadas.
 */
const referenciasExternas = (svg) => [
  ...[...svg.matchAll(/(?<![\w-])(?:xlink:)?(?:href|src)\s*=\s*(["'])(.*?)\1/gi)]
    .map(([, , valor]) => valor ?? "")
    .filter((valor) => !valor.startsWith("#")),
  ...[...svg.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)]
    .map(([, , valor]) => valor ?? "")
    .filter((valor) => !valor.startsWith("#")),
  ...[...svg.matchAll(/@import\b/gi)].map(([trecho]) => trecho),
];

/**
 * Normaliza uma cor hexadecimal para a forma de seis dígitos em minúsculas (`#FFF` → `#ffffff`).
 * O que não é hexadecimal de 3 ou 6 dígitos volta como está, e cai fora da paleta.
 *
 * @param {string} cor O valor do atributo.
 * @returns {string} A cor normalizada.
 */
const normalizarCor = (cor) => {
  const valor = cor.trim().toLowerCase();
  const curta = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(valor);
  return curta ? `#${curta[1]}${curta[1]}${curta[2]}${curta[2]}${curta[3]}${curta[3]}` : valor;
};

/**
 * Separa as cores do arquivo entre as da paleta e as de fora. `none` não é cor, e `url(#…)`
 * aponta para um gradiente do próprio arquivo, cujas paradas (`stop-color`) são conferidas.
 *
 * @param {string} svg O texto do arquivo.
 * @returns {{ usadas: string[], foraDaPaleta: string[] }} As cores normalizadas, sem repetição.
 */
const coresDoArquivo = (svg) => {
  const usadas = new Set(
    [...svg.matchAll(ATRIBUTOS_DE_COR)]
      .map(([, , , valor]) => normalizarCor(valor ?? ""))
      .filter((valor) => valor !== "none" && !/^url\(\s*#/.test(valor)),
  );
  return {
    usadas: [...usadas],
    foraDaPaleta: [...usadas].filter((cor) => !PALETA.has(cor)),
  };
};

// ---------------------------------------------------------------------------
// LOGO OFICIAL
// ---------------------------------------------------------------------------

describe("logo oficial", () => {
  it("existe e tem pelo menos um elemento de desenho", async () => {
    const svg = await readFile(CAMINHO_LOGO, "utf8");

    assert.match(svg, /^<svg\b/);
    assert.ok((svg.match(ELEMENTOS_DE_DESENHO)?.length ?? 0) > 0);
  });

  it("tem o viewBox de 36 × 36", async () => {
    assert.match(await readFile(CAMINHO_LOGO, "utf8"), /^<svg\b[^>]* viewBox="0 0 36 36"/);
  });

  it("tem role img, aria-label e title com o nome do projeto", async () => {
    const svg = await readFile(CAMINHO_LOGO, "utf8");

    assert.match(svg, /^<svg\b[^>]* role="img"/);
    assert.match(svg, /^<svg\b[^>]* aria-label="Cofre de Vidro"/);
    assert.match(svg, /<title>Cofre de Vidro<\/title>/);
  });

  it("usa só elementos de desenho", async () => {
    assert.deepEqual(elementosRecusados(await readFile(CAMINHO_LOGO, "utf8")), []);
  });

  it("não tem atributo de evento nem style", async () => {
    assert.deepEqual(atributosInseguros(await readFile(CAMINHO_LOGO, "utf8")), []);
  });

  it("não aponta para nada fora do arquivo", async () => {
    assert.deepEqual(referenciasExternas(await readFile(CAMINHO_LOGO, "utf8")), []);
  });

  it("usa só as cores da paleta", async () => {
    const { usadas, foraDaPaleta } = coresDoArquivo(await readFile(CAMINHO_LOGO, "utf8"));

    assert.ok(usadas.length > 0, "nenhuma cor achada: o detector não leu o arquivo");
    assert.deepEqual(foraDaPaleta, []);
  });
});

// ---------------------------------------------------------------------------
// TÍTULO DOS README
// ---------------------------------------------------------------------------

describe("título dos README", () => {
  for (const caminho of READMES) {
    const nome = caminho.pathname.split("/").at(-1);

    it(`${nome}: mostra o logo oficial, com absmiddle e width 30, antes do nome`, async () => {
      const titulo = (await readFile(caminho, "utf8")).split("\n", 1)[0] ?? "";

      assert.match(titulo, TITULO_DO_README);
    });
  }

  // A linha logo abaixo do título troca de idioma: o idioma atual em negrito, o outro em link.
  for (const [arquivo, linhaDeIdioma] of [
    ["README.md", "**Português (Brasil)** · [English](README.en.md)"],
    ["README.en.md", "**English** · [Português (Brasil)](README.md)"],
  ]) {
    it(`${arquivo}: a linha abaixo do título leva ao outro idioma`, async () => {
      const linhas = (await readFile(new URL(`../${arquivo}`, import.meta.url), "utf8")).split(
        "\n",
      );

      assert.equal(linhas[1], "");
      assert.equal(linhas[2], linhaDeIdioma);
    });
  }

  it("a forma do título recusa outro arquivo, outra largura e alt vazio", () => {
    const certo =
      '# <img align="absmiddle" alt="Logo" ' +
      'src="docs/images/cofre-de-vidro-seguranca-de-senhas-logo.svg" width="30"> Cofre de Vidro';

    assert.match(certo, TITULO_DO_README);
    for (const errado of [
      certo.replace("seguranca-de-senhas-logo", "logo"),
      certo.replace('width="30"', 'width="36"'),
      certo.replace('alt="Logo"', 'alt=""'),
      certo.replace("absmiddle", "bottom"),
      `${certo} 🔐`,
    ]) {
      assert.doesNotMatch(errado, TITULO_DO_README, errado);
    }
  });
});

// ---------------------------------------------------------------------------
// CONTROLE POSITIVO DOS DETECTORES
// ---------------------------------------------------------------------------

describe("detectores do logo", () => {
  it("recusam script, foreignObject, style, image e use", () => {
    assert.deepEqual(
      elementosRecusados(
        '<svg><script>x()</script><foreignObject/><style>a{}</style><image/><use href="#a"/></svg>',
      ),
      ["script", "foreignObject", "style", "image", "use"],
    );
  });

  it("acham atributo de evento e style, em qualquer caixa", () => {
    assert.deepEqual(
      atributosInseguros('<svg onload="x()"><rect ONCLICK="y()" style="fill:red"/></svg>'),
      ["onload", "ONCLICK", "style"],
    );
  });

  it("acham href, src, url() e @import de fora, e deixam passar o #id", () => {
    assert.deepEqual(
      referenciasExternas(
        '<a href="https://x.test/"><g xlink:href="f.svg"/><i src="i.png"/>' +
          '<rect fill="url(\'w.svg#g\')"/><rect fill="url(#g)"/><use href="#a"/>@import "b.css"</a>',
      ),
      ["https://x.test/", "f.svg", "i.png", "w.svg#g", "@import"],
    );
  });

  it("acham a cor fora da paleta, com aspas simples, nome ou rgb", () => {
    const { foraDaPaleta } = coresDoArquivo(
      `<rect fill="#FFF" stroke='#ff0000' fill-opacity=".5"/><stop stop-color="red"/>` +
        `<rect fill="rgb(0,0,0)"/><rect fill="none"/><rect fill="url(#g)"/>`,
    );

    assert.deepEqual(foraDaPaleta, ["#ff0000", "red", "rgb(0,0,0)"]);
  });
});
