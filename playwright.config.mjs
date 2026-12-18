/**
 * @file Configuração do Playwright: os testes de `e2e/` num navegador de verdade (spec 002, ADR-7).
 *
 * Cada execução sobe o `e2e/servidor.mjs`, que serve `public/` como a hospedagem fará, e os
 * testes só falam com ele. No CI rodam o Chromium, o Firefox e o WebKit (o motor do Safari);
 * localmente, só o Chromium, a menos que `NAVEGADORES=todos` peça os três.
 */

// @ts-check

import { defineConfig, devices } from "@playwright/test";

// ---------------------------------------------------------------------------
// AMBIENTE
// ---------------------------------------------------------------------------

const NO_CI = Boolean(process.env.CI);
const PORTA = 4173;
const ENDERECO = `http://127.0.0.1:${PORTA}`;

// Os três motores do RNF-07. Localmente o Chromium basta para o dia a dia, e os três pesam na
// memória de uma máquina modesta.
const TODOS_OS_NAVEGADORES = NO_CI || process.env.NAVEGADORES === "todos";
const NAVEGADORES = [
  { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  { name: "firefox", use: { ...devices["Desktop Firefox"] } },
  { name: "webkit", use: { ...devices["Desktop Safari"] } },
];

export default defineConfig({
  testDir: "e2e",
  // Um `test.only` esquecido não pode passar no CI deixando o resto de fora.
  forbidOnly: NO_CI,
  // Sem nova tentativa: um teste que passa na segunda vez esconde um defeito.
  retries: 0,
  // Dois trabalhadores localmente, para caber numa máquina com pouca memória.
  workers: NO_CI ? undefined : 2,
  reporter: NO_CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: ENDERECO,
    trace: "retain-on-failure",
  },
  projects: TODOS_OS_NAVEGADORES ? NAVEGADORES : NAVEGADORES.slice(0, 1),
  webServer: {
    command: `node e2e/servidor.mjs ${PORTA}`,
    // A raiz ainda responde 404 enquanto não há página inicial; o 404.html sempre responde 200.
    url: `${ENDERECO}/404.html`,
    reuseExistingServer: !NO_CI,
  },
});
