/**
 * @file Testes do `public/_headers`, os cabeçalhos de cada resposta do site (spec 003, RF-04 a
 * RF-06 e ADR-4).
 *
 * Os valores esperados estão escritos aqui, e não lidos do arquivo: mudar um cabeçalho pede mudar o
 * teste junto. A CSP do cabeçalho é comparada com a da `<meta>` de cada página. O efeito no
 * navegador fica nos testes de `e2e/`.
 */

// @ts-check

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { cabecalhosDe, enderecoDe, lerRegras } from "../scripts/hospedagem.mjs";

// ---------------------------------------------------------------------------
// ARQUIVOS E CONTRATO
// ---------------------------------------------------------------------------

// Relativo a este arquivo (e não ao diretório atual), para o teste rodar de qualquer pasta.
const PUBLICO = fileURLToPath(new URL("../public/", import.meta.url));

// O único arquivo com CSP própria: compilar WebAssembly pede uma permissão que as páginas não têm.
const TRABALHADOR = "js/argon2-trabalhador.js";

const CSP_DO_TRABALHADOR =
  "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; frame-ancestors 'none'";

// Todos os cabeçalhos, menos a CSP. A lista é comparada inteira: um `Cache-Control` a mais, que
// poderia deixar o navegador reusar uma cópia velha (RF-06), também reprova, e a volta da
// `Cross-Origin-Opener-Policy`, com que o WebKit às vezes não abre a página (ADR-4).
const SEM_CSP = {
  "strict-transport-security": "max-age=31536000",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "permissions-policy":
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), " +
    "accelerometer=(), gyroscope=(), magnetometer=()",
  "cross-origin-resource-policy": "same-origin",
};

const ARQUIVOS = readdirSync(PUBLICO, { recursive: true, withFileTypes: true })
  .filter((item) => item.isFile() && item.name !== "_headers")
  .map((item) => relative(PUBLICO, join(item.parentPath, item.name)).replaceAll(sep, "/"));
const PAGINAS = ARQUIVOS.filter((nome) => nome.endsWith(".html"));

const REGRAS = lerRegras(readFileSync(join(PUBLICO, "_headers"), "utf8"));

/**
 * Separa a CSP dos outros cabeçalhos de um caminho.
 *
 * @param {string} caminho O caminho, como `/nivel-1`.
 * @returns {{ csp: string | undefined, resto: Record<string, string> }} A CSP e o resto.
 */
const separarCsp = (caminho) => {
  const { "content-security-policy": csp, ...resto } = cabecalhosDe(REGRAS, caminho);
  return { csp, resto };
};

// ---------------------------------------------------------------------------
// TESTES
// ---------------------------------------------------------------------------

describe("public/_headers", () => {
  it("a lista de arquivos traz as páginas e o Worker", () => {
    // Sem isto, uma lista vazia deixaria os laços abaixo sem nenhum caso.
    for (const nome of ["index.html", "nivel-4.html", "404.html", TRABALHADOR]) {
      assert.ok(ARQUIVOS.includes(nome), nome);
    }
  });

  for (const nome of PAGINAS) {
    it(`a CSP do cabeçalho é a da <meta> do ${nome} mais frame-ancestors (RF-04)`, () => {
      const html = readFileSync(join(PUBLICO, nome), "utf8");
      const meta = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)?.[1];
      assert.ok(meta, "a página não tem a <meta> da CSP");
      assert.equal(separarCsp(enderecoDe(nome)).csp, `${meta}; frame-ancestors 'none'`);
    });
  }

  it("todo arquivo e todo endereço desconhecido recebem os outros cabeçalhos, e só eles (RF-04, RF-06)", () => {
    for (const caminho of [...ARQUIVOS.map(enderecoDe), "/nada", "/a/b/c"]) {
      assert.deepEqual(separarCsp(caminho).resto, SEM_CSP, caminho);
    }
  });

  it("só o arquivo do Worker recebe outra CSP, com o WebAssembly liberado (RF-05)", () => {
    const { csp: geral } = separarCsp("/nada");
    assert.ok(geral, "o endereço desconhecido não tem CSP");
    assert.doesNotMatch(geral, /unsafe/);
    assert.deepEqual(
      ARQUIVOS.filter((nome) => separarCsp(enderecoDe(nome)).csp !== geral),
      [TRABALHADOR],
    );
    assert.equal(separarCsp(`/${TRABALHADOR}`).csp, CSP_DO_TRABALHADOR);
  });
});
