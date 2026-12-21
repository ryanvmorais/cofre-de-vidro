/**
 * @file Testes de impessoalidade: o que está versionado é escrito para quem clona o repositório.
 *
 * Nenhum arquivo versionado cita o mantenedor pelo nome fora de autoria, licença e contatos;
 * nenhum depende de comandos (skills) que só existem na máquina de quem mantém o projeto; e
 * nenhum aponta para o que só existe nessa máquina (pasta de usuário, configuração pessoal do
 * assistente de código, nota da memória dele) ou para o rastro de uma sessão (link do claude.ai).
 * O papel vem no lugar do nome: "o mantenedor".
 */

// @ts-check

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

// ---------------------------------------------------------------------------
// APOIO
// A lista vem do git, e não da pasta: arquivo ignorado ou ainda não adicionado não é público.
// ---------------------------------------------------------------------------

// Relativo a este arquivo (e não ao diretório atual), para o teste rodar de qualquer pasta.
const RAIZ = new URL("../", import.meta.url);

// Este arquivo cita os padrões nos próprios detectores.
const ESTE_ARQUIVO = "test/impessoalidade.test.js";

// Binários não têm texto a conferir.
const EXTENSOES_BINARIAS = /\.(woff2?|png|jpe?g|webp|gif|ico)$/i;

/**
 * Lista os arquivos versionados. Fora de um clone (um zip baixado, por exemplo) não há `.git`, e
 * o teste não tem o que conferir. Dentro de um clone, um `git` que falha derruba o teste com o
 * erro dele, em vez de virar um pulo silencioso.
 *
 * @returns {string[] | null} Os caminhos relativos à raiz, ou `null` sem repositório git.
 */
const listarVersionados = () => {
  if (!existsSync(new URL(".git", RAIZ))) {
    return null;
  }
  const saida = execFileSync("git", ["ls-files", "-z"], { cwd: RAIZ, encoding: "utf8" });
  return saida.split("\0").filter(Boolean);
};

const versionados = listarVersionados();
const opcoes = { skip: versionados === null ? "sem repositório git: nada a conferir" : false };

// ---------------------------------------------------------------------------
// OS PADRÕES
// Cada um com o motivo; os casos que casam e os que não casam ficam nos testes abaixo.
// ---------------------------------------------------------------------------

// O primeiro nome, como palavra inteira: o usuário do GitHub (`ryanvmorais`) e o domínio
// (`ryanmorais.com.br`) nos endereços ficam.
const NOME = /\bRyan\b/;

// Comandos de skills pessoais: quem clona o repositório não os tem. As famílias (`atualizar-*`,
// `auditoria-*`, `enxugar-*`) pegam também o comando que ainda não existe.
const COMANDOS_PESSOAIS =
  /(?<![\w/.-])\/(spec|idioma|stack|estilo-arquivos|fechar-sessao|atualizar-[a-z]+|revisar-dependabot|nova-interface|novo-projeto|preparar-release|qualidade(-python)?|limpar-branches|enxugar-[a-z]+|retrospectiva|auditoria-[a-z]+)(?![\w-])/;

// O que só existe na máquina do mantenedor: a pasta de usuário (no Windows ou no Linux;
// `C:\Users\voce` de exemplo não conta), a configuração pessoal do assistente, a pasta de
// orientações fora do repositório e as regras que só valem lá.
const SO_NA_MAQUINA =
  /CLAUDE\.md global|regra global|~[/\\]\.claude\b|[A-Za-z]:[/\\]+Users[/\\]+ryanv\b|\/home\/ryan[a-z]*\b|orientacoes-pessoais/i;

// Rastro de sessão: o link de um Artifact, de uma conversa ou de uma sessão no claude.ai, que
// quem clona não abre.
const LINK_SESSAO = /claude\.ai\/(code\/)?(artifacts?|chat|share|sessions?)\//i;

// Nota da memória do assistente: wikilink com hífen ou caminho memory/<nome>. O `[[entry]]` do
// TOML não tem hífen e o `in-memory/` tem hífen antes: nenhum dos dois casa.
const LINK_MEMORIA = new RegExp(
  String.raw`\[\[[a-z0-9]+(?:-[a-z0-9]+)+\]\]|(?<![\w/-])memory/[a-z0-9]+(?:-[a-z0-9]+)+`,
);

