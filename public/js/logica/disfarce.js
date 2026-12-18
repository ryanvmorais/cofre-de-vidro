/**
 * @file Nível 2: os disfarces, o atacante que os desfaz e os bits do Base64 (spec 002, RF-06).
 *
 * O arquivo das contas é disfarçado de quatro jeitos: Base64, Base64 duas vezes, hexadecimal e de
 * trás para a frente em Base64. Nenhum deles usa chave, e por isso o atacante desfaz todos sem
 * saber qual foi usado: ele tem três ferramentas prontas, tenta cada uma, combina até três passos
 * e para no primeiro texto em que a palavra "senha:" aparece. A seção "Como três letras viram
 * quatro" mostra por que o Base64 não esconde nada: são os mesmos 24 bits, cortados em outro
 * lugar. O relógio vem por parâmetro, para os testes o fixarem (ADR-9).
 */

// @ts-check

/** @typedef {"b64" | "b64b64" | "hex" | "invb64"} NomeDoDisfarce */

/**
 * @typedef {object} Desfeito O que o atacante fez para desfazer um disfarce.
 * @property {string[]} passos As ferramentas usadas, na ordem, como "Base64".
 * @property {number} tentativas Quantas vezes ele aplicou uma ferramenta, contando as que falharam.
 * @property {number} ms Quanto o ataque levou, em milissegundos.
 */

/**
 * @typedef {object} Bit Um bit da seção dos bits.
 * @property {string} valor `"0"` ou `"1"`.
 * @property {number} origem De qual das três letras o bit veio: 0, 1 ou 2.
 */

/**
 * @typedef {object} Pedaco Uma letra com os bits que a formam.
 * @property {string} letra A letra.
 * @property {Bit[]} bits Os bits, 8 numa letra da palavra e 6 numa do Base64.
 */

// ---------------------------------------------------------------------------
// TEXTO E BYTES
// ---------------------------------------------------------------------------

/**
 * Escreve um texto em bytes UTF-8.
 *
 * @param {string} texto O texto.
 * @returns {Uint8Array} Os bytes.
 */
const paraBytes = (texto) => new TextEncoder().encode(texto);

/**
 * Lê bytes UTF-8 como texto, recusando o que não é UTF-8 válido.
 *
 * @param {Uint8Array} bytes Os bytes.
 * @returns {string} O texto.
 * @throws {TypeError} Se os bytes não formam um texto UTF-8.
 */
const deBytes = (bytes) => new TextDecoder("utf-8", { fatal: true }).decode(bytes);

// ---------------------------------------------------------------------------
// AS FERRAMENTAS
// ---------------------------------------------------------------------------

/**
 * Codifica um texto em Base64, a partir dos bytes UTF-8 dele.
 *
 * @param {string} texto O texto.
 * @returns {string} O Base64, como `U29s` para `Sol`.
 */
export const codificarBase64 = (texto) => btoa(String.fromCharCode(...paraBytes(texto)));

/**
 * Desfaz o Base64 de um texto.
 *
 * @param {string} base64 O Base64.
 * @returns {string} O texto de volta.
 * @throws {Error} Se a entrada não é Base64 ou o resultado não é UTF-8 válido.
 */
export const decodificarBase64 = (base64) =>
  deBytes(Uint8Array.from(atob(base64), (letra) => letra.charCodeAt(0)));

/**
 * Codifica um texto em hexadecimal, dois dígitos minúsculos por byte UTF-8.
 *
 * @param {string} texto O texto.
 * @returns {string} O hexadecimal, como `536f6c` para `Sol`.
 */
