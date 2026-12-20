/**
 * @file Testes de `scripts/conferir-hospedagem.mjs`, a conferência do site no ar (spec 003, RF-10 e
 * ADR-7).
 *
 * Nada sai da máquina (RNF-04). A conferência recebe uma plataforma de mentira, que responde a
 * partir da `public/` do repositório como a de verdade responde. Sem defeito, tudo passa: é o
 * controle positivo. Cada caso estraga uma resposta só e espera exatamente um problema. A linha de
 * comando roda num processo filho, com os pedidos desviados para um servidor em 127.0.0.1.
 */

// @ts-check

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readdirSync, readFileSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, relative, sep } from "node:path";
import { text } from "node:stream/consumers";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { conferir, conferirComEspera, montarTabela } from "../scripts/conferir-hospedagem.mjs";
import { cabecalhosDe, lerRegras } from "../scripts/hospedagem.mjs";

/** @typedef {import("../scripts/conferir-hospedagem.mjs").Verificacao} Verificacao */

// ---------------------------------------------------------------------------
// PLATAFORMA DE MENTIRA
// ---------------------------------------------------------------------------

// Relativos a este arquivo (e não ao diretório atual), para o teste rodar de qualquer pasta.
const PUBLICO = fileURLToPath(new URL("../public/", import.meta.url));
const SCRIPT = fileURLToPath(new URL("../scripts/conferir-hospedagem.mjs", import.meta.url));

// `.invalid` nunca resolve: um pedido que escapasse da plataforma de mentira falharia.
const ORIGEM = "https://cofre.invalid";

// O caminho que a conferência pede para ver a página de erro: nada em `public/` responde por ele.
const INEXISTENTE = "/conferencia/caminho/inexistente";

// Listados aqui, e não pela função que a conferência usa: um arquivo que ela deixasse de pedir
// reprova o controle positivo.
const ARQUIVOS = readdirSync(PUBLICO, { recursive: true, withFileTypes: true })
  .filter((item) => item.isFile() && item.name !== "_headers")
  .map((item) => relative(PUBLICO, join(item.parentPath, item.name)).replaceAll(sep, "/"));
const PAGINAS = ARQUIVOS.filter((nome) => nome.endsWith(".html"));

const REGRAS = lerRegras(readFileSync(join(PUBLICO, "_headers"), "utf8"));
const CONTEUDOS = new Map(ARQUIVOS.map((nome) => [nome, readFileSync(join(PUBLICO, nome))]));

// Como a plataforma responde hoje: sem `charset`, e sem tipo no arquivo sem extensão.
/** @type {Record<string, string>} */
const TIPOS = {
  ".css": "text/css",
  ".html": "text/html",
  ".js": "text/javascript",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain",
  ".woff2": "font/woff2",
  ".xml": "application/xml",
};

/**
 * @typedef {object} Montada Uma resposta antes de ser enviada, que um defeito pode mudar.
 * @property {number} status O status.
 * @property {Record<string, string>} cabecalhos Os cabeçalhos, com o nome em minúsculas.
 * @property {Buffer} corpo O corpo.
 */

/** @typedef {(resposta: Montada, endereco: string) => void} Defeito */

/**
 * Lê um arquivo de `public/`.
 *
 * @param {string} nome O caminho a partir de `public/`.
 * @returns {Buffer} Uma cópia dos bytes, que o defeito pode mudar.
 */
const ler = (nome) => {
  const conteudo = CONTEUDOS.get(nome);
  assert.ok(conteudo, `${nome} não está em public/`);
  return Buffer.from(conteudo);
};

/**
 * Responde como a plataforma, sem defeito nenhum.
 *
 * @param {string} endereco O endereço pedido, inteiro.
 * @returns {Montada} A resposta.
 */