/**
 * Diz se o nome do mantenedor pode aparecer nesta linha: autoria, licença e contatos são
 * metadados. No `package.json`, só o campo `author`; o `LICENSE` e os contatos do `SECURITY.md`
 * e do `CODE_OF_CONDUCT.md` valem o arquivo inteiro.
 *
 * @param {string} arquivo O caminho relativo à raiz.
 * @param {string} linha A linha em que o nome apareceu.
 * @returns {boolean} `true` quando o nome está num lugar de autoria.
 */
const podeCitarONome = (arquivo, linha) => {
  if (arquivo === "package.json") {
    return /^\s*"author":/.test(linha);
  }
  return ["LICENSE", "SECURITY.md", "CODE_OF_CONDUCT.md"].includes(arquivo);
};

/**
 * @typedef {object} Detector
 * @property {string} nome O que o detector procura, para a mensagem de falha.
 * @property {RegExp} padrao A expressão que acusa a linha.
 * @property {(arquivo: string, linha: string) => boolean} permitido A exceção, se houver.
 */

/** @type {Detector[]} */
const DETECTORES = [
  { nome: "nome do mantenedor", padrao: NOME, permitido: podeCitarONome },
  { nome: "comando de skill pessoal", padrao: COMANDOS_PESSOAIS, permitido: () => false },
  { nome: "caminho da máquina", padrao: SO_NA_MAQUINA, permitido: () => false },
  { nome: "link de sessão", padrao: LINK_SESSAO, permitido: () => false },
  { nome: "nota da memória", padrao: LINK_MEMORIA, permitido: () => false },
];

/**
 * Passa todos os detectores num arquivo.
 *
 * @param {string} arquivo O caminho relativo à raiz.
 * @param {string} texto O conteúdo.
 * @returns {string[]} O que foi achado, com a linha, o detector e o trecho.
 */
const acusar = (arquivo, texto) =>
  texto.split("\n").flatMap((linha, indice) =>
    DETECTORES.flatMap(({ nome, padrao, permitido }) => {
      const casou = padrao.exec(linha);
      if (!casou || permitido(arquivo, linha)) return [];
      return [`${arquivo}:${indice + 1} ${nome} (${casou[0]})`];
    }),
  );

// ---------------------------------------------------------------------------
// CONTROLE POSITIVO
// Sem ele, uma lista vazia ou um padrão quebrado passariam o teste do repositório sem conferir
// nada.
// ---------------------------------------------------------------------------

describe("impessoalidade: a lista de arquivos", () => {
  it("vem do git e contém o README.md", opcoes, () => {
    assert.ok(versionados?.includes("README.md"), "esperava o README.md entre os versionados");
  });
});

