/**
 * @file Testes do workflow de deploy e dos limites do Lighthouse (spec 003, RF-07, RF-08, RF-11 e
 * RNF-05; ADR-2, 6, 8 e 10).
 *
 * O `deploy.yml` roda a partir da `main` (o `workflow_run` usa o arquivo de lá), então não há como
 * experimentá-lo antes do merge. Estes testes leem o texto dele, sem leitor de YAML, que seria uma
 * dependência só para isto, e fixam o que abriria um buraco se mudasse sem querer: quem dispara o
 * deploy, onde o segredo entra, que código roda no job que o recebe e em que versão.
 */

// @ts-check

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { enderecoDe, origemPublica } from "../scripts/hospedagem.mjs";

// ---------------------------------------------------------------------------
// APOIO
// ---------------------------------------------------------------------------

/**
 * Lê um arquivo de texto do repositório.
 *
 * @param {string} caminho Caminho relativo à raiz.
 * @returns {string} O conteúdo.
 */
const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), "utf8");

/**
 * Tira as linhas de comentário, para os testes não casarem com a explicação do workflow.
 *
 * @param {string} texto O workflow.
 * @returns {string} O texto sem as linhas que começam com `#`.
 */
const semComentarios = (texto) =>
  texto
    .split("\n")
    .filter((linha) => !linha.trimStart().startsWith("#"))
    .join("\n");

/**
 * Lista os gatilhos do bloco `on:`.
 *
 * @param {string} texto O workflow sem comentários.
 * @returns {string[]} Os nomes, na ordem do arquivo.
 */
const gatilhosDe = (texto) => {
  const bloco = /^on:\n((?: {2}.*\n|\n)+)/m.exec(texto)?.[1] ?? "";
  return [...bloco.matchAll(/^ {2}([a-z_]+):/gm)].map((achado) => achado[1] ?? "");
};

/**
 * Divide o job em passos. Corta em toda linha `- ` com seis espaços, e não só em `- name:`, que
 * grudaria um passo sem nome no anterior e o esconderia dos testes.
 *
 * @param {string} texto O workflow sem comentários.
 * @returns {string[]} O texto de cada passo, a partir da primeira chave.
 */
const passosDe = (texto) => texto.split(/^ {6}- /m).slice(1);

/**
 * Lê o nome de um passo, que precisa ser a primeira chave dele.
 *
 * @param {string} texto O texto do passo.
 * @returns {string | undefined} O nome; `undefined` se o passo não começa por ele.
 */
const nomeDe = (texto) => /^name: (.*)/.exec(texto)?.[1];

/**
 * Lê uma variável do bloco `env:` de topo.
 *
 * @param {string} texto O workflow sem comentários.
 * @param {string} nome A variável.
 * @returns {string | undefined} O valor, sem aspas; `undefined` se ela falta.
 */
const variavel = (texto, nome) => new RegExp(`^ {2}${nome}: "?([^"\\n]+)"?$`, "m").exec(texto)?.[1];

// Toda forma de citar um segredo: em qualquer caixa, seguida de ponto, de colchete ou de nada
// (`toJSON(secrets)` entrega todos).
const SEGREDO = /\bsecrets\b/gi;

// Toda forma de citar o token do GitHub. `GH_TOKEN` e `CLOUDFLARE_API_TOKEN` não casam, porque o
// `_` não abre palavra.
const TOKEN_DO_GITHUB = /\btoken\b/gi;

// O workflow e os passos do job, lidos uma vez para todos os testes.
const DEPLOY = semComentarios(ler(".github/workflows/deploy.yml"));
const PASSOS = passosDe(DEPLOY);

/**
 * Acha um passo pelo nome.
 *
 * @param {string} nome O nome do passo.
 * @returns {string} O texto dele.
 * @throws {Error} Se nenhum passo tem esse nome.
 */
const passo = (nome) => {
  const achado = PASSOS.find((texto) => nomeDe(texto) === nome);
  if (achado === undefined) throw new Error(`O deploy.yml não tem o passo "${nome}"`);
  return achado;
};

/**
 * Lê o comando de um passo de uma linha só.
 *
 * @param {string} nome O nome do passo.
 * @returns {string | undefined} O comando inteiro.
 */
const comandoDe = (nome) => /^ {8}run: (.*)$/m.exec(passo(nome))?.[1];