const responder = (endereco) => {
  const { protocol, host, pathname } = new URL(endereco);
  const vazio = Buffer.alloc(0);
  if (protocol === "http:") {
    return { status: 301, cabecalhos: { location: `https://${host}${pathname}` }, corpo: vazio };
  }
  const gerais = cabecalhosDe(REGRAS, pathname);
  if (PAGINAS.includes(pathname.slice(1))) {
    const location = pathname === "/index.html" ? "/" : pathname.slice(0, -".html".length);
    return { status: 307, cabecalhos: { ...gerais, location }, corpo: vazio };
  }
  const achado = ["", ".html", "index.html"]
    .map((fim) => pathname.slice(1) + fim)
    .find((nome) => CONTEUDOS.has(nome));
  const nome = achado ?? "404.html";
  const tipo = TIPOS[extname(nome)];
  return {
    status: achado === undefined ? 404 : 200,
    cabecalhos: {
      ...gerais,
      "cache-control": "public, max-age=0, must-revalidate",
      ...(tipo === undefined ? {} : { "content-type": tipo }),
    },
    corpo: ler(nome),
  };
};

/**
 * Monta o site que a conferência recebe.
 *
 * @param {Defeito} [defeito] Muda a resposta antes de ela sair; sem ele, o site está certo.
 * @returns {{ site: import("../scripts/conferir-hospedagem.mjs").Site, pedidos: string[] }} O site
 *   e os endereços pedidos a ele.
 */
const montarSite = (defeito = () => {}) => {
  /** @type {string[]} */
  const pedidos = [];
  return {
    pedidos,
    site: {
      origem: ORIGEM,
      pasta: PUBLICO,
      buscar: async (endereco) => {
        pedidos.push(endereco);
        const resposta = responder(endereco);
        defeito(resposta, endereco);
        const { status, cabecalhos, corpo } = resposta;
        return new Response(new Uint8Array(corpo), { status, headers: cabecalhos });
      },
    },
  };
};

/**
 * Estraga a resposta de um endereço só.
 *
 * @param {string} endereco O endereço, inteiro.
 * @param {(resposta: Montada) => void} mudar O que estragar.
 * @returns {Defeito} O defeito.
 */
const em = (endereco, mudar) => (resposta, pedido) => {
  if (pedido === endereco) mudar(resposta);
};

// O bloco gerenciado, no formato da plataforma.
const BLOCO =
  "# Um aviso da plataforma\n\n# BEGIN Cloudflare Managed content\n\nUser-agent: *\n" +
  "Allow: /\n\n# END Cloudflare Managed Content\n\n";

/**
 * Põe o bloco gerenciado na frente do corpo.
 *
 * @param {Montada} resposta A resposta a mudar.
 * @returns {void}
 */
const comBloco = (resposta) => {
  resposta.corpo = Buffer.concat([Buffer.from(BLOCO), resposta.corpo]);
};

/**
 * Junta os problemas de cada verificação que reprovou.
 *
 * @param {Verificacao[]} verificacoes As verificações.
 * @returns {Record<string, string[]>} O nome da verificação e os problemas dela.
 */
const reprovadas = (verificacoes) =>
  Object.fromEntries(
    verificacoes
      .filter(({ problemas }) => problemas.length > 0)
      .map(({ nome, problemas }) => [nome, problemas]),
  );

/** @type {string[]} Pastas temporárias a apagar no fim. */
const temporarias = [];

after(async () => {
  for (const pasta of temporarias) {
    await rm(pasta, { recursive: true, force: true, maxRetries: 3 });
  }
});

/**
 * Cria uma pasta temporária, apagada no fim dos testes.
 *
 * @returns {Promise<string>} O caminho absoluto dela.
 */
const criarPasta = async () => {
  const pasta = await mkdtemp(join(tmpdir(), "cofre-conferencia-"));
  temporarias.push(pasta);
  return pasta;
};

// ---------------------------------------------------------------------------
// A CONFERÊNCIA
// ---------------------------------------------------------------------------

