/**
 * @file Confere o site no ar contra a pasta `public/` (spec 003, RF-10 e ADR-7).
 *
 * Os testes garantem o que é enviado, não o que chega: uma configuração da plataforma pode injetar
 * um script numa página, reescrever um arquivo ou deixar uma resposta sem os cabeçalhos. Este
 * script pede cada arquivo ao endereço público e compara os bytes, o tipo, os cabeçalhos e o cache
 * com o que o repositório manda servir. Confere também os redirecionamentos, a página de erro e o
 * `http://`.
 *
 * A rede e a espera entram por parâmetro, para os testes rodarem sem as duas. Só usa módulos do
 * Node: o deploy roda o script sem instalar as dependências do projeto (ADR-6).
 *
 * Uso: `pnpm hospedagem:conferir`. Escreve uma tabela no terminal e, no GitHub Actions, também no
 * resumo do run. Sai com código 1 se algo continuar diferente depois das novas tentativas.
 */

// @ts-check

import { appendFile, readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  arquivosServidos,
  cabecalhosDe,
  enderecoDe,
  lerRegras,
  origemPublica,
} from "./hospedagem.mjs";

/**
 * @typedef {(endereco: string) => Promise<Response>} Buscar Faz um pedido, sem seguir
 *   redirecionamento.
 */

/**
 * @typedef {object} Site O que conferir, e contra o quê.
 * @property {string} origem A origem pública, sem a barra final, como `https://example.com`.
 * @property {string} pasta A pasta `public/`.
 * @property {Buscar} buscar Faz os pedidos.
 */

/**
 * @typedef {object} Caso Um pedido e o que a resposta tem de ser.
 * @property {string} endereco O endereço pedido, inteiro.
 * @property {(resposta: Response, corpo: Buffer) => string[]} comparar Diz o que veio diferente;
 *   vazia se a resposta é a esperada.
 */

/**
 * @typedef {object} Verificacao Uma linha da tabela.
 * @property {string} nome O que ela confere.
 * @property {number} pedidos Quantos pedidos fez.
 * @property {string[]} problemas O que veio diferente, com o endereço na frente; vazia se passou.
 */

/**
 * @typedef {object} Resultado
 * @property {Verificacao[]} verificacoes As da última tentativa.
 * @property {boolean} ok Se todas passaram.
 * @property {number} tentativa Em que tentativa saiu o resultado, a partir de 1.
 */

// ---------------------------------------------------------------------------
// CONSTANTES
// ---------------------------------------------------------------------------

// Relativo a este arquivo (e não ao diretório atual), para o script rodar de qualquer pasta.
const RAIZ = fileURLToPath(new URL("../", import.meta.url));

// O `Content-Type` que a plataforma dá a cada extensão. O arquivo sem extensão (uma licença) sai
// sem o cabeçalho.
/** @type {Record<string, string>} */
const TIPOS = {
  "": "",
  ".css": "text/css",
  ".html": "text/html",
  ".js": "text/javascript",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain",
  ".woff2": "font/woff2",
  ".xml": "application/xml",
};

// O cache padrão da plataforma: o navegador pergunta se o arquivo mudou antes de reusar a cópia
// (RF-06).
const CACHE = "public, max-age=0, must-revalidate";

// Um caminho que não existe em `public/`, com subpastas: a página de erro vale em qualquer nível.
const CAMINHO_INEXISTENTE = "/conferencia/caminho/inexistente";

// A linha que fecha o bloco que a plataforma pode pôr na frente do `robots.txt`.
const FIM_DO_BLOCO = "# END Cloudflare Managed Content";

// Sem limite, uma conexão que abre e não responde prenderia o run.
const TEMPO_LIMITE_MS = 30_000;

// Logo depois do deploy, um ponto da rede ainda pode servir a versão anterior.
const TENTATIVAS = 4;
const PAUSA_MS = 30_000;

