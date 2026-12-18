/**
 * @file Servidor estático local de `public/`, para os testes no navegador e para ver o site.
 *
 * Faz o que a hospedagem fará: serve cada arquivo de `public/` como está, `/` como
 * `index.html`, e devolve o `404.html`, com status 404, a qualquer endereço que não leva a um
 * arquivo (spec 002, RF-13 e ADR-7). Só escuta em 127.0.0.1 e não sai de `public/`: um caminho com
 * `..` cai no 404. Não manda cabeçalho de segurança: a CSP de cada página vem na própria página
 * (ADR-8), e o teste confere essa, não a do servidor.
 *
 * Uso: `node e2e/servidor.mjs [porta]`, com a porta 4173 se nenhuma for dada.
 */

// @ts-check

import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------
// CONFIGURAÇÃO
// ---------------------------------------------------------------------------

// Relativo a este arquivo (e não ao diretório atual), para o servidor subir de qualquer pasta.
const PUBLICO = fileURLToPath(new URL("../public/", import.meta.url));

// Só os tipos que o site serve; extensão desconhecida vai como binário genérico.
/** @type {Record<string, string>} */
const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
};

// ---------------------------------------------------------------------------
// RESPOSTA
// ---------------------------------------------------------------------------

/**
 * Traduz o caminho pedido para um arquivo dentro de `public/`.
 *
 * @param {string} caminho O caminho do endereço, sem a busca (`/css/site.css`).
 * @returns {string | null} O caminho absoluto do arquivo, ou `null` se ele sairia de `public/`.
 */
export const arquivoDe = (caminho) => {
  let decodificado;
  try {
    decodificado = decodeURIComponent(caminho);
  } catch {
    return null;
  }
  const relativo = decodificado.endsWith("/") ? `${decodificado}index.html` : decodificado;
  const absoluto = resolve(PUBLICO, `.${relativo}`);
  // PUBLICO termina no separador: `public-x/` não passa por `public/`.
  return absoluto.startsWith(PUBLICO) ? absoluto : null;
};

/**
 * Lê um arquivo de `public/`, ou devolve `null` se ele não existe ou é uma pasta.
 *
 * @param {string | null} arquivo O caminho absoluto, ou `null`.
 * @returns {Promise<Buffer | null>} O conteúdo, ou `null`.
 */
const ler = async (arquivo) => {
  if (arquivo === null) {
    return null;
  }
  try {
    return await readFile(arquivo);
  } catch {
    return null;
  }
};

/**
 * Cria o servidor, ainda sem escutar.
 *
 * @returns {import("node:http").Server} O servidor de `public/`.
 */
export const criarServidor = () =>
  createServer(async (pedido, resposta) => {
    const { pathname } = new URL(pedido.url ?? "/", "http://127.0.0.1");
    const arquivo = arquivoDe(pathname);
    const conteudo = await ler(arquivo);
    if (conteudo !== null && arquivo !== null) {
      resposta.writeHead(200, {
        "Content-Type": TIPOS[extname(arquivo)] ?? "application/octet-stream",
      });
      resposta.end(conteudo);
      return;
    }
    resposta.writeHead(404, { "Content-Type": TIPOS[".html"] });
    resposta.end(await readFile(resolve(PUBLICO, "404.html")));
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