/**
 * Lê o script de um passo de várias linhas (`run: |`).
 *
 * @param {string} nome O nome do passo.
 * @returns {string[]} As linhas, sem recuo.
 */
const scriptDe = (nome) =>
  (/^ {8}run: \|\n((?: {10}.*\n)+)/m.exec(passo(nome))?.[1] ?? "")
    .trimEnd()
    .split("\n")
    .map((linha) => linha.trim());

/**
 * Lê os parâmetros de um passo que usa uma ação (`with:`).
 *
 * @param {string} nome O nome do passo.
 * @returns {string[]} As linhas, sem recuo.
 */
const parametrosDe = (nome) =>
  (/^ {8}with:\n((?: {10}.*\n?)+)/m.exec(passo(nome))?.[1] ?? "")
    .trimEnd()
    .split("\n")
    .map((linha) => linha.trim());

/**
 * Lista as chaves que um texto tem num recuo.
 *
 * @param {string} texto O trecho do workflow.
 * @param {number} recuo Quantos espaços vêm antes da chave.
 * @returns {string[]} As chaves, na ordem do arquivo.
 */
const chavesDe = (texto, recuo) =>
  [...texto.matchAll(new RegExp(`^ {${recuo}}([\\w-]+):`, "gm"))].map((achado) => achado[1] ?? "");

/**
 * Lista todos os blocos `env:`, de qualquer nível.
 *
 * @param {string} texto O workflow sem comentários.
 * @returns {string[][]} As linhas de cada bloco, sem recuo, na ordem do arquivo.
 */
const ambientesDe = (texto) =>
  [...texto.matchAll(/^( *)env:(.*)\n((?:\1 {2}.*\n?)*)/gm)].map((achado) =>
    `${achado[2]}\n${achado[3]}`
      .trim()
      .split("\n")
      .map((linha) => linha.trim()),
  );

// ---------------------------------------------------------------------------
// CONTROLES
// Os leitores acima enxergam o que os testes de baixo dizem não existir.
// ---------------------------------------------------------------------------

describe("leitura do workflow (controles)", () => {
  it("acha um gatilho a mais", () => {
    const comPr = DEPLOY.replace(/^on:\n/m, "on:\n  pull_request:\n");

    assert.deepEqual(gatilhosDe(comPr), ["pull_request", "workflow_run", "workflow_dispatch"]);
  });

  it("conta cada forma de citar um segredo e o token do GitHub, e não um nome que os contém", () => {
    const segredos = "${{secrets.X}} ${{ SECRETS.x }} ${{ secrets['X'] }} ${{ toJSON(secrets) }}";
    const tokens = "${{ github.token }} ${{ github['token'] }} ${{ GITHUB.TOKEN }}";

    assert.equal(segredos.match(SEGREDO)?.length, 4);
    assert.equal("MEUS_SECRETS_X: 1".match(SEGREDO), null);
    assert.equal(tokens.match(TOKEN_DO_GITHUB)?.length, 3);
    assert.equal("GH_TOKEN: x\nCLOUDFLARE_API_TOKEN: y".match(TOKEN_DO_GITHUB), null);
  });

  it("separa o passo sem nome", () => {
    const texto = "      - name: A\n        run: a\n      - run: b\n      - name: C\n";

    assert.deepEqual(passosDe(texto).map(nomeDe), ["A", undefined, "C"]);
  });

  it("lê a variável de topo, com e sem aspas, e não a de um passo", () => {
    const texto = 'env:\n  A: "1.2.3"\n  B: 7\n    C: "x"\n';

    assert.equal(variavel(texto, "A"), "1.2.3");
    assert.equal(variavel(texto, "B"), "7");
    assert.equal(variavel(texto, "C"), undefined);
  });

  it("acha o bloco env: de cada nível, e o escrito numa linha só", () => {
    const texto =
      'env:\n  A: "1"\njobs:\n  j:\n    env: { B: 2 }\n    steps:\n        env:\n          C: 3\n';

    assert.deepEqual(ambientesDe(texto), [['A: "1"'], ["{ B: 2 }"], ["C: 3"]]);
  });
});

// ---------------------------------------------------------------------------
// QUEM DISPARA
// ---------------------------------------------------------------------------

