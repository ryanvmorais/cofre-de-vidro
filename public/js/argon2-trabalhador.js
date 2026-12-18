/**
 * @file O Argon2id do nível 4, fora da página (spec 002, RF-09, RNF-08, ADR-11).
 *
 * Um Worker clássico, e não de módulo: carrega com `importScripts` só o Argon2id da `hash-wasm`
 * (cerca de 30 KB), copiado para `/vendor/` pelo `pnpm vendor` (ADR-2), e roda em todo navegador
 * do RNF-07. Cada mensagem pede uma derivação: a página manda um palpite por vez, e "Pular para o
 * fim" interrompe entre dois. O tempo é medido aqui dentro, só em volta da derivação, sem a ida e
 * a volta da mensagem, para a estimativa da página usar o custo do Argon2id (RNF-04).
 *
 * Um erro da biblioteca volta como resposta, com o mesmo `id`, para a página mostrar o aviso do
 * RF-03; uma biblioteca que nem carrega dispara o evento `error` do próprio Worker.
 *
 * Arquivo de script, e não módulo: o `tsc` o confere com os tipos do DOM do `tsconfig.json`, que
 * não descrevem o escopo de um Worker; o typedef `Escopo` descreve o pouco que se usa dele.
 */

// @ts-check

/**
 * @typedef {object} Pedido Um palpite para derivar, com os parâmetros do cofre.
 * @property {number} id Devolvido na resposta, para a página casar pedido e resposta.
 * @property {string} senha O palpite.
 * @property {Uint8Array} sal O sal do cofre.
 * @property {number} memoria Quanta memória usar, em KiB.
 * @property {number} passadas Quantas passadas fazer pela memória.
 * @property {number} vias Quantas vias paralelas usar.
 * @property {number} bytes O tamanho da chave, em bytes.
 */

/**
 * @typedef {{ id: number, chave: Uint8Array, ms: number } | { id: number, erro: string }} Resposta
 *   A chave e o tempo da derivação em milissegundos, ou a mensagem do erro.
 */

/**
 * @typedef {object} Opcoes As opções do `argon2id` da `hash-wasm`.
 * @property {string} password A senha.
 * @property {Uint8Array} salt O sal.
 * @property {number} parallelism As vias.
 * @property {number} iterations As passadas.
 * @property {number} memorySize A memória, em KiB.
 * @property {number} hashLength O tamanho da chave, em bytes.
 * @property {"binary"} outputType A chave em bytes, e não em hexadecimal.
 */

/**
 * @typedef {object} Escopo O que este arquivo usa do escopo global de um Worker.
 * @property {(...urls: string[]) => void} importScripts Carrega e roda um script, em ordem.
 * @property {(resposta: Resposta) => void} postMessage Responde à página.
 * @property {((evento: MessageEvent<Pedido>) => Promise<void>) | null} onmessage Recebe um pedido.
 * @property {{ argon2id: (opcoes: Opcoes) => Promise<Uint8Array> }} hashwasm O que o
 *   `argon2.umd.min.js` põe no escopo global.
 */

const escopo = /** @type {Escopo} */ (/** @type {unknown} */ (self));

// Caminho a partir da raiz, como todo recurso do site (ADR-10).
escopo.importScripts("/vendor/hash-wasm/argon2.umd.min.js");

escopo.onmessage = async ({ data: { id, senha, sal, memoria, passadas, vias, bytes } }) => {
  try {
    const inicio = performance.now();
    const chave = await escopo.hashwasm.argon2id({
      password: senha,
      salt: sal,
      parallelism: vias,
      iterations: passadas,
      memorySize: memoria,
      hashLength: bytes,
      outputType: "binary",
    });
    escopo.postMessage({ id, chave, ms: performance.now() - inicio });
  } catch (erro) {
    escopo.postMessage({ id, erro: erro instanceof Error ? erro.message : String(erro) });
  }
};
