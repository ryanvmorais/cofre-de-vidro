/**
 * @file Testes da hospedagem: o `wrangler.json` (spec 003, RF-01, RF-03 e RNF-03), a lista do que
 * ela serve, o endereço de cada arquivo (RF-02 e ADR-3), a origem do site (ADR-2) e a leitura do
 * `_headers` (RF-04, RF-05 e ADR-5).
 *
 * As regras são testadas com textos montados aqui; o `public/_headers` de verdade é conferido no
 * `test/cabecalhos.test.js`. O `wrangler.json` é lido como está no repositório, sem rede e sem o
 * `wrangler`.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  arquivosServidos,
  cabecalhosDe,
  enderecoDe,
  lerRegras,
  origemPublica,
} from "../scripts/hospedagem.mjs";

// ---------------------------------------------------------------------------
// CONFIGURAÇÃO
// ---------------------------------------------------------------------------

describe("wrangler.json", () => {
  const { compatibility_date: data, ...configuracao } = JSON.parse(
    readFileSync(new URL("../wrangler.json", import.meta.url), "utf8"),
  );

  it("envia só public/, num endereço só, com a página de erro e sem endereço alternativo", () => {
    // Comparado inteiro: uma chave a mais também reprova. Um `main`, por exemplo, poria código de
    // servidor no ar (ADR-1).
    assert.deepEqual(configuracao, {
      name: "cofre-de-vidro",
      // Sem o `*.workers.dev` nem as pré-visualizações, que serviriam o site em outro endereço.
      workers_dev: false,
      preview_urls: false,
      routes: [{ pattern: "cofre-de-vidro.ryanmorais.com.br", custom_domain: true }],
      assets: {
        directory: "./public",
        not_found_handling: "404-page",
        html_handling: "auto-trailing-slash",
      },
      observability: { enabled: false },
    });
  });

  it("tem uma data de compatibilidade que existe e já passou", () => {
    assert.equal(new Date(`${data}T00:00:00Z`).toISOString(), `${data}T00:00:00.000Z`);
    assert.ok(Date.parse(data) <= Date.now(), `${data} está no futuro`);
  });
});

// ---------------------------------------------------------------------------
// ARQUIVOS
// ---------------------------------------------------------------------------

describe("arquivosServidos", () => {
  it("lista as subpastas, com /, e só o _headers da raiz fica de fora", async () => {
    const pasta = await mkdtemp(join(tmpdir(), "cofre-arquivos-"));
    try {
      await mkdir(join(pasta, "a", "b"), { recursive: true });
      for (const nome of ["_headers", "index.html", "a/_headers", "a/b/LICENSE"]) {
        await writeFile(join(pasta, nome), "");
      }
      assert.deepEqual((await arquivosServidos(pasta)).toSorted(), [
        "a/_headers",
        "a/b/LICENSE",
        "index.html",
      ]);
    } finally {
      await rm(pasta, { recursive: true, force: true, maxRetries: 3 });
    }
  });
});

// ---------------------------------------------------------------------------
// ENDEREÇOS
// ---------------------------------------------------------------------------

describe("origemPublica", () => {
  it("é a rota em https, sem a barra final", () => {
    assert.equal(origemPublica({ routes: [{ pattern: "a.invalid" }] }), "https://a.invalid");
  });
});

describe("enderecoDe", () => {
  it("a página inicial é a raiz", () => {
    assert.equal(enderecoDe("index.html"), "/");
  });

  it("a página perde o .html", () => {
    assert.equal(enderecoDe("nivel-1.html"), "/nivel-1");
    assert.equal(enderecoDe("404.html"), "/404");
  });

  it("a página cujo nome só termina em index não vira a raiz", () => {
    assert.equal(enderecoDe("meu-index.html"), "/meu-index");
  });

  it("a folha de estilo fica com o próprio caminho", () => {
    assert.equal(enderecoDe("css/site.css"), "/css/site.css");
  });

  it("o arquivo sem extensão fica com o próprio caminho", () => {
    assert.equal(enderecoDe("vendor/hash-wasm/LICENSE"), "/vendor/hash-wasm/LICENSE");
  });

  it("o .html no meio do nome não conta", () => {
    assert.equal(enderecoDe("exemplo.html.txt"), "/exemplo.html.txt");
  });
});

// ---------------------------------------------------------------------------
// CABEÇALHOS
// ---------------------------------------------------------------------------

const EXEMPLO = `# um comentário
/*
  X-Um: a: b, c
  X-Dois: herdado

  # outro comentário
/js/a.js
  ! X-Dois
  x-dois: trocado
/js/b.js
  ! x-dois
`;

describe("lerRegras e cabecalhosDe", () => {
  it("a regra /* vale para todo caminho, com o valor inteiro depois do primeiro :", () => {
    const regras = lerRegras(EXEMPLO);
    const geral = { "x-um": "a: b, c", "x-dois": "herdado" };
    assert.deepEqual(cabecalhosDe(regras, "/"), geral);
    assert.deepEqual(cabecalhosDe(regras, "/pasta/nada"), geral);
  });

  it("o caminho exato vale só para ele", () => {
    const regras = lerRegras(EXEMPLO);
    assert.equal(cabecalhosDe(regras, "/js/a.js")["x-dois"], "trocado");
    assert.equal(cabecalhosDe(regras, "/js/a.js/c")["x-dois"], "herdado");
    assert.equal(cabecalhosDe(regras, "/js/aXjs")["x-dois"], "herdado");
  });

  it("o ! tira o valor herdado, com ou sem um valor novo", () => {
    const regras = lerRegras(EXEMPLO);
    assert.deepEqual(cabecalhosDe(regras, "/js/a.js"), { "x-um": "a: b, c", "x-dois": "trocado" });
    assert.deepEqual(cabecalhosDe(regras, "/js/b.js"), { "x-um": "a: b, c" });
  });

  it("aceita o fim de linha do Windows", () => {
    assert.deepEqual(lerRegras(EXEMPLO.replaceAll("\n", "\r\n")), lerRegras(EXEMPLO));
  });

  it("aplica as regras pela ordem do caminho, e não pela do arquivo", () => {
    const regras = lerRegras("/js/a.js\n  ! X-Um\n  X-Um: b\n/*\n  X-Um: a");
    assert.deepEqual(
      regras.map(({ caminho }) => caminho),
      ["/*", "/js/a.js"],
    );
    assert.deepEqual(cabecalhosDe(regras, "/js/a.js"), { "x-um": "b" });
  });

  // Cada caso tem um defeito só; o texto sem ele é aceito nos testes acima.
  const CAMINHO = /linha 1: padrão de caminho não aceito/;
  for (const [caso, texto, motivo] of /** @type {const} */ ([
    ["o curinga numa pasta", "/js/*\n  X-Um: a", CAMINHO],
    ["o nome no lugar de uma pasta", "/:pasta\n  X-Um: a", CAMINHO],
    ["o endereço inteiro", "https://a.invalid/b\n  X-Um: a", CAMINHO],
    ["o caminho com //", "//a.invalid/b\n  X-Um: a", CAMINHO],
    ["o caminho repetido", "/*\n  X-Um: a\n/*\n  X-Dois: b", /linha 3: caminho repetido/],
    ["o cabeçalho fora de uma regra", "X-Um: a\n/*\n  X-Dois: b", /linha 1: cabeçalho fora/],
    ["a remoção fora de uma regra", "! X-Um\n/*\n  X-Dois: b", /linha 1: cabeçalho fora/],
    ["o ! sem espaço", "/*\n  X-Um: a\n/b\n  !X-Um", /linha 4: linha que não é um cabeçalho/],
    ["o ! com valor", "/*\n  X-Um: a\n/b\n  ! X-Um: c", /linha 4: linha que não é um cabeçalho/],
    ["o cabeçalho sem valor", "/*\n  X-Um:", /linha 2: linha que não é um cabeçalho/],
    ["o cabeçalho sem :", "/*\n  X-Um a", /linha 2: linha que não é um cabeçalho/],
    ["o nome com espaço", "/*\n  X Um: a", /linha 2: linha que não é um cabeçalho/],
    ["o cabeçalho repetido na regra", "/*\n  X-Um: a\n  x-um: b", /linha 3: cabeçalho repetido/],
    ["o valor que somaria ao herdado", "/*\n  X-Um: a\n/b\n  x-um: c", /\/b somaria .* x-um/],
    ["a remoção do que ninguém definiu", "/*\n  X-Um: a\n/b\n  ! X-Dois", /\/b tira x-dois/],
    // Na ordem dos bytes, `/` vem antes de `/*`: a remoção rodaria cedo demais.
    ["a remoção na raiz", "/*\n  X-Um: a\n/\n  ! X-Um\n  X-Um: b", /: \/ tira x-um/],
  ])) {
    it(`recusa ${caso}`, () => {
      assert.throws(() => lerRegras(texto), { message: motivo });
    });
  }
});
