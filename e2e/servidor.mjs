/**
 * @file Servidor estático local de `public/`, para os testes no navegador e para ver o site.
 *
 * Responde com os endereços da hospedagem (spec 003, ADR-3): a página atende sem `.html`, o
 * endereço com `.html` redireciona para o sem, cada outro arquivo atende no próprio caminho, e o
 * resto recebe o `404.html`, com status 404. Só escuta em 127.0.0.1 e só serve o que está na lista
 * de arquivos de `public/`: um caminho com `..` ou com `//` não está nela e cai no 404. As
 * respostas 200 e 404 levam os cabeçalhos do `public/_headers` (ADR-5): uma política que quebraria
 * uma página reprova nos testes, antes do deploy.
 *
 * Uso: `node e2e/servidor.mjs [porta]`, com a porta 4173 se nenhuma for dada.
 */

// @ts-check

import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { cabecalhosDe, enderecoDe, lerRegras } from "../scripts/hospedagem.mjs";

// ---------------------------------------------------------------------------
// CONFIGURAÇÃO
// ---------------------------------------------------------------------------

// Relativo a este arquivo (e não ao diretório atual), para o servidor subir de qualquer pasta.
const PUBLICO = fileURLToPath(new URL("../public/", import.meta.url));

// O arquivo dos cabeçalhos, que a hospedagem lê e não serve.
const CABECALHOS = "_headers";

// Só os tipos que o site serve; o arquivo sem extensão (uma licença) ou de extensão desconhecida
// vai como binário genérico.
/** @type {Record<string, string>} */
const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
  ".wasm": "application/wasm",
};

// ---------------------------------------------------------------------------
// RESPOSTA
// ---------------------------------------------------------------------------

/**
 * Lista os arquivos de `public/` que a hospedagem serve. Roda a cada pedido, para um arquivo
 * criado com o servidor no ar aparecer sem reiniciá-lo.
 *
 * @returns {Promise<string[]>} Os caminhos a partir de `public/`, com `/`, como `css/site.css`.
 */
const listarArquivos = async () => {
  const itens = await readdir(PUBLICO, { recursive: true, withFileTypes: true });
  return itens
    .filter((item) => item.isFile())
    .map((item) => relative(PUBLICO, join(item.parentPath, item.name)).replaceAll(sep, "/"))
    .filter((nome) => nome !== CABECALHOS);
};

/**
 * Separa o caminho e a busca do texto de um pedido, sem normalizar nada: o caminho só serve para
 * ser comparado com os endereços que existem.
 *
 * @param {string} pedido O texto do pedido, como `/nivel-1?x=1`.
 * @returns {{ caminho: string | null, busca: string }} O caminho decodificado, ou `null` se a
 *   codificação dele for inválida, e a busca com o `?`, ou vazia.
 */
const separar = (pedido) => {
  const corte = pedido.indexOf("?");
  const cru = corte === -1 ? pedido : pedido.slice(0, corte);
  const busca = corte === -1 ? "" : pedido.slice(corte);
  try {
    return { caminho: decodeURIComponent(cru), busca };
  } catch {
    return { caminho: null, busca };
  }
};

/**
 * Cria o servidor, ainda sem escutar.
 *
 * @returns {import("node:http").Server} O servidor de `public/`.
 */
export const criarServidor = () =>
  createServer(async (pedido, resposta) => {
    const { caminho, busca } = separar(pedido.url ?? "/");
    const arquivos = await listarArquivos();
    // Lido a cada pedido, como a lista. Um `_headers` com erro derruba o servidor com a mensagem:
    // responder sem os cabeçalhos esconderia o erro.
    const regras = lerRegras(await readFile(join(PUBLICO, CABECALHOS), "utf8"));
    const cabecalhos = cabecalhosDe(regras, caminho ?? "/");

    // 1. O endereço de um arquivo.
    const arquivo = arquivos.find((nome) => enderecoDe(nome) === caminho);
    if (arquivo !== undefined) {
      const tipo = TIPOS[extname(arquivo)] ?? "application/octet-stream";
      resposta.writeHead(200, { "content-type": tipo, ...cabecalhos });
      resposta.end(await readFile(join(PUBLICO, arquivo)));
      return;
    }

    // 2. O endereço de uma página com `.html`. O destino sai do arquivo achado, nunca do texto do
    // pedido: `//outra-origem/pagina.html` viraria um redirecionamento para fora do site.
    const pagina = arquivos.find((nome) => nome.endsWith(".html") && `/${nome}` === caminho);
    if (pagina !== undefined) {
      resposta.writeHead(307, { Location: `${enderecoDe(pagina)}${busca}` });
      resposta.end();
      return;
    }

    // 3. Nenhum arquivo.
    resposta.writeHead(404, { "content-type": TIPOS[".html"], ...cabecalhos });
    resposta.end(await readFile(join(PUBLICO, "404.html")));
  });

// ---------------------------------------------------------------------------
// PONTO DE ENTRADA
// Só escuta quando rodado direto; importado (nos testes), só oferece as funções.
// ---------------------------------------------------------------------------

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const porta = Number(process.argv[2] ?? 4173);
  criarServidor().listen(porta, "127.0.0.1", () => {
    console.log(`Servindo public/ em http://127.0.0.1:${porta}/`);
  });
}