describe("conferir: o site certo", () => {
  it("passa, com um pedido por arquivo, por endereço com .html e por caso à parte", async () => {
    const { site, pedidos } = montarSite();
    assert.deepEqual(await conferir(site), [
      { nome: "Cada arquivo", pedidos: ARQUIVOS.length, problemas: [] },
      { nome: "Endereço com .html", pedidos: PAGINAS.length, problemas: [] },
      { nome: "Página de erro", pedidos: 1, problemas: [] },
      { nome: "_headers não é servido", pedidos: 1, problemas: [] },
      { nome: "http:// vai para https://", pedidos: 1, problemas: [] },
    ]);
    const arquivos = ARQUIVOS.map((nome) =>
      nome === "index.html" ? `${ORIGEM}/` : `${ORIGEM}/${nome.replace(/\.html$/, "")}`,
    );
    assert.ok(arquivos.includes(`${ORIGEM}/nivel-4`) && arquivos.includes(`${ORIGEM}/robots.txt`));
    assert.deepEqual(
      pedidos.toSorted(),
      [
        ...arquivos,
        ...PAGINAS.map((nome) => `${ORIGEM}/${nome}`),
        ORIGEM + INEXISTENTE,
        `${ORIGEM}/_headers`,
        "http://cofre.invalid/",
      ].toSorted(),
    );
  });

  it("passa com o charset=utf-8 que a plataforma manda em alguns arquivos", async () => {
    const { site } = montarSite(({ cabecalhos }) => {
      const tipo = cabecalhos["content-type"];
      if (tipo?.startsWith("text/")) cabecalhos["content-type"] = `${tipo}; charset=utf-8`;
    });
    assert.deepEqual(reprovadas(await conferir(site)), {});
  });

  it("passa com o bloco gerenciado na frente do robots.txt", async () => {
    const { site } = montarSite(em(`${ORIGEM}/robots.txt`, comBloco));
    assert.deepEqual(reprovadas(await conferir(site)), {});
  });
});