// ---------------------------------------------------------------------------
// COMPARAÇÕES
// Cada uma devolve a lista do que veio diferente, vazia quando a resposta é a esperada.
// ---------------------------------------------------------------------------

/**
 * Compara o status.
 *
 * @param {Response} resposta A resposta.
 * @param {number} esperado O status esperado.
 * @returns {string[]} O problema, se há.
 */
const compararStatus = (resposta, esperado) =>
  resposta.status === esperado ? [] : [`status ${resposta.status}, esperado ${esperado}`];

/**
 * Compara o corpo, byte a byte.
 *
 * @param {Buffer} corpo O corpo recebido, já descomprimido.
 * @param {Buffer} esperado O arquivo de `public/`.
 * @returns {string[]} O problema, se há.
 */
const compararCorpo = (corpo, esperado) =>
  corpo.equals(esperado)
    ? []
    : [`corpo diferente (${corpo.length} bytes, esperados ${esperado.length})`];

/**
 * Compara cabeçalhos pelo valor exato. Um cabeçalho que chega duas vezes vem com os valores unidos
 * por vírgula, e por isso também reprova.
 *
 * @param {Response} resposta A resposta.
 * @param {Record<string, string>} esperados O valor de cada cabeçalho.
 * @returns {string[]} Um problema por cabeçalho que faltou ou veio com outro valor.
 */
const compararCabecalhos = (resposta, esperados) =>
  Object.entries(esperados).flatMap(([nome, valor]) => {
    const recebido = resposta.headers.get(nome);
    if (recebido === valor) return [];
    return [recebido === null ? `falta ${nome}` : `${nome} diferente: ${recebido}`];
  });

/**
 * Compara o tipo do conteúdo. A plataforma manda uns com `charset=utf-8` e outros sem; qualquer
 * outro `charset` reprova.
 *
 * @param {Response} resposta A resposta.
 * @param {string} arquivo O arquivo de `public/`.
 * @returns {string[]} O problema, se há.
 */
const compararTipo = (resposta, arquivo) => {
  const recebido = resposta.headers.get("content-type") ?? "";
  if (recebido.replace(/; ?charset=utf-8$/i, "") === TIPOS[extname(arquivo)]) return [];
  return [`content-type diferente: ${recebido || "nenhum"}`];
};

/**
 * Confere se a resposta redireciona para um endereço.
 *
 * @param {Response} resposta A resposta.
 * @param {string} pedido O endereço pedido, inteiro: um `Location` relativo parte dele.
 * @param {string} destino O endereço esperado, inteiro.
 * @returns {string[]} O problema, se há.
 */
const compararDestino = (resposta, pedido, destino) => {
  const local = resposta.headers.get("location");
  if (resposta.status < 300 || resposta.status >= 400 || local === null) {
    return [`status ${resposta.status}, sem redirecionar`];
  }
  return new URL(local, pedido).href === destino ? [] : [`redireciona para ${local}`];
};

/**
 * Tira do `robots.txt` o bloco que a plataforma pode pôr na frente dele.
 *
 * @param {Buffer} corpo O `robots.txt` como chegou.
 * @returns {Buffer} O que vem depois do bloco, sem as linhas em branco que o separam; o corpo
 *   intacto se não há bloco.
 */
const semBloco = (corpo) => {
  const texto = corpo.toString("utf8");
  const fim = texto.indexOf(FIM_DO_BLOCO);
  if (fim === -1) return corpo;
  return Buffer.from(texto.slice(fim + FIM_DO_BLOCO.length).replace(/^[\r\n]+/, ""));
};

// ---------------------------------------------------------------------------
// CONFERÊNCIA
// ---------------------------------------------------------------------------

/**
 * Faz um pedido e compara a resposta. Uma falha de conexão é um problema deste pedido, e não o fim
 * da conferência: a tabela mostra tudo de uma vez.
 *
 * @param {Buscar} buscar Faz o pedido.
 * @param {Caso} caso O pedido e a comparação.
 * @returns {Promise<string[]>} Os problemas, com o endereço na frente.
 */
