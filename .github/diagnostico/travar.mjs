/* eslint-disable no-undef -- temporário: roda código da página; não vai à main */
// Abre a página em laço, no WebKit, até o prazo, e diz o que estava aberto em cada travamento.
// Uso: node travar.mjs <variante> <minutos> <porta>
import { createServer } from "node:http";

import { webkit } from "@playwright/test";

import { criarServidor } from "../../e2e/servidor.mjs";

const [variante = "", minutos = "8", porta = "4273"] = process.argv.slice(2);
const ATAQUE = variante.startsWith("ataque");
const TRACE = !variante.includes("sem-trace");
const FECHAR = variante.includes("close");
const PAGINA = variante === "outra-pagina" ? "/nivel-2" : "/nivel-4";

// O servidor do projeto, com um registro de cada pedido em volta.
const original = criarServidor().listeners("request")[0];
let conexoes = 0;
let recusas = 0;
/** @type {Map<number, object>} */
const abertos = new Map();
/** @type {string[]} */
let historico = [];
let n = 0;
const servidor = createServer((pedido, resposta) => {
  const id = ++n;
  abertos.set(id, { url: pedido.url, desde: Date.now() });
  historico.push(`+${id} ${pedido.url}`);
  if (FECHAR) resposta.setHeader("Connection", "close");
  resposta.on("finish", () => {
    abertos.delete(id);
    historico.push(`=${id}`);
  });
  resposta.on("close", () => {
    if (abertos.delete(id)) historico.push(`x${id}`);
  });
  const escrever = resposta.writeHead.bind(resposta);
  // @ts-expect-error -- só a forma (status, cabeçalhos) que o servidor do projeto usa.
  resposta.writeHead = (status, cabecalhos) =>
    escrever(
      status,
      Object.fromEntries(
        Object.entries(cabecalhos).filter(
          ([nome]) =>
            !(variante.includes("sem-coop") && nome.toLowerCase() === "cross-origin-opener-policy"),
        ),
      ),
    );
  original(pedido, resposta);
});
servidor.on("connection", () => conexoes++);
servidor.on("clientError", () => recusas++);
await new Promise((ok) => servidor.listen(Number(porta), "127.0.0.1", () => ok(null)));

const navegador = await webkit.launch();
const fim = Date.now() + Number(minutos) * 60_000;
let cargas = 0;
let travas = 0;
let naAbertura = 0;
let maior = 0;
/** @type {string} */
let anterior = "nenhum";
while (Date.now() < fim) {
  const contexto = await navegador.newContext({ viewport: { width: 1280, height: 720 } });
  if (TRACE) await contexto.tracing.start({ screenshots: true, snapshots: true, sources: true });
  const pagina = await contexto.newPage();
  /** @type {Set<string>} */
  const pendentes = new Set();
  /** @type {string[]} */
  const eventos = [];
  pagina.on("request", (r) => pendentes.add(r.url()));
  pagina.on("requestfinished", (r) => pendentes.delete(r.url()));
  pagina.on("requestfailed", (r) => eventos.push(`falhou ${r.url()} ${r.failure()?.errorText}`));
  pagina.on("domcontentloaded", () => eventos.push("domcontentloaded"));
  pagina.on("crash", () => eventos.push("crash"));
  historico = [];
  conexoes = 0;
  const inicio = Date.now();
  cargas++;
  try {
    await pagina.goto(`http://127.0.0.1:${porta}${PAGINA}`, { timeout: 12_000 });
    maior = Math.max(maior, Date.now() - inicio);
    if (ATAQUE) {
      await pagina.getByRole("button", { name: "Atacar o cofre" }).click();
      await pagina.waitForFunction(() =>
        /^Palpite ([3-9]|\d\d+) de/.test(document.getElementById("contagem")?.textContent ?? ""),
      );
      // Metade fecha no meio do ataque, metade depois de ele acabar, como os testes.
      if (cargas % 2) {
        await pagina.getByRole("button", { name: "Pular para o fim" }).click();
        await pagina.waitForFunction(() => document.body.dataset.fase === "aberto");
        anterior = "ataque acabado";
      } else anterior = "ataque no meio";
    } else anterior = "só a página";
  } catch (erro) {
    travas++;
    if (String(erro).includes("page.goto")) naAbertura++;
    const responde = await Promise.race([
      pagina
        .evaluate(() => [
          document.readyState,
          document.getElementById("contagem")?.textContent,
          document.getElementById("status")?.textContent?.slice(0, 160),
          document.body.dataset.fase,
          performance.getEntriesByType("resource").map((r) => [r.name, Math.round(r.duration)]),
        ])
        .catch((e) => `erro ${e.message.split("\n")[0]}`),
      new Promise((ok) => setTimeout(() => ok("a página não responde"), 3000)),
    ]);
    console.log(
      "TRAVOU",
      JSON.stringify({
        variante,
        carga: cargas,
        anterior,
        erro: String(erro).split("\n")[0],
        pendentesNaPagina: [...pendentes],
        abertosNoServidor: [...abertos.values()],
        historico,
        conexoes,
        recusas,
        eventos,
        responde,
      }),
    );
  }
  if (TRACE) await contexto.tracing.stop();
  await contexto.close();
}
console.log(
  "RESUMO",
  JSON.stringify({ variante, cargas, travas, naAbertura, maiorCargaMs: maior }),
);
await navegador.close();
servidor.closeAllConnections();
servidor.close();
