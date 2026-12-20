/**
 * @file Os cabeçalhos de segurança nas respostas do servidor local (spec 003, RF-04 e RF-05).
 *
 * Os outros testes do navegador só provam que o site funciona com os cabeçalhos da hospedagem se o
 * servidor os mandar de verdade: aqui cada tipo de resposta é conferido por HTTP. O conteúdo do
 * `public/_headers` é conferido no `test/cabecalhos.test.js`.
 */

// @ts-check

import { expect, test } from "@playwright/test";

// As duas políticas, escritas aqui e não lidas do `_headers`: o servidor o lê, e comparar com a
// mesma leitura deixaria passar um erro dela.
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; " +
  "worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const CSP_DO_TRABALHADOR =
  "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; frame-ancestors 'none'";

for (const [caso, caminho, status, csp] of /** @type {const} */ ([
  ["a página", "/nivel-4", 200, CSP],
  ["a folha de estilo", "/css/site.css", 200, CSP],
  ["o arquivo do Worker", "/js/argon2-trabalhador.js", 200, CSP_DO_TRABALHADOR],
  ["a página de erro", "/a/b/c", 404, CSP],
  ["a página de erro de um endereço mal codificado", "/%", 404, CSP],
])) {
  test(`${caso} vem com os cabeçalhos da hospedagem: ${caminho}`, async ({ request }) => {
    const resposta = await request.get(caminho);
    expect(resposta.status()).toBe(status);
    // `headersArray` mostra um cabeçalho repetido, que `headers()` juntaria.
    const politicas = resposta
      .headersArray()
      .filter(({ name }) => name.toLowerCase() === "content-security-policy")
      .map(({ value }) => value);
    expect(politicas).toEqual([csp]);
    expect(resposta.headers()).toMatchObject({
      "strict-transport-security": "max-age=31536000",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "permissions-policy":
        "camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), " +
        "accelerometer=(), gyroscope=(), magnetometer=()",
      "cross-origin-resource-policy": "same-origin",
    });
  });
}