export const codificarHex = (texto) =>
  Array.from(paraBytes(texto), (byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * Desfaz o hexadecimal de um texto.
 *
 * @param {string} hex O hexadecimal, em pares de dígitos minúsculos.
 * @returns {string} O texto de volta.
 * @throws {Error} Se a entrada não é hexadecimal ou o resultado não é UTF-8 válido.
 */
export const decodificarHex = (hex) => {
  const pares = /^(?:[0-9a-f]{2})+$/.test(hex) ? hex.match(/../g) : null;
  if (!pares) throw new Error("não é hexadecimal");
  return deBytes(Uint8Array.from(pares, (par) => Number.parseInt(par, 16)));
};

/**
 * Inverte um texto, letra a letra; inverter duas vezes devolve o original.
 *
 * @param {string} texto O texto.
 * @returns {string} O texto de trás para a frente.
 */
export const inverter = (texto) => [...texto].reverse().join("");

/**
 * Os disfarces que a pessoa escolhe na etapa "Disfarçar", pelo `value` do formulário.
 *
 * @type {Readonly<Record<NomeDoDisfarce, (texto: string) => string>>}
 */
export const DISFARCES = Object.freeze({
  b64: codificarBase64,
  b64b64: (texto) => codificarBase64(codificarBase64(texto)),
  hex: codificarHex,
  invb64: (texto) => codificarBase64(inverter(texto)),
});

// As ferramentas do atacante, na ordem em que ele tenta: o nome vai para o status da página.
/** @type {readonly (readonly [string, (texto: string) => string])[]} */
const FERRAMENTAS = Object.freeze([
  ["hexadecimal", decodificarHex],
  ["Base64", decodificarBase64],
  ["de trás para a frente", inverter],
]);

// O atacante para quando o texto tem esta palavra, a mesma que a busca do nível 1 procura.
export const LEGIVEL = "senha:";

// Quantas ferramentas o atacante combina, no máximo, numa tentativa.
export const MAXIMO_DE_PASSOS = 3;

// Quantas vezes o Base64 é desfeito para medir: uma vez só fica abaixo da precisão do relógio.
export const REPETICOES = 2000;

// ---------------------------------------------------------------------------
// O ATACANTE
// ---------------------------------------------------------------------------

/**
 * Desfaz um disfarce sem saber qual foi usado, e mede o tempo.
 *
 * A busca é em largura: primeiro cada ferramenta sozinha, depois cada par, depois cada trio, e
 * para no primeiro resultado legível. Uma ferramenta que não serve para o texto (Base64 inválido,
 * hexadecimal com letra de fora) conta como tentativa e é descartada.
 *
 * @param {string} texto O texto disfarçado.
 * @param {() => number} [agora=() => performance.now()] O relógio, em milissegundos.
 * @returns {Desfeito} Os passos, as tentativas e o tempo.
 * @throws {Error} Se nenhuma combinação de até três ferramentas deixa o texto legível.
 */
export const desfazer = (texto, agora = () => performance.now()) => {
  const inicio = agora();
  let tentativas = 0;
  let fila = [{ texto, passos: /** @type {string[]} */ ([]) }];
  while (fila.length > 0) {
    /** @type {typeof fila} */
    const proxima = [];
    for (const { texto: atual, passos } of fila) {
      for (const [nome, ferramenta] of FERRAMENTAS) {
        tentativas++;
        let saida;
        try {
          saida = ferramenta(atual);
        } catch {
          continue; // a ferramenta não serve para este texto
        }
        const todos = [...passos, nome];
        if (saida.includes(LEGIVEL)) return { passos: todos, tentativas, ms: agora() - inicio };
        if (todos.length < MAXIMO_DE_PASSOS) proxima.push({ texto: saida, passos: todos });
      }
    }
    fila = proxima;
  }
  throw new Error("nenhum disfarce conhecido");
};

/**
 * Mede quanto leva desfazer um Base64, na média de muitas repetições.
 *
 * @param {string} base64 O Base64.
 * @param {() => number} [agora=() => performance.now()] O relógio, em milissegundos.
 * @param {number} [vezes=REPETICOES] Quantas vezes desfazer.
 * @returns {number} O tempo médio de uma vez, em milissegundos.
 */
export const medirBase64 = (base64, agora = () => performance.now(), vezes = REPETICOES) => {
  const inicio = agora();
  for (let k = 0; k < vezes; k++) decodificarBase64(base64);
  return (agora() - inicio) / vezes;
};

// ---------------------------------------------------------------------------
// OS BITS
// ---------------------------------------------------------------------------

/**
 * Corta os 24 bits de uma palavra de três letras de 8 em 8 e de 6 em 6, como o Base64 faz.
 *
 * Cada bit leva a letra de origem, para a página pintar de que letra da palavra ele veio também
 * nas quatro letras do Base64.
 *
 * @param {string} palavra Uma palavra de três letras ASCII, como `Sol`.
 * @returns {{ tres: Pedaco[], quatro: Pedaco[], saida: string }} As três letras com 8 bits cada,
 *   as quatro do Base64 com 6 bits cada e o Base64 da palavra.
 * @throws {RangeError} Se a palavra não tem exatamente 3 bytes.
 */
export const cortarBits = (palavra) => {
  const bytes = paraBytes(palavra);
  if (bytes.length !== 3) throw new RangeError("a palavra precisa ter três letras ASCII");
  /** @type {Bit[]} */
  const bits = [...Array.from(bytes, (byte) => byte.toString(2).padStart(8, "0")).join("")].map(
    (valor, k) => ({ valor, origem: Math.floor(k / 8) }),
  );
  const saida = codificarBase64(palavra);
  const cortar = (/** @type {string} */ letras, /** @type {number} */ por) =>
    [...letras].map((letra, k) => ({ letra, bits: bits.slice(k * por, (k + 1) * por) }));
  return { tres: cortar(palavra, 8), quatro: cortar(saida, 6), saida };
};