describe("conferir: cada defeito reprova, e só ele", () => {
  const CSP_DA_PAGINA = /** @type {string} */ (
    cabecalhosDe(REGRAS, "/")["content-security-policy"]
  );
  const TRABALHADOR = "/js/argon2-trabalhador.js";
  const CSP_DO_TRABALHADOR = /** @type {string} */ (
    cabecalhosDe(REGRAS, TRABALHADOR)["content-security-policy"]
  );
  const ROBOTS = ler("robots.txt").length;
  const ERRO = ler("404.html").length;
  const SITE_CSS = ler("css/site.css").length;

  /**
   * Troca um cabeçalho.
   *
   * @param {string} nome O nome, em minúsculas.
   * @param {string} valor O valor novo.
   * @returns {(resposta: Montada) => void} O defeito.
   */
  const trocar = (nome, valor) => (resposta) => {
    resposta.cabecalhos[nome] = valor;
  };

  /**
   * Tira um cabeçalho.
   *
   * @param {string} nome O nome, em minúsculas.
   * @returns {(resposta: Montada) => void} O defeito.
   */
  const tirar = (nome) => (resposta) => {
    delete resposta.cabecalhos[nome];
  };

  /**
   * Troca o status.
   *
   * @param {number} status O status novo.
   * @returns {(resposta: Montada) => void} O defeito.
   */
  const comStatus = (status) => (resposta) => {
    resposta.status = status;
  };

  /**
   * Falha como o `fetch` quando a conexão não abre.
   *
   * @returns {never}
   */
  const cair = () => {
    throw new TypeError("fetch failed", { cause: new Error("connect ECONNREFUSED") });
  };

  for (const [caso, caminho, mudar, verificacao, problema] of /** @type {const} */ ([
    [
      "um byte trocado",
      "/css/site.css",
      (/** @type {Montada} */ { corpo }) => corpo.write("#", corpo.length - 1),
      "Cada arquivo",
      `corpo diferente (${SITE_CSS} bytes, esperados ${SITE_CSS})`,
    ],
    [
      "um arquivo com outro status",
      "/favicon.svg",
      comStatus(203),
      "Cada arquivo",
      "status 203, esperado 200",
    ],
    [
      "um cabeçalho a menos",
      "/nivel-1",
      tirar("x-content-type-options"),
      "Cada arquivo",
      "falta x-content-type-options",
    ],
    [
      "um cabeçalho repetido",
      "/nivel-1",
      trocar("x-content-type-options", "nosniff, nosniff"),
      "Cada arquivo",
      "x-content-type-options diferente: nosniff, nosniff",
    ],
    [
      "a CSP das páginas no arquivo do Worker",
      TRABALHADOR,
      trocar("content-security-policy", CSP_DA_PAGINA),
      "Cada arquivo",
      `content-security-policy diferente: ${CSP_DA_PAGINA}`,
    ],
    [
      "a permissão de WebAssembly numa página",
      "/nivel-4",
      trocar("content-security-policy", CSP_DO_TRABALHADOR),
      "Cada arquivo",
      `content-security-policy diferente: ${CSP_DO_TRABALHADOR}`,
    ],
    [
      "um cache longo",
      "/js/paginas/site.js",
      trocar("cache-control", "public, max-age=14400"),
      "Cada arquivo",
      "cache-control diferente: public, max-age=14400",
    ],
    [
      "um arquivo sem cache declarado",
      "/social.png",
      tirar("cache-control"),
      "Cada arquivo",
      "falta cache-control",
    ],
    [
      "um módulo com tipo que o navegador recusa",
      "/js/paginas/site.js",
      trocar("content-type", "application/octet-stream"),
      "Cada arquivo",
      "content-type diferente: application/octet-stream",
    ],
    [
      "uma página com outro charset",
      "/",
      trocar("content-type", "text/html; charset=iso-8859-1"),
      "Cada arquivo",
      "content-type diferente: text/html; charset=iso-8859-1",
    ],
    [
      "uma folha de estilo sem tipo",
      "/css/site.css",
      tirar("content-type"),
      "Cada arquivo",
      "content-type diferente: nenhum",
    ],
    [
      "uma licença servida como página",
      "/vendor/hash-wasm/LICENSE",
      trocar("content-type", "text/html"),
      "Cada arquivo",
      "content-type diferente: text/html",
    ],
    [
      "o robots.txt mudado depois do bloco gerenciado",
      "/robots.txt",
      (/** @type {Montada} */ resposta) => {
        comBloco(resposta);
        resposta.corpo = Buffer.concat([resposta.corpo, Buffer.from("Disallow: /\n")]);
      },
      "Cada arquivo",
      `corpo diferente (${ROBOTS + "Disallow: /\n".length} bytes, esperados ${ROBOTS})`,
    ],
    [
      "o bloco gerenciado num arquivo que não é o robots.txt",
      "/css/site.css",
      comBloco,
      "Cada arquivo",
      `corpo diferente (${SITE_CSS + BLOCO.length} bytes, esperados ${SITE_CSS})`,
    ],
    [
      "um arquivo que não responde",
      "/sitemap.xml",
      cair,
      "Cada arquivo",
      "não respondeu (connect ECONNREFUSED)",
    ],
    [
      "um arquivo que passa do tempo limite",
      "/sitemap.xml",
      () => {
        throw new DOMException("tempo esgotado", "TimeoutError");
      },
      "Cada arquivo",
      "não respondeu (tempo esgotado)",
    ],
    [
      "o .html que responde a página",
      "/nivel-1.html",
      comStatus(200),
      "Endereço com .html",
      "status 200, sem redirecionar",
    ],
    [
      "o .html que dá erro, mesmo dizendo para onde ir",
      "/nivel-1.html",
      comStatus(400),
      "Endereço com .html",
      "status 400, sem redirecionar",
    ],
    [
      "o .html que redireciona sem dizer para onde",
      "/nivel-1.html",
      tirar("location"),
      "Endereço com .html",
      "status 307, sem redirecionar",
    ],
    [
      "o .html que leva a outra página",
      "/nivel-1.html",
      trocar("location", "/nivel-2"),
      "Endereço com .html",
      "redireciona para /nivel-2",
    ],
    [
      "o .html que leva a outra origem",
      "/nivel-1.html",
      trocar("location", "https://outra.invalid/nivel-1"),
      "Endereço com .html",
      "redireciona para https://outra.invalid/nivel-1",
    ],
    [
      "a página de erro com status 200",
      INEXISTENTE,
      comStatus(200),
      "Página de erro",
      "status 200, esperado 404",
    ],
    [
      "a página de erro da plataforma no lugar da do site",
      INEXISTENTE,
      (/** @type {Montada} */ resposta) => {
        resposta.corpo = Buffer.from("Not found");
      },
      "Página de erro",
      `corpo diferente (9 bytes, esperados ${ERRO})`,
    ],
    [
      "a página de erro sem um cabeçalho",
      INEXISTENTE,
      tirar("content-security-policy"),
      "Página de erro",
      "falta content-security-policy",
    ],
    [
      "a página de erro como texto",
      INEXISTENTE,
      trocar("content-type", "text/plain"),
      "Página de erro",
      "content-type diferente: text/plain",
    ],
    [
      "o _headers servido",
      "/_headers",
      comStatus(200),
      "_headers não é servido",
      "status 200, esperado 404",
    ],
  ])) {
    it(caso, async () => {
      const endereco = ORIGEM + caminho;
      const { site } = montarSite(em(endereco, mudar));
      assert.deepEqual(reprovadas(await conferir(site)), {
        [verificacao]: [`${endereco}: ${problema}`],
      });
    });
  }

  for (const [caso, mudar, problema] of /** @type {const} */ ([
    ["o http:// que responde o site", comStatus(200), "status 200, sem redirecionar"],
    ["o http:// que redireciona para ele mesmo", trocar("location", "/"), "redireciona para /"],
    [
      "o http:// que leva a outra origem",
      trocar("location", "https://outra.invalid/"),
      "redireciona para https://outra.invalid/",
    ],
  ])) {
    it(caso, async () => {
      const { site } = montarSite(em("http://cofre.invalid/", mudar));
      assert.deepEqual(reprovadas(await conferir(site)), {
        "http:// vai para https://": [`http://cofre.invalid/: ${problema}`],
      });
    });
  }

  it("uma resposta com vários defeitos traz todos", async () => {
    const { site } = montarSite(
      em(`${ORIGEM}/nivel-2`, (resposta) => {
        resposta.status = 500;
        resposta.corpo = Buffer.alloc(0);
        resposta.cabecalhos = {};
      }),
    );
    const problemas = reprovadas(await conferir(site))["Cada arquivo"] ?? [];
    assert.deepEqual(
      problemas.map((problema) => problema.replace(`${ORIGEM}/nivel-2: `, "")),
      [
        "status 500, esperado 200",
        `corpo diferente (0 bytes, esperados ${ler("nivel-2.html").length})`,
        "content-type diferente: nenhum",
        ...Object.keys(cabecalhosDe(REGRAS, "/nivel-2")).map((nome) => `falta ${nome}`),
        "falta cache-control",
      ],
    );
  });
});

