/**
 * @file Números e tempos escritos do jeito que a página mostra (spec 002, RNF-04).
 *
 * Todo tempo que o site mostra é medido no aparelho de quem visita; este módulo só o escreve,
 * em português, com a unidade que cabe na grandeza: milissegundos abaixo de 100 ms, segundos até
 * dois minutos e minutos daí em diante. A unidade fica presa ao número por um espaço sem quebra,
 * para a linha nunca separar "0,05" de "ms". A estimativa a partir de palpites medidos entra com
 * o nível 3.
 */

// @ts-check

// Espaço sem quebra entre o número e a unidade.
const COLADO = "\xa0";

/**
 * Escreve um número em português, com ponto nos milhares e vírgula nos decimais.
 *
 * @param {number} valor O número.
 * @param {number} [casas=0] Quantas casas decimais mostrar, sempre todas.
 * @returns {string} O número escrito, como `5.000` ou `0,05`.
 */
export const numero = (valor, casas = 0) =>
  new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  }).format(valor);

/**
 * Escreve uma duração medida, com a unidade e a precisão que cabem nela.
 *
 * @param {number} ms A duração, em milissegundos.
 * @returns {string} A duração escrita, como `0,05 ms`, `12 ms`, `3,4 s` ou `5 min`.
 */
export const formatarTempo = (ms) => {
  // Abaixo de 0,01 ms, o relógio do navegador já não distingue um valor do outro.
  if (ms < 0.01) return `menos de 0,01${COLADO}ms`;
  if (ms < 1) return `${numero(ms, 2)}${COLADO}ms`;
  if (ms < 100) return `${numero(ms, ms < 10 ? 1 : 0)}${COLADO}ms`;
  const segundos = ms / 1000;
  if (segundos < 10) return `${numero(segundos, 1)}${COLADO}s`;
  if (segundos < 120) return `${numero(segundos)}${COLADO}s`;
  return `${numero(segundos / 60)}${COLADO}min`;
};