const conferirCaso = async (buscar, { endereco, comparar }) => {
  /** @type {Response} */
  let resposta;
  /** @type {Buffer} */
  let corpo;
  try {
    resposta = await buscar(endereco);
    corpo = Buffer.from(await resposta.arrayBuffer());
  } catch (erro) {
    // O `fetch` só diz "fetch failed"; o motivo (DNS, conexão recusada) vem na causa.
    const causa = erro instanceof Error && erro.cause instanceof Error ? erro.cause : erro;
    return [`${endereco}: não respondeu (${causa instanceof Error ? causa.message : causa})`];
  }
  return comparar(resposta, corpo).map((problema) => `${endereco}: ${problema}`);
};

/**
 * Confere o site uma vez.
 *
 * @param {Site} site O que conferir, e contra o quê.
 * @returns {Promise<Verificacao[]>} As verificações do design, na ordem dele.
 * @throws {Error} Se `public/` não pode ser lida, se o `_headers` tem erro ou se a pasta tem um
 *   arquivo de tipo que a conferência não conhece: sem isso não há com o que comparar.
 */
export const conferir = async ({ origem, pasta, buscar }) => {
  // 1. O que o repositório manda servir.
  const regras = lerRegras(await readFile(join(pasta, "_headers"), "utf8"));
  const paginaDeErro = await readFile(join(pasta, "404.html"));
  const arquivos = await Promise.all(
    (await arquivosServidos(pasta)).map(async (nome) => {
      if (!Object.hasOwn(TIPOS, extname(nome))) throw new Error(`tipo desconhecido: ${nome}`);
      return { nome, conteudo: await readFile(join(pasta, nome)) };
    }),
  );
  const inseguro = `${origem.replace("https:", "http:")}/`;

  // 2. Cada pedido, com o que a resposta tem de ser.
  /** @type {[nome: string, casos: Caso[]][]} */
  const verificacoes = [
    [
      "Cada arquivo",
      arquivos.map(({ nome, conteudo }) => ({
        endereco: origem + enderecoDe(nome),
        comparar: (resposta, corpo) => [
          ...compararStatus(resposta, 200),
          ...compararCorpo(nome === "robots.txt" ? semBloco(corpo) : corpo, conteudo),
          ...compararTipo(resposta, nome),
          ...compararCabecalhos(resposta, {
            ...cabecalhosDe(regras, enderecoDe(nome)),
            "cache-control": CACHE,
          }),
        ],
      })),
    ],
    [
      "Endereço com .html",
      arquivos
        .filter(({ nome }) => nome.endsWith(".html"))
        .map(({ nome }) => ({
          endereco: `${origem}/${nome}`,
          comparar: (resposta) =>
            compararDestino(resposta, `${origem}/${nome}`, origem + enderecoDe(nome)),
        })),
    ],
    [
      "Página de erro",
      [
        {
          endereco: origem + CAMINHO_INEXISTENTE,
          comparar: (resposta, corpo) => [
            ...compararStatus(resposta, 404),
            ...compararCorpo(corpo, paginaDeErro),
            ...compararTipo(resposta, "404.html"),
            ...compararCabecalhos(resposta, cabecalhosDe(regras, CAMINHO_INEXISTENTE)),
          ],
        },
      ],
    ],
    [
      "_headers não é servido",
      [
        {
          endereco: `${origem}/_headers`,
          comparar: (resposta) => compararStatus(resposta, 404),
        },
      ],
    ],
    [
      "http:// vai para https://",
      [
        {
          endereco: inseguro,
          comparar: (resposta) => compararDestino(resposta, inseguro, `${origem}/`),
        },
      ],
    ],
  ];

  // 3. Os pedidos. Os de uma verificação saem juntos: com o site fora do ar, a espera é a de um
  // tempo limite por verificação, e não a da soma dos arquivos.
  /** @type {Verificacao[]} */
  const feitas = [];
  for (const [nome, casos] of verificacoes) {
    const problemas = await Promise.all(casos.map((caso) => conferirCaso(buscar, caso)));
    feitas.push({ nome, pedidos: casos.length, problemas: problemas.flat() });
  }
  return feitas;
};