describe("conferir: o que é erro do repositório", () => {
  it("recusa um arquivo de tipo que não conhece, antes de pedir qualquer coisa", async () => {
    const pasta = await criarPasta();
    await writeFile(join(pasta, "_headers"), "/*\n  X-Um: a\n");
    await writeFile(join(pasta, "404.html"), "");
    await writeFile(join(pasta, "foto.avif"), "");
    const { site, pedidos } = montarSite();
    await assert.rejects(conferir({ ...site, pasta }), { message: "tipo desconhecido: foto.avif" });
    assert.deepEqual(pedidos, []);
  });
});

// ---------------------------------------------------------------------------
// A REPETIÇÃO
// ---------------------------------------------------------------------------

describe("conferirComEspera", () => {
  /**
   * Confere um site que serve uma folha de estilo velha nas primeiras tentativas.
   *
   * @param {number} velhas Em quantas tentativas ela vem velha.
   * @returns {Promise<{ resultado: import("../scripts/conferir-hospedagem.mjs").Resultado,
   *   esperas: number[], avisos: string[] }>} O resultado, as pausas pedidas e os avisos.
   */
  const conferirComVelhas = async (velhas) => {
    /** @type {number[]} */
    const esperas = [];
    /** @type {string[]} */
    const avisos = [];
    const { site } = montarSite(
      em(`${ORIGEM}/css/site.css`, (resposta) => {
        // A tentativa em curso é a das pausas já feitas, mais uma.
        if (esperas.length < velhas) resposta.corpo = Buffer.from("velha");
      }),
    );
    const resultado = await conferirComEspera(site, {
      esperar: async (ms) => esperas.push(ms),
      avisar: (texto) => avisos.push(texto),
    });
    return { resultado, esperas, avisos };
  };

  it("o site certo passa na primeira, sem pausa e sem aviso", async () => {
    const { resultado, esperas, avisos } = await conferirComVelhas(0);
    assert.equal(resultado.ok, true);
    assert.equal(resultado.tentativa, 1);
    assert.deepEqual(esperas, []);
    assert.deepEqual(avisos, []);
  });

  it("a versão anterior na primeira passa na segunda, e o aviso diz o que falhou", async () => {
    const { resultado, esperas, avisos } = await conferirComVelhas(1);
    assert.equal(resultado.ok, true);
    assert.equal(resultado.tentativa, 2);
    assert.deepEqual(reprovadas(resultado.verificacoes), {});
    assert.deepEqual(esperas, [30_000]);
    assert.equal(avisos.length, 1);
    assert.match(avisos[0] ?? "", /^Falhou na tentativa 1 de 4\.$/m);
    assert.match(avisos[0] ?? "", /\/css\/site\.css: corpo diferente \(5 bytes/);
    assert.match(avisos[0] ?? "", /^De novo em 30 s\.$/m);
  });

  it("o que falha em todas reprova na quarta, depois de três pausas", async () => {
    const { resultado, esperas, avisos } = await conferirComVelhas(Infinity);
    assert.equal(resultado.ok, false);
    assert.equal(resultado.tentativa, 4);
    assert.deepEqual(Object.keys(reprovadas(resultado.verificacoes)), ["Cada arquivo"]);
    assert.deepEqual(esperas, [30_000, 30_000, 30_000]);
    assert.equal(avisos.length, 3);
  });
});

// ---------------------------------------------------------------------------
// A SAÍDA
// ---------------------------------------------------------------------------

describe("montarTabela", () => {
  it("uma linha por verificação, com a barra vertical e a invertida escapadas", () => {
    assert.equal(
      montarTabela({
        ok: false,
        tentativa: 4,
        verificacoes: [
          { nome: "Uma", pedidos: 2, problemas: [] },
          { nome: "Outra", pedidos: 3, problemas: ["a | b", "c \\| d"] },
        ],
      }),
      [
        "## Conferência da hospedagem",
        "",
        "Falhou na tentativa 4 de 4.",
        "",
        "| Verificação | Pedidos | Resultado |",
        "| --- | --- | --- |",
        "| Uma | 2 | ok |",
        "| Outra | 3 | a \\| b<br>c \\\\\\| d |",
      ].join("\n"),
    );
  });

  it("diz em que tentativa passou", () => {
    const tabela = montarTabela({ ok: true, tentativa: 2, verificacoes: [] });
    assert.match(tabela, /^Passou na tentativa 2 de 4\.$/m);
  });
});

describe("pnpm hospedagem:conferir", () => {
  /**
   * Roda o script como o deploy roda, com os pedidos desviados para um servidor local e a pausa de
   * 30 s zerada.
   *
   * @param {Defeito} [defeito] O que estragar no site.
   * @param {string} [resumo] O arquivo do `$GITHUB_STEP_SUMMARY`, se há.
   * @returns {Promise<{ codigo: number | null, saida: string, erros: string,
   *   pedidos: string[] }>} O código de saída, o que foi escrito e os endereços pedidos.
   */
  const rodar = async (defeito = () => {}, resumo) => {
    /** @type {string[]} */
    const pedidos = [];
    const servidor = createServer((pedido, resposta) => {
      const endereco = decodeURIComponent((pedido.url ?? "").slice(1));
      pedidos.push(endereco);
      const montada = responder(endereco);
      defeito(montada, endereco);
      resposta.writeHead(montada.status, montada.cabecalhos).end(montada.corpo);
    });
    servidor.listen(0, "127.0.0.1");
    await once(servidor, "listening");
    const { port } = /** @type {import("node:net").AddressInfo} */ (servidor.address());

    // As opções do pedido seguem para o `fetch` de verdade: sem o `redirect: "manual"`, ele
    // seguiria o 307. O sinal é o tempo limite, que nenhum caso daqui alcança.
    const desvio = `
      const { fetch, setTimeout } = globalThis;
      globalThis.fetch = (endereco, opcoes) => {
        if (!(opcoes.signal instanceof AbortSignal)) throw new Error("pedido sem tempo limite");
        return fetch("http://127.0.0.1:${port}/" + encodeURIComponent(endereco), opcoes);
      };
      globalThis.setTimeout = (funcao, ms, ...resto) =>
        setTimeout(funcao, ms === 30_000 ? 0 : ms, ...resto);
    `;
    const filho = spawn(
      process.execPath,
      ["--import", `data:text/javascript,${encodeURIComponent(desvio)}`, SCRIPT],
      { env: { ...process.env, GITHUB_STEP_SUMMARY: resumo ?? "" } },
    );
    try {
      const [saida, erros, [codigo]] = await Promise.all([
        text(filho.stdout),
        text(filho.stderr),
        once(filho, "close"),
      ]);
      return { codigo, saida, erros, pedidos };
    } finally {
      servidor.closeAllConnections();
      servidor.close();
    }
  };

  it("confere o endereço do wrangler.json contra public/ e sai com 0", async () => {
    const { codigo, saida, erros, pedidos } = await rodar();
    assert.equal(erros, "");
    assert.equal(
      saida,
      [
        "## Conferência da hospedagem",
        "",
        "Passou na tentativa 1 de 4.",
        "",
        "| Verificação | Pedidos | Resultado |",
        "| --- | --- | --- |",
        `| Cada arquivo | ${ARQUIVOS.length} | ok |`,
        `| Endereço com .html | ${PAGINAS.length} | ok |`,
        "| Página de erro | 1 | ok |",
        "| _headers não é servido | 1 | ok |",
        "| http:// vai para https:// | 1 | ok |",
        "",
      ].join("\n"),
    );
    assert.equal(codigo, 0);
    assert.deepEqual(
      new Set(pedidos.map((endereco) => new URL(endereco).host)),
      new Set(["cofre-de-vidro.ryanmorais.com.br"]),
    );
  });

  it("um defeito que persiste sai com 1, com a última tabela no resumo do run", async () => {
    const resumo = join(await criarPasta(), "resumo.md");
    await writeFile(resumo, "o que já estava\n");
    const { codigo, saida, erros } = await rodar((resposta, endereco) => {
      if (endereco.endsWith("/_headers")) resposta.status = 200;
    }, resumo);
    assert.equal(erros, "");
    assert.equal(codigo, 1);
    assert.deepEqual(saida.match(/^Falhou na tentativa . de 4\.$/gm), [
      "Falhou na tentativa 1 de 4.",
      "Falhou na tentativa 2 de 4.",
      "Falhou na tentativa 3 de 4.",
      "Falhou na tentativa 4 de 4.",
    ]);
    const ultima = saida.slice(saida.lastIndexOf("## Conferência"));
    assert.match(ultima, /\/_headers: status 200, esperado 404 \|$/m);
    assert.equal(await readFile(resumo, "utf8"), `o que já estava\n${ultima}`);
  });
});
