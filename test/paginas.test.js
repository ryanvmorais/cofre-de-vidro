/**
 * @file Testes das páginas de `public/`, lidas como texto (spec 002).
 *
 * Cada HTML declara a mesma CSP logo depois do `charset` (ADR-8), não carrega nada de outra
 * origem nem tem estilo, script ou atributo de evento inline (RNF-01), aponta cada recurso por
 * caminho a partir da raiz para um arquivo que existe (ADR-10), é `pt-BR`, traz título,
 * descrição, cartão social e ícones (RF-13), declara o próprio endereço público no `canonical` e no
 * `og:url`, menos a de erro (spec 003, RF-12), repete o cabeçalho e o rodapé da primeira página a
 * menos do `aria-current` (ADR-3) e não tem campo de texto, `<textarea>` nem envio de arquivo
 * (RNF-02). Cada trecho de código com `data-codigo` é igual ao arquivo Python que ele aponta, e
 * cada página de nível mostra o erro e a correção do seu nível (RF-04). Na página de licenças,
 * cada licença com `data-licenca` é igual ao arquivo que o site serve, com o número de linhas
 * certo, e a versão da hash-wasm é a do `package.json` (RF-13). As folhas de `public/css/`
 * também não buscam nada de fora.
 *
 * Cada detector devolve a lista do que achou: vazia nas páginas do site, e não vazia numa página
 * ruim escrita no próprio teste, o controle positivo de que o detector enxerga o que procura.
 * O comportamento que depende do navegador (a CSP aplicada, o pedido de rede de verdade) fica nos
 * testes de `e2e/`.
 */

// @ts-check

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { describe, it } from "node:test";

import { enderecoDe, origemPublica } from "../scripts/hospedagem.mjs";

// ---------------------------------------------------------------------------
// ARQUIVOS E CONTRATO
// ---------------------------------------------------------------------------

// Relativo a este arquivo (e não ao diretório atual), para o teste rodar de qualquer pasta.
const PUBLICO = new URL("../public/", import.meta.url);
const CODIGOS = new URL("../python/codigos/", import.meta.url);

// A CSP do design da spec 002 ("Interfaces"), escrita aqui e não lida de lá: mudá-la pede mudar
// o teste junto.
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; " +
  "worker-src 'self'; base-uri 'none'; form-action 'none'";

// A origem do site, da rota do `wrangler.json` (spec 003, ADR-2).
const ORIGEM = origemPublica(
  JSON.parse(readFileSync(new URL("../wrangler.json", import.meta.url), "utf8")),
);

// O cartão social e os ícones que toda página declara (RF-13). A imagem tem endereço absoluto,
// porque quem monta a prévia de um link não resolve o caminho (spec 003, RF-12).
const IMAGEM_SOCIAL = `${ORIGEM}/social.png`;
const ICONE_SVG = "/favicon.svg";
const ICONE_APPLE = "/apple-touch-icon.png";

// Atributos que buscam um recurso quando estão em qualquer elemento que não seja um link de
// navegação (`<a>`), onde o `href` só leva a outra página.
const ATRIBUTOS_DE_RECURSO = new Set([
  "src",
  "href",
  "srcset",
  "data",
  "poster",
  "action",
  "formaction",
  "xlink:href",
  "manifest",
]);

// Endereço com esquema (`https:`, `data:`, `javascript:`) ou relativo ao esquema (`//host`).
const ENDERECO_ABSOLUTO = /^\s*([a-z][a-z\d+.-]*:|\/\/)/i;

// Os únicos `<input>` permitidos: escolha por botão, rádio ou caixa de marcar (RNF-02).
const TIPOS_DE_INPUT_PERMITIDOS = new Set(["radio", "checkbox", "button", "submit", "reset"]);

// ---------------------------------------------------------------------------
// LEITURA DO HTML
// As páginas são escritas à mão e formatadas pelo Prettier: uma leitura por expressão regular
// basta, sem dependência de parser. Comentários saem antes, para um exemplo dentro deles não
// contar como marcação.
// ---------------------------------------------------------------------------

/**
 * @typedef {object} Marca
 * @property {string} nome O nome do elemento, em minúsculas.
 * @property {Map<string, string>} atributos Os atributos, com o nome em minúsculas; atributo sem
 *   valor fica com texto vazio.
 * @property {number} posicao Onde a marca começa no HTML sem comentários.
 */

