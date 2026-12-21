/**
 * @file As regras da hospedagem (spec 003), em funções puras, menos a que lista `public/`.
 *
 * A hospedagem dá a cada página um endereço sem `.html` (ADR-3) e a cada resposta os cabeçalhos do
 * `public/_headers` (ADR-4). O servidor local, a conferência do site no ar e os testes usam as
 * regras daqui, para responder e conferir o mesmo que ela. A origem do site sai da rota do
 * `wrangler.json` (ADR-2).
 */

// @ts-check

import { readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";

// ---------------------------------------------------------------------------
// ARQUIVOS
// ---------------------------------------------------------------------------

/**
 * Lista os arquivos que a hospedagem serve: todos os da pasta, menos o `_headers`, que ela lê e não
 * serve.
 *
 * @param {string} pasta A pasta `public/`.
 * @returns {Promise<string[]>} Os caminhos a partir dela, com `/`, como `css/site.css`.
 */
export const arquivosServidos = async (pasta) => {
  const itens = await readdir(pasta, { recursive: true, withFileTypes: true });
  return itens
    .filter((item) => item.isFile())
    .map((item) => relative(pasta, join(item.parentPath, item.name)).replaceAll(sep, "/"))
    .filter((nome) => nome !== "_headers");
};

// ---------------------------------------------------------------------------
// ENDEREÇOS
// ---------------------------------------------------------------------------

/**
 * Diz o endereço de um arquivo de `public/`: a página perde o `.html`, o `index.html` vira a
 * própria pasta, e o resto fica com o caminho que tem.
 *
 * @param {string} arquivo O caminho a partir de `public/`, com `/`, como `css/site.css`.
 * @returns {string} O endereço, como `/nivel-1`, `/` ou `/css/site.css`.
 */
export const enderecoDe = (arquivo) => `/${arquivo}`.replace(/(?<=\/)index\.html$|\.html$/, "");

/**
 * Diz a origem pública do site, que tem uma fonte só: a rota do `wrangler.json` (ADR-2). Com
 * `enderecoDe` no fim, é o endereço absoluto de um arquivo.
 *
 * @param {{ routes: [{ pattern: string }] }} configuracao O `wrangler.json` lido.
 * @returns {string} A origem, sem a barra final, como `https://example.com`.
 */
export const origemPublica = (configuracao) => `https://${configuracao.routes[0].pattern}`;

// ---------------------------------------------------------------------------
// CABEÇALHOS
// A plataforma ignora a linha do `_headers` que não entende e só avisa no log do deploy. Aqui a
// linha é erro, para um cabeçalho de segurança não sumir sem ninguém notar (ADR-5).
// ---------------------------------------------------------------------------

/**
 * @typedef {object} Regra Um caminho do `_headers` com o que muda nele.
 * @property {string} caminho `/*`, que vale para todo caminho, ou um caminho exato.
 * @property {Set<string>} remove Os cabeçalhos herdados que saem, em minúsculas.
 * @property {Map<string, string>} define Os cabeçalhos que entram, com o nome em minúsculas.
 */

// O único padrão com curinga que o leitor aceita.
const TODOS = "/*";

// Um caminho exato: sem curinga, sem `:nome` e sem caractere que precise de codificação.
const CAMINHO_EXATO = /^\/(?!\/)[\w./-]*$/;

// O começo de um caminho, com barra ou com endereço inteiro (`https://…`), como a plataforma
// decide. Sem o segundo caso, `https://…` passaria por um cabeçalho chamado `https`.
const PARECE_CAMINHO = /^(?:\/|\S+:\/\/)/;

// `! Nome`: sem o espaço, a plataforma ignora a linha, e o valor herdado fica.
const REMOCAO = /^! ([\w-]+)$/;

// `Nome: valor`. O valor vai até o fim da linha, porque pode ter outro `:` dentro.
const CABECALHO = /^([\w-]+):\s*(\S.*)$/;

/**
 * Junta os cabeçalhos que um caminho recebe. Em cada regra, a remoção vem antes da definição, como
 * na plataforma.
 *
 * @param {Regra[]} regras As regras, como `lerRegras` as devolve.
 * @param {string} caminho O caminho pedido, sem a busca, como `/nivel-1`.
 * @returns {Record<string, string>} Os cabeçalhos, com o nome em minúsculas.
 * @throws {Error} Se duas regras definem o mesmo cabeçalho, que a plataforma somaria com vírgula,
 *   ou se uma regra tira um cabeçalho que nenhuma anterior definiu. `lerRegras` já recusa os dois
 *   casos.
 */
export const cabecalhosDe = (regras, caminho) => {
  /** @type {Map<string, string>} */
  const cabecalhos = new Map();
  for (const regra of regras) {
    if (regra.caminho !== TODOS && regra.caminho !== caminho) continue;
    for (const nome of regra.remove) {
      if (!cabecalhos.delete(nome)) {
        throw new Error(
          `_headers: ${regra.caminho} tira ${nome}, que nenhuma regra anterior define`,
        );
      }
    }
    for (const [nome, valor] of regra.define) {
      if (cabecalhos.has(nome)) {
        throw new Error(`_headers: ${regra.caminho} somaria outro valor a ${nome}`);
      }
      cabecalhos.set(nome, valor);
    }
  }
  return Object.fromEntries(cabecalhos);
};

/**
 * Lê o texto do `_headers`. Aceita só o que o site usa: `/*`, caminho exato, comentário, cabeçalho
 * e a remoção com `!`.
 *
 * @param {string} texto O conteúdo do arquivo.
 * @returns {Regra[]} As regras na ordem em que a plataforma as aplica: a dos bytes do caminho, e
 *   não a do arquivo.
 * @throws {Error} Se uma linha não é nada disso, se um caminho ou um cabeçalho se repete, ou no que
 *   `cabecalhosDe` recusa.
 */
export const lerRegras = (texto) => {
  /** @type {Map<string, Regra>} */
  const regras = new Map();
  /** @type {Regra | undefined} */
  let regra;

  for (const [indice, crua] of texto.split("\n").entries()) {
    const linha = crua.trim();
    if (linha === "" || linha.startsWith("#")) continue;
    const erro = (/** @type {string} */ motivo) =>
      new Error(`_headers, linha ${indice + 1}: ${motivo}: ${linha}`);

    if (PARECE_CAMINHO.test(linha)) {
      if (linha !== TODOS && !CAMINHO_EXATO.test(linha)) throw erro("padrão de caminho não aceito");
      if (regras.has(linha)) throw erro("caminho repetido");
      regra = { caminho: linha, remove: new Set(), define: new Map() };
      regras.set(linha, regra);
      continue;
    }

    if (regra === undefined) throw erro("cabeçalho fora de uma regra");

    const removido = REMOCAO.exec(linha)?.[1];
    if (removido !== undefined) {
      regra.remove.add(removido.toLowerCase());
      continue;
    }

    const [, nome, valor] = CABECALHO.exec(linha) ?? [];
    if (nome === undefined || valor === undefined) throw erro("linha que não é um cabeçalho");
    if (regra.define.has(nome.toLowerCase())) throw erro("cabeçalho repetido na regra");
    regra.define.set(nome.toLowerCase(), valor);
  }

  // O caminho só tem ASCII (`CAMINHO_EXATO`): comparar os textos é comparar os bytes.
  const ordenadas = [...regras.values()].sort((a, b) => (a.caminho < b.caminho ? -1 : 1));
  // Monta cada caminho uma vez, para o conflito entre regras aparecer já na leitura.
  for (const { caminho } of ordenadas) cabecalhosDe(ordenadas, caminho);
  return ordenadas;
};