describe("impessoalidade: os detectores acusam o que procuram", () => {
  it("o nome: acusa a palavra inteira e deixa o usuário do GitHub e o domínio", () => {
    for (const texto of ["Ryan", "fale com o Ryan.", "(Ryan)"]) {
      assert.match(texto, NOME, texto);
    }
    for (const texto of ["github.com/ryanvmorais", "cofre-de-vidro.ryanmorais.com.br", "ryan"]) {
      assert.doesNotMatch(texto, NOME, texto);
    }
  });

  it("o nome: só passa na autoria, na licença e nos contatos", () => {
    assert.ok(podeCitarONome("package.json", '  "author": "Ryan Morais",'));
    assert.ok(podeCitarONome("LICENSE", "Copyright 2026 Ryan Morais"));
    assert.ok(podeCitarONome("SECURITY.md", "Fale com Ryan Morais"));
    assert.ok(podeCitarONome("CODE_OF_CONDUCT.md", "Ryan Morais"));
    assert.ok(!podeCitarONome("package.json", '  "description": "feito pelo Ryan",'));
    assert.ok(!podeCitarONome("README.md", "Ryan Morais"));
  });

  // Um caso por comando, na ordem do padrão: tirar um comando da lista derruba o caso dele.
  for (const comando of [
    "/spec",
    "/idioma",
    "/stack",
    "/estilo-arquivos",
    "/fechar-sessao",
    "/atualizar-docs",
    "/revisar-dependabot",
    "/nova-interface",
    "/novo-projeto",
    "/preparar-release",
    "/qualidade",
    "/qualidade-python",
    "/limpar-branches",
    "/enxugar-memoria",
    "/retrospectiva",
    "/auditoria-testes",
  ]) {
    it(`o comando: acusa ${comando}, solto ou entre crases`, () => {
      assert.match(`rode ${comando} antes`, COMANDOS_PESSOAIS);
      assert.match(`\`${comando}\``, COMANDOS_PESSOAIS);
    });
  }

  it("o comando: deixa passar caminho, endereço e nome maior que contém um comando", () => {
    for (const texto of [
      "docs/stack.md",
      "specs/README.md",
      "veja /specs/001",
      "https://example.com/spec",
      "./spec",
      "/spec-nova",
      "/auditoria-",
      "/qualidades",
    ]) {
      assert.doesNotMatch(texto, COMANDOS_PESSOAIS, texto);
    }
  });

  it("a máquina: acusa a pasta de usuário, a configuração pessoal e a pasta de orientações", () => {
    for (const texto of [
      "veja o CLAUDE.md global",
      "como manda a regra global",
      "mora em `~/.claude/skills/`",
      "C:\\Users\\ryanv\\Documents",
      "c:/Users/ryanv/x",
      "/home/ryan/projetos",
      "em orientacoes-pessoais/cofre-de-vidro/",
    ]) {
      assert.match(texto, SO_NA_MAQUINA, texto);
    }
    for (const texto of [
      "o `CLAUDE.md` do projeto",
      "a pasta `.claude/` do repositório",
      "C:\\Users\\voce\\projeto",
      "/home/app",
    ]) {
      assert.doesNotMatch(texto, SO_NA_MAQUINA, texto);
    }
  });

  it("a sessão: acusa o link de Artifact, conversa ou sessão e deixa o domínio solto", () => {
    for (const texto of [
      "https://claude.ai/artifact/AbC123",
      "https://claude.ai/code/artifacts/AbC123",
      "https://claude.ai/chat/0f1e",
      "https://claude.ai/share/0f1e",
      "https://claude.ai/code/session/0f1e",
    ]) {
      assert.match(texto, LINK_SESSAO, texto);
    }
    for (const texto of ["https://claude.ai/", "um artifact de build", "claude.com/claude-code"]) {
      assert.doesNotMatch(texto, LINK_SESSAO, texto);
    }
  });

  it("a memória: acusa a nota com hífen e deixa o TOML e o in-memory", () => {
    for (const texto of ["veja [[cofre-decisoes]]", "em memory/lacunas-conhecidas.md"]) {
      assert.match(texto, LINK_MEMORIA, texto);
    }
    for (const texto of ["[[entry]]", "cache in-memory/rapido-demais", "memory/notas"]) {
      assert.doesNotMatch(texto, LINK_MEMORIA, texto);
    }
  });
});

// ---------------------------------------------------------------------------
// O REPOSITÓRIO
// ---------------------------------------------------------------------------

describe("impessoalidade: os arquivos versionados", () => {
  it("a conferência passa todos os detectores, linha a linha, e respeita a exceção", () => {
    const texto = [
      "fale com o Ryan",
      "nada aqui",
      "rode /spec antes",
      "em orientacoes-pessoais/",
      "https://claude.ai/chat/0f1e",
      "veja [[cofre-decisoes]]",
    ].join("\n");
    const semONome = [
      "3 comando de skill pessoal (/spec)",
      "4 caminho da máquina (orientacoes-pessoais)",
      "5 link de sessão (claude.ai/chat/)",
      "6 nota da memória ([[cofre-decisoes]])",
    ];
    assert.deepEqual(
      acusar("docs/x.md", texto),
      ["1 nome do mantenedor (Ryan)", ...semONome].map((achado) => `docs/x.md:${achado}`),
    );
    assert.deepEqual(
      acusar("LICENSE", texto),
      semONome.map((achado) => `LICENSE:${achado}`),
    );
  });

  it("só fica sem conferir este arquivo e o que é binário", opcoes, async () => {
    // Um texto nunca tem o byte zero; uma imagem e uma fonte sempre têm.
    const pulados = (versionados ?? []).filter((arquivo) => EXTENSOES_BINARIAS.test(arquivo));
    for (const arquivo of pulados) {
      assert.ok((await readFile(new URL(arquivo, RAIZ))).includes(0), `${arquivo} é texto`);
    }
  });

  it("nenhum fala com uma pessoa nem aponta para fora do repositório", opcoes, async () => {
    /** @type {string[]} */
    const achados = [];
    for (const arquivo of versionados ?? []) {
      if (arquivo === ESTE_ARQUIVO || EXTENSOES_BINARIAS.test(arquivo)) continue;
      achados.push(...acusar(arquivo, await readFile(new URL(arquivo, RAIZ), "utf8")));
    }

    assert.deepEqual(
      achados,
      [],
      `Cite o papel ("o mantenedor") em vez do nome e descreva o que o arquivo precisa sem ` +
        `apontar para fora do repositório:\n${achados.join("\n")}`,
    );
  });
});
