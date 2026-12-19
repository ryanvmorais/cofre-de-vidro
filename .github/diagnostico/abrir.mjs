// Só abre a página, em contexto novo, até o prazo, e conta quantas vezes a resposta se perde.
// Uso: node abrir.mjs <variante> <minutos> <porta>
import { createServer } from "node:http";

import { webkit } from "@playwright/test";

import { criarServidor } from "../../e2e/servidor.mjs";

const [variante = "", minutos = "8", porta = "4273"] = process.argv.slice(2);
const MINIMA = variante.startsWith("minima");
const COOP = "cross-origin-opener-policy";

const original = criarServidor().listeners("request")[0];
/** @type {string[]} */
let historico = [];
let coopMandado = 0;
const servidor = createServer((pedido, resposta) => {
  historico.push(`+${pedido.url}`);
  resposta.on("finish", () => historico.push(`=${pedido.url}`));
  if (variante.endsWith("close")) resposta.setHeader("Connection", "close");
  if (MINIMA) {
    if (variante === "minima-com-coop") {
      resposta.setHeader(COOP, "same-origin");
      coopMandado++;
    }
    resposta.setHeader("content-type", "text/html; charset=utf-8");
    resposta.end("<!doctype html><title>oi</title><p>oi</p>");
    return;
  }
  const escrever = resposta.writeHead.bind(resposta);
  // @ts-expect-error -- só a forma (status, cabeçalhos) que o servidor do projeto usa.
  resposta.writeHead = (status, cabecalhos) => {
    const novos = Object.fromEntries(
      Object.entries(cabecalhos).filter(
        ([nome]) => !(variante === "sem-coop" && nome.toLowerCase() === COOP),
      ),
    );
    if (Object.keys(novos).some((nome) => nome.toLowerCase() === COOP)) coopMandado++;
    return escrever(status, novos);
  };
  original(pedido, resposta);
});
await new Promise((ok) => servidor.listen(Number(porta), "127.0.0.1", () => ok(null)));

const navegador = await webkit.launch();
const fim = Date.now() + Number(minutos) * 60_000;
let cargas = 0;
let travas = 0;
while (Date.now() < fim) {
  const contexto = await navegador.newContext();
  const pagina = await contexto.newPage();
  historico = [];
  cargas++;
  try {
    await pagina.goto(`http://127.0.0.1:${porta}/nivel-4`, { timeout: 12_000 });
  } catch (erro) {
    travas++;
    console.log(
      "TRAVOU",
      JSON.stringify({
        variante,
        carga: cargas,
        erro: String(erro).split("\n")[0],
        historico: historico.slice(0, 6),
        pagina: pagina.url(),
      }),
    );
  }
  await contexto.close();
}
console.log("RESUMO", JSON.stringify({ variante, cargas, travas, coopMandado }));
await navegador.close();
servidor.closeAllConnections();
servidor.close();