/**
 * Confere o site e, enquanto algo vem diferente, confere de novo depois de uma pausa. A versão nova
 * pode levar alguns segundos para chegar a toda a rede; um defeito de verdade falha em todas.
 *
 * @param {Site} site O que conferir, e contra o quê.
 * @param {object} espera Como esperar e avisar.
 * @param {(ms: number) => Promise<unknown>} espera.esperar Faz a pausa.
 * @param {(texto: string) => void} espera.avisar Recebe a tabela de cada tentativa que será
 *   repetida: se a seguinte passa, o que falhou só fica ali.
 * @returns {Promise<Resultado>} O resultado da última tentativa.
 * @throws {Error} O que `conferir` lança: um erro no repositório não melhora esperando.
 */
export const conferirComEspera = async (site, { esperar, avisar }) => {
  for (let tentativa = 1; ; tentativa += 1) {
    const verificacoes = await conferir(site);
    const ok = verificacoes.every(({ problemas }) => problemas.length === 0);
    const resultado = { verificacoes, ok, tentativa };
    if (ok || tentativa === TENTATIVAS) return resultado;
    avisar(`${montarTabela(resultado)}\n\nDe novo em ${PAUSA_MS / 1000} s.\n`);
    await esperar(PAUSA_MS);
  }
};

// ---------------------------------------------------------------------------
// SAÍDA
// ---------------------------------------------------------------------------

/**
 * Monta a tabela do resultado em Markdown, para o terminal e para o resumo do run.
 *
 * @param {Resultado} resultado O que a conferência devolveu.
 * @returns {string} O título, a tentativa e uma linha por verificação.
 */
export const montarTabela = ({ verificacoes, ok, tentativa }) => {
  // O problema traz valores que o servidor mandou: sem o escape, uma barra vertical abriria outra
  // coluna. A barra invertida vem antes, ou escaparia o escape.
  /** @param {string} texto */
  const celula = (texto) => texto.replaceAll("\\", "\\\\").replaceAll("|", "\\|");
  return [
    "## Conferência da hospedagem",
    "",
    `${ok ? "Passou" : "Falhou"} na tentativa ${tentativa} de ${TENTATIVAS}.`,
    "",
    "| Verificação | Pedidos | Resultado |",
    "| --- | --- | --- |",
    ...verificacoes.map(({ nome, pedidos, problemas }) => {
      const resultado = problemas.length === 0 ? "ok" : problemas.map(celula).join("<br>");
      return `| ${nome} | ${pedidos} | ${resultado} |`;
    }),
  ].join("\n");
};

// ---------------------------------------------------------------------------
// PONTO DE ENTRADA
// Só confere quando rodado direto; importado (nos testes), só oferece as funções.
// ---------------------------------------------------------------------------

if (import.meta.main) {
  const configuracao = JSON.parse(await readFile(join(RAIZ, "wrangler.json"), "utf8"));
  const resultado = await conferirComEspera(
    {
      origem: origemPublica(configuracao),
      pasta: join(RAIZ, "public"),
      buscar: (endereco) =>
        fetch(endereco, { redirect: "manual", signal: AbortSignal.timeout(TEMPO_LIMITE_MS) }),
    },
    {
      esperar: (ms) => new Promise((resolver) => setTimeout(resolver, ms)),
      avisar: console.log,
    },
  );
  const tabela = montarTabela(resultado);
  console.log(tabela);
  const resumo = process.env["GITHUB_STEP_SUMMARY"];
  if (resumo) await appendFile(resumo, `${tabela}\n`);
  process.exitCode = resultado.ok ? 0 : 1;
}