// Uma marca de abertura, com atributos entre aspas que podem conter `>`.
const MARCA =
  /<([a-z][\w:-]*)((?:\s+[^\s=>/"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*\/?>/gi;
const ATRIBUTO = /([^\s=>/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

/**
 * Tira os comentários do HTML. Repete até o texto parar de mudar: tirar um comentário pode juntar
 * as pontas de outro (`<!<!-- -->-- … -->`), que uma passada só deixaria para trás.
 *
 * @param {string} html O HTML da página.
 * @returns {string} O HTML sem `<!-- … -->`.
 */
const semComentarios = (html) => {
  let atual = html;
  let anterior;
  do {
    anterior = atual;
    atual = atual.replace(/<!--[\s\S]*?-->/g, "");
  } while (atual !== anterior);
  return atual;
};

/**
 * Lista as marcas de abertura do HTML, na ordem do documento.
 *
 * @param {string} html O HTML da página.
 * @returns {Marca[]} As marcas, sem as que estavam em comentários.
 */
const marcas = (html) =>
  [...semComentarios(html).matchAll(MARCA)].map((m) => ({
    nome: (m[1] ?? "").toLowerCase(),
    atributos: new Map(
      [...(m[2] ?? "").matchAll(ATRIBUTO)].map((a) => [
        (a[1] ?? "").toLowerCase(),
        a[2] ?? a[3] ?? a[4] ?? "",
      ]),
    ),
    posicao: m.index,
  }));

/**
 * Acha a primeira marca com o nome e os atributos dados.
 *
 * @param {Marca[]} lista As marcas da página.
 * @param {string} nome O nome do elemento.
 * @param {Record<string, string>} [atributos={}] Atributos que a marca precisa ter, com o valor.
 * @returns {Marca | undefined} A marca, ou `undefined`.
 */
const acharMarca = (lista, nome, atributos = {}) =>
  lista.find(
    (m) => m.nome === nome && Object.entries(atributos).every(([k, v]) => m.atributos.get(k) === v),
  );

// ---------------------------------------------------------------------------
// DETECTORES
// Cada um devolve a lista do que achou; vazia quer dizer que a página cumpre a regra.
// ---------------------------------------------------------------------------

/**
 * Confere que o `<head>` abre com o `charset` seguido da CSP do design (ADR-8).
 *
 * @param {string} html O HTML da página.
 * @returns {string[]} Os problemas achados.
 */
const problemasDaCsp = (html) => {
  const lista = marcas(html);
  const inicio = lista.findIndex((m) => m.nome === "head");
  const [primeira, segunda] = lista.slice(inicio + 1, inicio + 3);
  const problemas = [];
  if (inicio < 0) {
    problemas.push("a página não tem <head>");
  }
  if (primeira?.nome !== "meta" || primeira.atributos.get("charset")?.toLowerCase() !== "utf-8") {
    problemas.push("o primeiro elemento do <head> não é o <meta charset=utf-8>");
  }
  if (
    segunda?.nome !== "meta" ||
    segunda.atributos.get("http-equiv")?.toLowerCase() !== "content-security-policy"
  ) {
    problemas.push("a CSP não é o elemento logo depois do charset");
  } else if (segunda.atributos.get("content") !== CSP) {
    problemas.push(`a CSP difere da do design: ${segunda.atributos.get("content")}`);
  }
  const quantas = lista.filter(
    (m) => m.atributos.get("http-equiv")?.toLowerCase() === "content-security-policy",
  ).length;
  if (quantas > 1) {
    problemas.push(`há ${quantas} CSPs na página`);
  }
  return problemas;
};

/**
 * Acha recurso de outra origem: um atributo que busca algo (fora do `href` de `<a>`) com
 * endereço absoluto, e `url()` ou `@import` de fora num estilo. A única exceção é o
 * `<link rel="canonical">` com o endereço exato da página, que o navegador não carrega (spec 003,
 * ADR-9).
 *
 * @param {string} html O HTML da página, ou o CSS de uma folha.
 * @param {string} [endereco] O endereço público da página; sem ele, nenhum `canonical` passa.
 * @returns {string[]} Os endereços achados, com o elemento e o atributo.
 */
const recursosDeFora = (html, endereco) => [
  ...marcas(html).flatMap((m) =>
    [...m.atributos]
      .filter(
        ([nome, valor]) =>
          ATRIBUTOS_DE_RECURSO.has(nome) &&
          !(m.nome === "a" && nome === "href") &&
          !(
            m.nome === "link" &&
            nome === "href" &&
            m.atributos.get("rel") === "canonical" &&
            valor === endereco
          ) &&
          valor.split(",").some((parte) => ENDERECO_ABSOLUTO.test(parte)),
      )
      .map(([nome, valor]) => `<${m.nome} ${nome}="${valor}">`),
  ),
  ...[...semComentarios(html).matchAll(/url\(\s*["']?([^"')]*)/gi)]
    .map((m) => m[1] ?? "")
    .filter((endereco) => ENDERECO_ABSOLUTO.test(endereco) && !endereco.startsWith("#"))
    .map((endereco) => `url(${endereco})`),
  ...[...semComentarios(html).matchAll(/@import\s+(?:url\()?\s*["']?([^"');\s]+)/gi)]
    .map((m) => m[1] ?? "")
    .filter((endereco) => ENDERECO_ABSOLUTO.test(endereco))
    .map((endereco) => `@import ${endereco}`),
];

/**
 * Acha o que a CSP recusaria por ser inline: `<style>`, `<script>` sem `src`, o atributo
 * `style` e os atributos de evento (`onclick`, `onload`…).
 *
 * @param {string} html O HTML da página.
 * @returns {string[]} O que foi achado, com o elemento.
 */
const inline = (html) =>
  marcas(html).flatMap((m) => [
    ...(m.nome === "style" ? ["<style>"] : []),
    ...(m.nome === "script" && !m.atributos.has("src") ? ["<script> sem src"] : []),
    ...[...m.atributos.keys()]
      .filter((nome) => nome === "style" || /^on[a-z]+$/.test(nome))
      .map((nome) => `<${m.nome} ${nome}>`),
  ]);

/**
 * Acha recurso da própria origem fora do caminho a partir da raiz (ADR-10) ou que aponta para
 * um arquivo que não existe em `public/`. Âncora (`#…`) e link de navegação ficam de fora: o
 * teste de links da Etapa 8 cuida deles.
 *
 * @param {string} html O HTML da página.
 * @param {(caminho: string) => boolean} existe Diz se o caminho a partir da raiz existe.
 * @returns {string[]} Os caminhos achados, com o motivo.
 */
const caminhosRuins = (html, existe) =>
  marcas(html).flatMap((m) =>
    [...m.atributos]
      .filter(
        ([nome, valor]) =>
          ATRIBUTOS_DE_RECURSO.has(nome) &&
          m.nome !== "a" &&
          !ENDERECO_ABSOLUTO.test(valor) &&
          !valor.startsWith("#"),
      )
      .flatMap(([nome, valor]) => {
        if (!valor.startsWith("/")) {
          return [`<${m.nome} ${nome}="${valor}"> não parte da raiz`];
        }
        return existe(valor) ? [] : [`<${m.nome} ${nome}="${valor}"> não existe em public/`];
      }),
  );

/**
 * Confere o idioma, o título, a descrição, o cartão social e os ícones (RF-13).
 *
 * @param {string} html O HTML da página.
 * @returns {string[]} Os metadados ausentes ou errados.
 */
const metadadosAusentes = (html) => {
  const lista = marcas(html);
  const texto = semComentarios(html);
  /** @type {[string, boolean][]} */
  const regras = [
    ['<html lang="pt-BR">', acharMarca(lista, "html", { lang: "pt-BR" }) !== undefined],
    ["<title> com texto", /<title>\s*\S[^<]*<\/title>/i.test(texto)],
    [
      "description",
      Boolean(acharMarca(lista, "meta", { name: "description" })?.atributos.get("content")),
    ],
    [
      "og:title",
      Boolean(acharMarca(lista, "meta", { property: "og:title" })?.atributos.get("content")),
    ],
    [
      "og:description",
      Boolean(acharMarca(lista, "meta", { property: "og:description" })?.atributos.get("content")),
    ],
    [
      `og:image ${IMAGEM_SOCIAL}`,
      acharMarca(lista, "meta", { property: "og:image", content: IMAGEM_SOCIAL }) !== undefined,
    ],
    [
      "og:image:alt",
      Boolean(acharMarca(lista, "meta", { property: "og:image:alt" })?.atributos.get("content")),
    ],
    [
      `ícone SVG ${ICONE_SVG}`,
      acharMarca(lista, "link", { rel: "icon", type: "image/svg+xml", href: ICONE_SVG }) !==
        undefined,
    ],
    [
      `apple-touch-icon ${ICONE_APPLE}`,
      acharMarca(lista, "link", { rel: "apple-touch-icon", href: ICONE_APPLE }) !== undefined,
    ],
  ];
  return regras.filter(([, cumpre]) => !cumpre).map(([nome]) => nome);
};

/**
 * Confere o endereço que a página declara ao buscador e à prévia (spec 003, RF-12): um
 * `canonical` e um `og:url`, os dois com o endereço público dela. A página de erro, que não tem
 * endereço, não declara nenhum dos dois e fica fora do buscador.
 *
 * @param {string} html O HTML da página.
 * @param {string | undefined} endereco O endereço público da página; `undefined` na de erro.
 * @returns {string[]} Os problemas achados.
 */
const problemasDoEndereco = (html, endereco) => {
  const lista = marcas(html);
  const esperado = endereco === undefined ? "" : endereco;
  const canonicos = lista
    .filter((m) => m.nome === "link" && m.atributos.get("rel") === "canonical")
    .map((m) => m.atributos.get("href"));
  const daPrevia = lista
    .filter((m) => m.nome === "meta" && m.atributos.get("property") === "og:url")
    .map((m) => m.atributos.get("content"));
  const foraDoBuscador =
    acharMarca(lista, "meta", { name: "robots", content: "noindex" }) !== undefined;
  return [
    ...(canonicos.join(" ") === esperado ? [] : [`canonical: ${canonicos.join(" ")}`]),
    ...(daPrevia.join(" ") === esperado ? [] : [`og:url: ${daPrevia.join(" ")}`]),
    ...(foraDoBuscador === (endereco === undefined) ? [] : [`noindex: ${foraDoBuscador}`]),
  ];
};

/**
 * Acha campo de texto, `<textarea>`, envio de arquivo e texto editável (RNF-02). `<input>` sem
 * `type` é um campo de texto.
 *
 * @param {string} html O HTML da página.
 * @returns {string[]} Os campos achados.
 */
const camposDeTexto = (html) =>
  marcas(html).flatMap((m) => {
    if (m.nome === "textarea") {
      return ["<textarea>"];
    }
    if (m.nome === "input") {
      const tipo = (m.atributos.get("type") ?? "text").toLowerCase();
      return TIPOS_DE_INPUT_PERMITIDOS.has(tipo) ? [] : [`<input type="${tipo}">`];
    }
    return m.atributos.has("contenteditable") ? [`<${m.nome} contenteditable>`] : [];
  });

/**
 * Acha o `aria-current` que aponta para outra página. O teste do cabeçalho e do rodapé ignora o
 * `aria-current`, e uma página copiada de outra levaria a marca errada sem este detector.
 *
 * @param {string} html O HTML da página.
 * @param {string} endereco O endereço da própria página, como `/nivel-2` ou `/`.
 * @returns {string[]} O `href` de cada link marcado como atual que aponta para outro lugar.
 */
const atuaisDeOutraPagina = (html, endereco) =>
  marcas(html)
    .filter((m) => m.atributos.has("aria-current"))
    .map((m) => m.atributos.get("href") ?? `<${m.nome}> sem href`)
    .filter((href) => href !== endereco);

/**
 * Recorta um bloco do HTML, sem comentários, sem o `aria-current` e sem a classe `aqui`, que só
 * marcam a página atual (a classe destaca o "Níveis" do menu nas páginas de nível). Sai também a
 * linha que ficou em branco: o `<!-- prettier-ignore -->` que segura na mesma linha um link longo
 * demais com o `aria-current` deixa uma ao ser tirado.
 *
 * @param {string} html O HTML da página.
 * @param {RegExp} bloco A expressão que acha o bloco inteiro.
 * @returns {string | undefined} O bloco normalizado, ou `undefined` se ele não existe.
 */
const recortar = (html, bloco) =>
  semComentarios(html)
    .match(bloco)?.[0]
    .replace(/\n[ \t]*(?=\n)/g, "")
    .replace(/\s+aria-current="[^"]*"/g, "")
    .replace(/(\sclass="[^"]*?)\s+aqui(?=[\s"])/g, "$1");

const CABECALHO = /<header class="topo">[\s\S]*?<\/header>/;
const RODAPE = /<footer>[\s\S]*?<\/footer>/;

// Um trecho de código ligado a um arquivo Python: `data-codigo="nivel-1/erro"` aponta para
// `python/codigos/nivel_1/erro.py` (spec 002, "Interfaces").
const TRECHO = /<code\s+data-codigo="(nivel-(\d+)\/(erro|correcao))">([\s\S]*?)<\/code>/g;

// As entidades que podem aparecer no texto de um trecho.
/** @type {Record<string, string>} */
const ENTIDADES = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'" };

/**
 * Lê os trechos de código de uma página, com o texto como o navegador o mostra.
 *
 * @param {string} html O HTML da página.
 * @returns {{ chave: string, arquivo: string, texto: string }[]} Cada trecho: o `data-codigo`, o
 *   caminho do `.py` a partir de `python/codigos/` e o texto, com as entidades desfeitas.
 */
const trechos = (html) =>
  [...semComentarios(html).matchAll(TRECHO)].map(([, chave = "", nivel, nome, texto = ""]) => ({
    chave,
    arquivo: `nivel_${nivel}/${nome}.py`,
    texto: desfazerEntidades(texto),
  }));

/**
 * Desfaz as entidades de um texto de `<code>`, como o navegador o mostra.
 *
 * @param {string} texto O texto, com entidades.
 * @returns {string} O texto sem elas.
 */
const desfazerEntidades = (texto) =>
  texto.replace(/&(amp|lt|gt|quot|#39|apos);/g, (_, nomeDaEntidade) => {
    return ENTIDADES[nomeDaEntidade] ?? "";
  });

// Uma licença ligada ao arquivo que o site serve: o resumo diz quantas linhas ela tem, e o
// `data-licenca="/fontes/martian-mono/OFL.txt"` aponta o arquivo (RF-13).
const LICENCA =
  /<summary>Licença completa \([^,]+, (\d+) linhas, em inglês\)<\/summary>\s*<pre[^>]*><code\s+data-licenca="([^"]+)">([\s\S]*?)<\/code>/g;

/**
 * Compara cada licença de uma página com o arquivo que ela aponta, e o número de linhas do resumo
 * com o do arquivo (RF-13: a licença completa, como foi publicada).
 *
 * @param {string} html O HTML da página.
 * @param {(caminho: string) => string | undefined} ler Lê um arquivo de `public/` pelo endereço;
 *   `undefined` se ele não existe.
 * @returns {string[]} Um problema por licença diferente, sem arquivo ou com a conta errada.
 */
const licencasDiferentes = (html, ler) =>
  [...semComentarios(html).matchAll(LICENCA)].flatMap(([, linhas, caminho = "", texto = ""]) => {
    const esperado = ler(caminho);
    if (esperado === undefined) return [`${caminho} não existe`];
    const problemas = [];
    if (`${desfazerEntidades(texto)}\n` !== esperado) problemas.push(`${caminho}: texto diferente`);
    const total = esperado.split("\n").length - 1;
    if (Number(linhas) !== total) {
      problemas.push(`${caminho}: o resumo diz ${linhas} linhas, e o arquivo tem ${total}`);
    }
    return problemas;
  });

/**
 * Compara cada trecho de código de uma página com o arquivo Python que ele aponta (RF-04).
 *
 * O arquivo termina numa quebra de linha, como pede o ruff; o trecho na página termina no último
 * caractere, antes do `</code>`.
 *
 * @param {string} html O HTML da página.
 * @param {(arquivo: string) => string | undefined} ler Lê um `.py` a partir de
 *   `python/codigos/`; `undefined` se ele não existe.
 * @returns {string[]} Um problema por trecho diferente do arquivo ou sem arquivo.
 */
const trechosDiferentes = (html, ler) =>
  trechos(html).flatMap(({ chave, arquivo, texto }) => {
    const esperado = ler(arquivo);
    if (esperado === undefined) return [`${chave}: python/codigos/${arquivo} não existe`];
    return `${texto}\n` === esperado ? [] : [`${chave}: difere de python/codigos/${arquivo}`];
  });

// ---------------------------------------------------------------------------
// AS PÁGINAS
// ---------------------------------------------------------------------------

const PAGINAS = (await readdir(PUBLICO))
  .filter((nome) => nome.endsWith(".html"))
  .sort((a, b) => (a === "index.html" ? -1 : b === "index.html" ? 1 : a.localeCompare(b)));
const FOLHAS = (await readdir(new URL("css/", PUBLICO))).filter((nome) => nome.endsWith(".css"));

/**
 * Diz o endereço público de uma página.
 *
 * @param {string} nome O arquivo, como `nivel-1.html`.
 * @returns {string | undefined} O endereço; `undefined` na página de erro, que não tem um.
 */
const enderecoPublicoDe = (nome) =>
  nome === "404.html" ? undefined : `${ORIGEM}${enderecoDe(nome)}`;

/** @type {Map<string, string>} */
const HTML = new Map(
  await Promise.all(
    PAGINAS.map(
      async (nome) =>
        /** @type {[string, string]} */ ([nome, await readFile(new URL(nome, PUBLICO), "utf8")]),
    ),
  ),
);

/**
 * Diz se um caminho a partir da raiz leva a um arquivo de `public/`.
 *
 * @param {string} caminho O caminho, como `/css/site.css`.
 * @returns {boolean} Se o arquivo existe.
 */
const existeEmPublico = (caminho) =>
  existsSync(new URL(`.${decodeURI(caminho.split(/[?#]/)[0] ?? "")}`, PUBLICO));

/**
 * Lê um trecho Python de `python/codigos/`.
 *
 * @param {string} arquivo O caminho a partir de `python/codigos/`, como `nivel_1/erro.py`.
 * @returns {string | undefined} O conteúdo, ou `undefined` se o arquivo não existe.
 */
const lerCodigo = (arquivo) => {
  const url = new URL(arquivo, CODIGOS);
  return existsSync(url) ? readFileSync(url, "utf8") : undefined;
};

/**
 * Lê um arquivo de `public/` pelo endereço.
 *
 * @param {string} caminho O endereço, como `/fontes/martian-mono/OFL.txt`.
 * @returns {string | undefined} O conteúdo, ou `undefined` se o arquivo não existe.
 */
const lerDePublico = (caminho) => {
  const url = new URL(`.${caminho}`, PUBLICO);
  return existsSync(url) ? readFileSync(url, "utf8") : undefined;
};

// ---------------------------------------------------------------------------
// OS TESTES
// ---------------------------------------------------------------------------

describe("páginas: pré-condição", () => {
  it("acha as páginas de public/, com o 404.html entre elas", () => {
    assert.ok(PAGINAS.includes("404.html"), `páginas achadas: ${PAGINAS.join(", ")}`);
  });

  it("acha as folhas de public/css/, com o site.css entre elas", () => {
    assert.ok(FOLHAS.includes("site.css"), `folhas achadas: ${FOLHAS.join(", ")}`);
  });
});

for (const [nome, html] of HTML) {
  describe(`página ${nome}`, () => {
    it("abre o <head> com o charset seguido da CSP do design (ADR-8)", () => {
      assert.deepEqual(problemasDaCsp(html), []);
    });

    it("não carrega nada de outra origem (RNF-01)", () => {
      assert.deepEqual(recursosDeFora(html, enderecoPublicoDe(nome)), []);
    });

    it("não tem estilo, script nem atributo de evento inline", () => {
      assert.deepEqual(inline(html), []);
    });

    it("aponta cada recurso por caminho a partir da raiz, para um arquivo que existe (ADR-10)", () => {
      assert.deepEqual(caminhosRuins(html, existeEmPublico), []);
    });

    it("é pt-BR e traz título, descrição, cartão social e ícones (RF-13)", () => {
      assert.deepEqual(metadadosAusentes(html), []);
    });

    it("declara o endereço dela ao buscador e à prévia, menos a de erro (RF-12 da 003)", () => {
      assert.deepEqual(problemasDoEndereco(html, enderecoPublicoDe(nome)), []);
    });

    it("não tem campo de texto, <textarea> nem envio de arquivo (RNF-02)", () => {
      assert.deepEqual(camposDeTexto(html), []);
    });

    it("repete o cabeçalho e o rodapé da primeira página, a menos do aria-current (ADR-3)", () => {
      const primeira = HTML.get(PAGINAS[0] ?? "") ?? "";
      for (const bloco of [CABECALHO, RODAPE]) {
        const aqui = recortar(html, bloco);
        assert.ok(aqui, `${nome} não tem o bloco ${bloco.source.slice(0, 20)}`);
        assert.equal(aqui, recortar(primeira, bloco));
      }
    });

    it("marca como atual só o link da própria página (ADR-3)", () => {
      assert.deepEqual(atuaisDeOutraPagina(html, enderecoDe(nome)), []);
    });

    it("mostra cada trecho de código igual ao arquivo Python que ele aponta (RF-04)", () => {
      assert.deepEqual(trechosDiferentes(html, lerCodigo), []);
    });

    // Uma página de nível sem os trechos passaria no teste acima por não ter o que comparar.
    const nivel = /^nivel-(\d+)\.html$/.exec(nome)?.[1];
    if (nivel) {
      it(`mostra o erro e a correção do nível ${nivel} (RF-04)`, () => {
        assert.deepEqual(
          trechos(html).map((trecho) => trecho.chave),
          [`nivel-${nivel}/erro`, `nivel-${nivel}/correcao`],
        );
      });
    }
  });
}

describe("página licencas.html (RF-13)", () => {
  const html = HTML.get("licencas.html") ?? "";

  it("liga a licença da hash-wasm e as das duas fontes aos arquivos que o site serve", () => {
    assert.deepEqual(
      [...html.matchAll(LICENCA)].map(([, , caminho]) => caminho),
      [
        "/vendor/hash-wasm/LICENSE",
        "/fontes/familjen-grotesk/OFL.txt",
        "/fontes/martian-mono/OFL.txt",
      ],
    );
  });

  it("mostra cada licença igual ao arquivo, com o número de linhas certo no resumo", () => {
    assert.deepEqual(licencasDiferentes(html, lerDePublico), []);
  });

  it("diz de onde vem a hash-wasm e a versão que o package.json instala", () => {
    const pacote = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    const versao = pacote.dependencies["hash-wasm"];
    assert.match(
      html,
      new RegExp(
        `<dd>pacote hash-wasm do npm, versão ${versao.replaceAll(".", "\\.")}, só o arquivo`,
      ),
    );
  });
});

describe("páginas: blocos de código e de licença (RNF-05)", () => {
  it("todo <pre> tem papel de região, nome próprio na página e entra no Tab", () => {
    // Sem papel, o leitor de tela ignora o aria-label de um <pre> e lê o código sem dizer qual é.
    const achados = Object.fromEntries(
      [...HTML].map(([nome, html]) => [
        nome,
        marcas(html)
          .filter((m) => m.nome === "pre")
          .map(({ atributos }) =>
            ["role", "tabindex", "aria-label"].map((a) => atributos.get(a)).join(" | "),
          ),
      ]),
    );
    const doNivel = ["region | 0 | Código com o erro", "region | 0 | Código corrigido"];
    assert.deepEqual(achados, {
      "404.html": [],
      "gerenciador.html": [],
      "index.html": [],
      "licencas.html": [
        "region | 0 | Licença MIT de hash-wasm",
        "region | 0 | Licença BSD-3-Clause do Argon2 do Go",
        "region | 0 | Licença OFL-1.1 de Familjen Grotesk",
        "region | 0 | Licença OFL-1.1 de Martian Mono",
      ],
      "nivel-1.html": doNivel,
      "nivel-2.html": doNivel,
      "nivel-3.html": doNivel,
      "nivel-4.html": doNivel,
      "nivel-5.html": doNivel,
    });
  });
});

describe("páginas: título e descrição próprios (RF-13)", () => {
  it("nenhuma página repete o título ou a descrição de outra", () => {
    for (const extrair of [
      (/** @type {string} */ html) => html.match(/<title>([^<]*)<\/title>/)?.[1],
      (/** @type {string} */ html) =>
        acharMarca(marcas(html), "meta", { name: "description" })?.atributos.get("content"),
    ]) {
      const valores = [...HTML.values()].map(extrair);
      assert.equal(new Set(valores).size, valores.length, valores.join(" | "));
    }
  });
});

for (const nome of FOLHAS) {
  describe(`folha css/${nome}`, () => {
    it("não busca nada de outra origem (RNF-01)", async () => {
      const css = await readFile(new URL(`css/${nome}`, PUBLICO), "utf8");
      assert.deepEqual(recursosDeFora(css), []);
    });
  });
}

// ---------------------------------------------------------------------------
// CONTROLES POSITIVOS
// Uma página ruim, escrita aqui, que cada detector precisa recusar.
// ---------------------------------------------------------------------------

const ENDERECO = `${ORIGEM}/exemplo`;
const BOA = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<title>Exemplo</title><meta name="description" content="Uma página de exemplo.">
<link rel="canonical" href="${ENDERECO}"><meta property="og:url" content="${ENDERECO}">
<meta property="og:title" content="Exemplo"><meta property="og:description" content="Exemplo.">
<meta property="og:image" content="${IMAGEM_SOCIAL}"><meta property="og:image:alt" content="Exemplo.">
<link rel="icon" type="image/svg+xml" href="${ICONE_SVG}"><link rel="apple-touch-icon" href="${ICONE_APPLE}">
<link rel="stylesheet" href="/css/site.css">
</head><body><a href="https://exemplo.invalid/">um link para fora só navega</a>
<!-- <script src="https://exemplo.invalid/comentado.js"></script> --></body></html>`;

describe("detectores das páginas", () => {
  it("a página boa de exemplo passa em todos, com o link para fora e o comentário", () => {
    assert.deepEqual(problemasDaCsp(BOA), []);
    assert.deepEqual(recursosDeFora(BOA, ENDERECO), []);
    assert.deepEqual(inline(BOA), []);
    assert.deepEqual(caminhosRuins(BOA, existeEmPublico), []);
    assert.deepEqual(metadadosAusentes(BOA), []);
    assert.deepEqual(problemasDoEndereco(BOA, ENDERECO), []);
    assert.deepEqual(camposDeTexto(BOA), []);
  });

  it("recusam a CSP ausente, fora do lugar, diferente ou repetida", () => {
    // A lista inteira em cada caso: um defeito só, e só o aviso dele.
    const foraDoLugar = ["a CSP não é o elemento logo depois do charset"];
    const semCsp = BOA.replace(/<meta http-equiv[^>]*>/, "");
    assert.deepEqual(problemasDaCsp(semCsp), foraDoLugar);
    const depois = semCsp.replace(
      "</title>",
      `</title><meta http-equiv="Content-Security-Policy" content="${CSP}">`,
    );
    assert.deepEqual(problemasDaCsp(depois), foraDoLugar);
    const cspFrouxa = CSP.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'");
    assert.deepEqual(problemasDaCsp(BOA.replace(CSP, cspFrouxa)), [
      `a CSP difere da do design: ${cspFrouxa}`,
    ]);
    const dupla = BOA.replace(
      "<title>",
      `<meta http-equiv="content-security-policy" content="x"><title>`,
    );
    assert.deepEqual(problemasDaCsp(dupla), ["há 2 CSPs na página"]);
  });

  it("recusam outro charset e a página sem <head>", () => {
    const foraDoPrimeiro = "o primeiro elemento do <head> não é o <meta charset=utf-8>";
    assert.deepEqual(problemasDaCsp(BOA.replace('charset="utf-8"', 'charset="latin1"')), [
      foraDoPrimeiro,
    ]);
    assert.deepEqual(problemasDaCsp(BOA.replace("<head>", "")), [
      "a página não tem <head>",
      foraDoPrimeiro,
      "a CSP não é o elemento logo depois do charset",
    ]);
  });

  // Um caso por atributo, em lista escrita aqui: tirar um de ATRIBUTOS_DE_RECURSO derruba o dele.
  for (const atributo of [
    "src",
    "href",
    "srcset",
    "data",
    "poster",
    "action",
    "formaction",
    "xlink:href",
    "manifest",
  ]) {
    it(`acham o endereço de outra origem no atributo ${atributo}`, () => {
      const marca = `<x-exemplo ${atributo}="https://exemplo.invalid/a">`;
      assert.deepEqual(recursosDeFora(BOA.replace("</body>", `${marca}</body>`), ENDERECO), [
        marca,
      ]);
    });
  }

  it("acham script, estilo, imagem, fonte e @import de outra origem", () => {
    const ruim = BOA.replace(
      "</body>",
      `<script src="https://exemplo.invalid/a.js"></script><img src="//exemplo.invalid/b.png" alt="">
<img srcset="/a.png 1x, https://exemplo.invalid/c.png 2x" alt=""><svg><image href="data:image/png;base64,AA"/></svg>
<link rel="stylesheet" href="HTTPS://exemplo.invalid/d.css"></body>`,
    );
    const achados = recursosDeFora(ruim, ENDERECO);
    assert.equal(achados.length, 5, achados.join("\n"));
    const folha = `@import "https://exemplo.invalid/e.css";\n.x{background:url('https://exemplo.invalid/f.png')}\n.y{mask:url(#local)}`;
    assert.deepEqual(recursosDeFora(folha), [
      "url(https://exemplo.invalid/f.png)",
      "@import https://exemplo.invalid/e.css",
    ]);
  });

  it("aceitam com endereço absoluto só o canonical da própria página", () => {
    const marca = `<link rel="canonical" href="${ENDERECO}">`;
    for (const outra of [
      `<link rel="canonical" href="${ORIGEM}/outra">`,
      `<link rel="stylesheet" href="${ENDERECO}">`,
      `<link rel="canonical stylesheet" href="${ENDERECO}">`,
      `<script rel="canonical" href="${ENDERECO}">`,
      `<link rel="canonical" src="${ENDERECO}">`,
    ]) {
      const achados = recursosDeFora(BOA.replace(marca, outra), ENDERECO);
      assert.equal(achados.length, 1, outra);
    }
    assert.deepEqual(recursosDeFora(marca), [`<link href="${ENDERECO}">`]);
  });

  it("acham o canonical e o og:url ausentes, de outra página ou repetidos", () => {
    const canonico = `<link rel="canonical" href="${ENDERECO}">`;
    const previa = `<meta property="og:url" content="${ENDERECO}">`;
    for (const [marca, nome] of /** @type {const} */ ([
      [canonico, "canonical"],
      [previa, "og:url"],
    ])) {
      const deOutra = marca.replace(ENDERECO, `${ORIGEM}/outra`);
      assert.deepEqual(problemasDoEndereco(BOA.replace(marca, ""), ENDERECO), [`${nome}: `]);
      assert.deepEqual(problemasDoEndereco(BOA.replace(marca, deOutra), ENDERECO), [
        `${nome}: ${ORIGEM}/outra`,
      ]);
      assert.deepEqual(problemasDoEndereco(BOA.replace(marca, marca + marca), ENDERECO), [
        `${nome}: ${ENDERECO} ${ENDERECO}`,
      ]);
    }
  });

  it("acham o noindex numa página de conteúdo, e a página de erro com endereço e sem ele", () => {
    const fora = `<meta name="robots" content="noindex">`;
    const escondida = BOA.replace("<title>", `${fora}<title>`);
    assert.deepEqual(problemasDoEndereco(escondida, ENDERECO), ["noindex: true"]);
    assert.deepEqual(problemasDoEndereco(fora, undefined), []);
    assert.deepEqual(problemasDoEndereco(BOA, undefined), [
      `canonical: ${ENDERECO}`,
      `og:url: ${ENDERECO}`,
      "noindex: false",
    ]);
  });

  it("acham <style>, <script> sem src, style= e atributo de evento", () => {
    const ruim = BOA.replace(
      "</body>",
      `<style>p{}</style><script>alert(1)</script><p style="color:red" ONCLICK="x()">x</p></body>`,
    );
    assert.deepEqual(inline(ruim), ["<style>", "<script> sem src", "<p style>", "<p onclick>"]);
  });

  it("acham o caminho relativo e o arquivo que não existe", () => {
    const ruim = BOA.replace(
      "</body>",
      `<link rel="stylesheet" href="css/site.css"><script src="/js/nao-existe.js"></script></body>`,
    );
    assert.deepEqual(caminhosRuins(ruim, existeEmPublico), [
      '<link href="css/site.css"> não parte da raiz',
      '<script src="/js/nao-existe.js"> não existe em public/',
    ]);
  });

  it("acham cada metadado ausente", () => {
    const ruim = BOA.replace('lang="pt-BR"', 'lang="en"')
      .replace(/<meta (name|property)="[^"]*" content="[^"]*">/g, "")
      .replace(/<link rel="(icon|apple-touch-icon)"[^>]*>/g, "")
      .replace("<title>Exemplo</title>", "<title> </title>");
    assert.equal(metadadosAusentes(ruim).length, 9, metadadosAusentes(ruim).join("\n"));
  });

  it("acham campo de texto, <textarea>, envio de arquivo e texto editável", () => {
    const ruim = BOA.replace(
      "</body>",
      `<input><input type="PASSWORD"><input type="file"><textarea></textarea><div contenteditable></div>
<input type="radio"><input type="checkbox"></body>`,
    );
    assert.deepEqual(camposDeTexto(ruim), [
      '<input type="text">',
      '<input type="password">',
      '<input type="file">',
      "<textarea>",
      "<div contenteditable>",
    ]);
  });

  it("tiram o comentário que se forma ao tirar outro", () => {
    assert.equal(semComentarios("a<!<!-- x -->-- y -->b"), "ab");
  });

  it("acham o cabeçalho diferente, mas aceitam o aria-current", () => {
    const base = `<header class="topo"><a href="/">Início</a></header><footer>x</footer>`;
    const atual = base.replace('href="/"', 'href="/" aria-current="page"');
    assert.equal(recortar(atual, CABECALHO), recortar(base, CABECALHO));
    const outro = base.replace("Início", "Começo");
    assert.notEqual(recortar(outro, CABECALHO), recortar(base, CABECALHO));
  });

  it("acham o aria-current que aponta para outra página, mas aceitam o da própria", () => {
    const pagina = `<a href="/nivel-2" aria-current="page">Base64</a><a href="/">Início</a>`;
    assert.deepEqual(atuaisDeOutraPagina(pagina, "/nivel-2"), []);
    const copiada = pagina.replace('href="/"', 'href="/" aria-current="page"');
    assert.deepEqual(atuaisDeOutraPagina(copiada, "/nivel-2"), ["/"]);
    assert.deepEqual(atuaisDeOutraPagina(`<span aria-current="step">x</span>`, "/"), [
      "<span> sem href",
    ]);
  });

  it("aceitam a classe aqui do nível atual, mas não outra classe", () => {
    const base = `<header class="topo"><details class="niveis"></details></header>`;
    const atual = base.replace('class="niveis"', 'class="niveis aqui"');
    assert.equal(recortar(atual, CABECALHO), recortar(base, CABECALHO));
    const outra = base.replace('class="niveis"', 'class="niveis aquilo"');
    assert.notEqual(recortar(outra, CABECALHO), recortar(base, CABECALHO));
  });

  it("acham o trecho diferente do arquivo e o arquivo que não existe, com entidades desfeitas", () => {
    const pagina = `<pre><code data-codigo="nivel-7/erro">if a &lt; b &amp;&amp; c:
    print(&quot;x&quot;)</code></pre><!-- <code data-codigo="nivel-7/comentado">x</code> -->
<pre><code data-codigo="nivel-7/correcao">y = 1</code></pre>`;
    /** @type {Record<string, string>} */
    const arquivos = { "nivel_7/erro.py": 'if a < b && c:\n    print("x")\n' };
    const ler = (/** @type {string} */ arquivo) => arquivos[arquivo];
    assert.deepEqual(trechosDiferentes(pagina, ler), [
      "nivel-7/correcao: python/codigos/nivel_7/correcao.py não existe",
    ]);
    arquivos["nivel_7/correcao.py"] = "y = 1\n";
    assert.deepEqual(trechosDiferentes(pagina, ler), []);
    arquivos["nivel_7/correcao.py"] = "y = 1 \n";
    assert.deepEqual(trechosDiferentes(pagina, ler), [
      "nivel-7/correcao: difere de python/codigos/nivel_7/correcao.py",
    ]);
  });

  it("acham a licença diferente do arquivo, a conta de linhas errada e o arquivo que não existe", () => {
    const pagina = `<summary>Licença completa (MIT, 2 linhas, em inglês)</summary>
<pre tabindex="0"><code data-licenca="/a/LICENSE">Copyright &lt;x&gt;
Use à vontade.</code></pre>
<summary>Licença completa (MIT, 1 linhas, em inglês)</summary><pre><code data-licenca="/b/LICENSE">b</code></pre>`;
    /** @type {Record<string, string>} */
    const arquivos = { "/a/LICENSE": "Copyright <x>\nUse à vontade.\n" };
    const ler = (/** @type {string} */ caminho) => arquivos[caminho];
    assert.deepEqual(licencasDiferentes(pagina, ler), ["/b/LICENSE não existe"]);
    arquivos["/b/LICENSE"] = "b\nc\n";
    assert.deepEqual(licencasDiferentes(pagina, ler), [
      "/b/LICENSE: texto diferente",
      "/b/LICENSE: o resumo diz 1 linhas, e o arquivo tem 2",
    ]);
    arquivos["/b/LICENSE"] = "b\n";
    assert.deepEqual(licencasDiferentes(pagina, ler), []);
  });
});