describe("deploy.yml: quem dispara", () => {
  it("só o CI concluído na main e o disparo à mão", () => {
    assert.deepEqual(gatilhosDe(DEPLOY), ["workflow_run", "workflow_dispatch"]);
    assert.match(
      DEPLOY,
      /^ {2}workflow_run:\n {4}workflows: \[CI\]\n {4}types: \[completed\]\n {4}branches: \[main\]\n/m,
    );
  });

  it("o ci.yml é o único workflow chamado CI", () => {
    // O `workflow_run` casa pelo nome: outro workflow com ele, verde num push, publicaria sem
    // passar pelo portão.
    const chamadosCi = readdirSync(new URL("../.github/workflows/", import.meta.url)).filter(
      (arquivo) => /^name: ["']?CI["']?\s*$/m.test(ler(`.github/workflows/${arquivo}`)),
    );

    assert.deepEqual(chamadosCi, ["ci.yml"]);
  });

  it("o job pede o CI verde, vindo de push e do próprio repositório, ou a main no disparo à mão", () => {
    // A condição inteira: um `&&` trocado por `||` deixaria publicar um CI vermelho, um PR ou um
    // fork, com cada termo ainda presente no texto.
    const condicao = /^ {4}if: >-\n((?: {6}.*\n)+)/m.exec(DEPLOY)?.[1] ?? "";

    assert.deepEqual(
      condicao
        .trimEnd()
        .split("\n")
        .map((linha) => linha.trim()),
      [
        "(github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main') ||",
        "(github.event_name == 'workflow_run' &&",
        "github.event.workflow_run.conclusion == 'success' &&",
        "github.event.workflow_run.event == 'push' &&",
        "github.event.workflow_run.head_repository.full_name == github.repository)",
      ],
    );
  });
});

// ---------------------------------------------------------------------------
// PERMISSÕES E SEGREDOS
// ---------------------------------------------------------------------------

describe("deploy.yml: permissões e segredos", () => {
  it("só lê o repositório e os runs, e o job não pede mais", () => {
    assert.match(DEPLOY, /^permissions:\n {2}actions: read\n {2}contents: read\n\n/m);
    assert.equal(DEPLOY.match(/permissions:/g)?.length, 1);
  });

  it("roda no ambiente producao", () => {
    assert.match(DEPLOY, /^ {4}environment: producao$/m);
  });

  it("cada bloco env:, inteiro: os segredos só no passo que publica, o token só nas consultas", () => {
    // Todos os blocos, porque o de dentro vence o de fora: uma carência zerada ou um
    // `WRANGLER_VERSION: latest` no job ou num passo valeria no lugar do valor de topo.
    const token = ["GH_TOKEN: ${{ github.token }}"];

    assert.deepEqual(ambientesDe(DEPLOY), [
      [
        `WRANGLER_VERSION: "${variavel(DEPLOY, "WRANGLER_VERSION")}"`,
        `LHCI_VERSION: "${variavel(DEPLOY, "LHCI_VERSION")}"`,
        'npm_config_min_release_age: "7"',
        'WRANGLER_SEND_METRICS: "false"',
      ],
      ["COMMIT: ${{ github.event.workflow_run.head_sha || github.sha }}"],
      token,
      token,
      [
        "CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}",
        "CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}",
      ],
    ]);
    assert.match(passo("Publicar na Cloudflare"), /^ {8}env:$/m);
    for (const consulta of ["Conferir a ponta da main", "Conferir o CI, no disparo à mão"]) {
      assert.match(passo(consulta), /^ {8}env:$/m);
    }
  });

  it("nenhum outro lugar cita um segredo ou o token do GitHub", () => {
    // O `toJSON(github)` entregaria o token sem citar o nome.
    assert.equal(DEPLOY.match(SEGREDO)?.length, 2);
    assert.equal(DEPLOY.match(TOKEN_DO_GITHUB)?.length, 2);
    assert.doesNotMatch(DEPLOY, /toJSON\(/i);
  });

  it("baixa o commit que o CI aprovou, sem deixar credencial no disco", () => {
    // O bloco inteiro: um `repository:` a mais baixaria o código de outro lugar.
    assert.deepEqual(parametrosDe("Baixar o repositório"), [
      "ref: ${{ env.COMMIT }}",
      "persist-credentials: false",
    ]);
  });

  it("instala o Node 26, sem outro registro nem cache de outro run", () => {
    // A versão importa: num Node sem o `import.meta.main`, a conferência do site no ar sairia com
    // 0 sem conferir nada.
    assert.deepEqual(parametrosDe("Instalar o Node"), [
      "node-version: 26",
      "package-manager-cache: false",
    ]);
    assert.doesNotMatch(DEPLOY, /^\s+cache:|actions\/cache/m);
  });
});

// ---------------------------------------------------------------------------
// O QUE RODA
// ---------------------------------------------------------------------------

describe("deploy.yml: o que roda", () => {
  it("os passos, na ordem, e de que cada um depende", () => {
    // A condição de cada um inteira: um termo a mais no fim passaria por uma busca do começo.
    const PONTA = "steps.ponta.outputs.atual == 'true'";
    const PUBLICOU = "steps.publicar.outcome == 'success' && !cancelled()";

    assert.deepEqual(
      PASSOS.map((texto) => [nomeDe(texto), /^ {8}if: (.*)$/m.exec(texto)?.[1]]),
      [
        ["Baixar o repositório", undefined],
        ["Conferir a ponta da main", undefined],
        ["Conferir o CI, no disparo à mão", `${PONTA} && github.event_name == 'workflow_dispatch'`],
        ["Instalar o Node", PONTA],
        ["Baixar o wrangler", PONTA],
        ["Publicar na Cloudflare", PONTA],
        ["Conferir o que está no ar", PUBLICOU],
        ["Medir com o Lighthouse, no celular", PUBLICOU],
        ["Medir com o Lighthouse, no desktop", PUBLICOU],
        ["Guardar os relatórios", PUBLICOU],
      ],
    );
    assert.match(passo("Conferir a ponta da main"), /^ {8}id: ponta$/m);
    assert.match(passo("Publicar na Cloudflare"), /^ {8}id: publicar$/m);
  });

  it("o job e cada passo só têm as chaves previstas", () => {
    // Uma chave a mais muda o que roda sem tocar no comando: um `container:` no job, um
    // `working-directory:` num passo.
    assert.deepEqual(chavesDe(DEPLOY.slice(DEPLOY.indexOf("\njobs:\n")), 4), [
      "name",
      "if",
      "runs-on",
      "timeout-minutes",
      "environment",
      "concurrency",
      "env",
      "steps",
    ]);
    assert.deepEqual(
      PASSOS.map((texto) => chavesDe(texto, 8).join(" ")),
      [
        "uses with",
        "id run env",
        "if run env",
        "if uses with",
        "if run",
        "if id run env",
        "if run",
        "if run",
        "if run",
        "if uses with",
      ],
    );
  });

  it("só segue quando o commit ainda é a ponta da main", () => {
    // O `git/ref/heads/` só acha branch: `commits/main` aceitaria também uma tag `main`.
    assert.deepEqual(scriptDe("Conferir a ponta da main"), [
      'ponta=$(gh api "repos/${GITHUB_REPOSITORY}/git/ref/heads/main" --jq .object.sha)',
      'if [[ "$ponta" == "$COMMIT" ]]; then',
      'echo "atual=true" >> "$GITHUB_OUTPUT"',
      "else",
      'echo "atual=false" >> "$GITHUB_OUTPUT"',
      'echo "::notice::O commit ${COMMIT} não é mais a ponta da main (${ponta}); este deploy foi pulado."',
      "fi",
    ]);
  });

  it("à mão, só publica o commit em que o CI passou", () => {
    assert.deepEqual(scriptDe("Conferir o CI, no disparo à mão"), [
      'verdes=$(gh api "repos/${GITHUB_REPOSITORY}/actions/workflows/ci.yml/runs?branch=main&head_sha=${COMMIT}&status=success" --jq .total_count)',
      'if [[ "$verdes" == "0" ]]; then',
      'echo "::error::O CI não tem um run verde no commit ${COMMIT}; nada foi publicado."',
      "exit 1",
      "fi",
    ]);
  });

  it("cada comando, com o wrangler e o Lighthouse na versão da variável", () => {
    // Comparados inteiros: um `|| true` no fim engoliria a falha.
    assert.equal(
      comandoDe("Baixar o wrangler"),
      "npx --yes wrangler@${{ env.WRANGLER_VERSION }} --version",
    );
    assert.equal(
      comandoDe("Publicar na Cloudflare"),
      'npx --no-install wrangler@${{ env.WRANGLER_VERSION }} deploy --message "$COMMIT"',
    );
    assert.equal(comandoDe("Conferir o que está no ar"), "node scripts/conferir-hospedagem.mjs");
    for (const forma of ["celular", "desktop"]) {
      assert.equal(
        comandoDe(`Medir com o Lighthouse, no ${forma}`),
        `npx --yes @lhci/cli@\${{ env.LHCI_VERSION }} autorun --config=.github/lighthouse/${forma}.json --failOnUploadFailure`,
      );
    }
    // Um `shell:` próprio perderia o `-e` do padrão, que para o passo na primeira falha.
    assert.doesNotMatch(DEPLOY, /continue-on-error|^\s+(?:- )?(?:shell|defaults):|^defaults:/m);
  });

  it("as versões do wrangler e do Lighthouse são exatas", () => {
    assert.match(variavel(DEPLOY, "WRANGLER_VERSION") ?? "", /^\d+\.\d+\.\d+$/);
    assert.match(variavel(DEPLOY, "LHCI_VERSION") ?? "", /^\d+\.\d+\.\d+$/);
  });

  it("a carência do npx é a do pnpm", () => {
    const minutos = /^minimumReleaseAge: (\d+)$/m.exec(ler("pnpm-workspace.yaml"))?.[1];

    assert.equal(minutos, String(7 * 24 * 60));
    assert.equal(variavel(DEPLOY, "npm_config_min_release_age"), "7");
  });

  it("o wrangler não manda telemetria", () => {
    assert.equal(variavel(DEPLOY, "WRANGLER_SEND_METRICS"), "false");
  });

  it("só usa as ações do GitHub previstas, fixadas por SHA", () => {
    const usos = [...DEPLOY.matchAll(/^\s+(?:- )?uses: (\S+)/gm)].map((achado) => achado[1] ?? "");

    // Uma ação sem SHA fica com o `@` e reprova junto com a de outro dono.
    assert.deepEqual(
      usos.map((uso) => uso.replace(/@[0-9a-f]{40}$/, "")),
      ["actions/checkout", "actions/setup-node", "actions/upload-artifact"],
    );
  });

  it("roda no ubuntu-26.04, com limite de tempo", () => {
    assert.deepEqual(DEPLOY.match(/runs-on: .*/g), ["runs-on: ubuntu-26.04"]);
    assert.match(DEPLOY, /^ {4}timeout-minutes: 30$/m);
  });

  it("os deploys esperam em fila, e nenhum é cancelado", () => {
    // Sem o `queue: max`, cada run novo cancela o deploy que esperava.
    assert.match(
      DEPLOY,
      /^ {4}concurrency:\n {6}group: deploy\n {6}cancel-in-progress: false\n {6}queue: max\n/m,
    );
    assert.equal(DEPLOY.match(/concurrency:/g)?.length, 1);
  });

  it("guarda os relatórios das duas formas por 14 dias, e falha se não houver nenhum", () => {
    assert.deepEqual(parametrosDe("Guardar os relatórios"), [
      "name: lighthouse",
      "path: .lighthouseci/relatorio-*",
      "include-hidden-files: true",
      "if-no-files-found: error",
      "retention-days: 14",
    ]);
  });
});

// ---------------------------------------------------------------------------
// LIMITES DO LIGHTHOUSE
// ---------------------------------------------------------------------------

describe("limites do Lighthouse", () => {
  const origem = origemPublica(JSON.parse(ler("wrangler.json")));

  for (const { forma, ajustes } of [
    { forma: "celular", ajustes: { formFactor: "mobile" } },
    { forma: "desktop", ajustes: { preset: "desktop" } },
  ]) {
    it(`${forma}: a inicial e o nível 4, três vezes, com os dois limites que reprovam`, () => {
      // Comparado inteiro: um limite frouxo, uma nota a menos ou um envio para fora reprova.
      assert.deepEqual(JSON.parse(ler(`.github/lighthouse/${forma}.json`)), {
        ci: {
          collect: {
            url: ["index.html", "nivel-4.html"].map((pagina) => origem + enderecoDe(pagina)),
            numberOfRuns: 3,
            settings: ajustes,
          },
          assert: {
            aggregationMethod: "median-run",
            assertions: {
              "categories:accessibility": ["error", { minScore: 1 }],
              "total-byte-weight": ["error", { maxNumericValue: 150_000 }],
              "categories:performance": ["warn", { minScore: 0.9 }],
              "categories:best-practices": ["warn", { minScore: 0.9 }],
              "categories:seo": ["warn", { minScore: 0.9 }],
            },
          },
          upload: { target: "filesystem", outputDir: `.lighthouseci/relatorio-${forma}` },
        },
      });
    });
  }
});
