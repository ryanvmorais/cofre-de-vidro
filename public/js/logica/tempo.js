/**
 * @file Números e tempos escritos do jeito que a página mostra (spec 002, RNF-04).
 *
 * Todo tempo que o site mostra é medido no aparelho de quem visita; este módulo só o escreve,
 * em português, com a unidade que cabe na grandeza: milissegundos abaixo de 100 ms, segundos até
 * dois minutos e minutos daí em diante. A unidade fica presa ao número por um espaço sem quebra,
 * para a linha nunca separar "0,05" de "ms".
 *
 * Quando o ataque inteiro levaria minutos (o nível 3 com 600.000 iterações), o tempo é estimado:
 * alguns palpites são medidos de verdade, e a conta, palpites × tempo de um palpite, vem escrita
 * para quem lê conferir (RNF-04). O palpite certo é tentado de verdade, para o cofre abrir só com
 * a senha que o abre (RF-08).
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

/**
 * @template T
 * @typedef {import("./palpites.js").Resultado<T> & { conta: string }} Estimativa Um resultado com
 *   o tempo estimado e a conta que o produz, como "237 palpites × 250 ms = 59 s".
 */

// Quantos palpites medir para estimar o tempo de um.
const AMOSTRAS = 3;

/**
 * Escreve a conta que estima um ataque: palpites × tempo de um palpite = tempo total (RNF-04).
 *
 * @param {number} palpites Quantos palpites o ataque inteiro faria.
 * @param {number} porPalpite O tempo medido de um palpite, em milissegundos.
 * @returns {string} A conta, como "237 palpites × 105 ms = 25 s".
 */
export const contaDoAtaque = (palpites, porPalpite) =>
  `${numero(palpites)} palpites × ${numero(porPalpite)}${COLADO}ms = ${formatarTempo(palpites * porPalpite)}`;

/**
 * Mede o tempo médio de um palpite: tenta cada um, em ordem, e divide o tempo total por eles.
 *
 * @param {(palpite: string) => Promise<unknown>} tentar Tenta um palpite.
 * @param {readonly string[]} palpites Os palpites a medir; ao menos um.
 * @param {() => number} [agora] O relógio, em milissegundos.
 * @returns {Promise<number>} O tempo médio de um palpite, em milissegundos.
 */
export const medirPorPalpite = async (tentar, palpites, agora = () => performance.now()) => {
  const inicio = agora();
  for (const palpite of palpites) await tentar(palpite);
  return (agora() - inicio) / palpites.length;
};

/**
 * Estima o tempo do ataque a partir de palpites medidos e confere o palpite certo de verdade.
 *
 * Mede os primeiros palpites da lista e tira a média; o ataque inteiro leva essa média vezes o
 * número de palpites até o certo, ou até o fim da lista, se o certo não está nela ou não abre.
 *
 * @template T
 * @param {(palpite: string) => Promise<T | null>} tentar Tenta um palpite; devolve o conteúdo
 *   do cofre quando ele abre e `null` quando não.
 * @param {readonly string[]} palpites A lista de palpites, na ordem do ataque.
 * @param {string} certo A senha com que o cofre foi trancado.
 * @param {() => number} [agora] O relógio, em milissegundos.
 * @returns {Promise<Estimativa<T>>} O resultado, com `estimado` verdadeiro e a conta.
 */
export const estimarAtaque = async (tentar, palpites, certo, agora = () => performance.now()) => {
  const porPalpite = await medirPorPalpite(tentar, palpites.slice(0, AMOSTRAS), agora);
  const indice = palpites.indexOf(certo);
  const conteudo = indice < 0 ? null : await tentar(certo);
  const abriu = conteudo !== null;
  const feitos = abriu ? indice + 1 : palpites.length;
  const ms = porPalpite * feitos;
  return {
    abriu,
    posicao: abriu ? feitos : null,
    total: palpites.length,
    ms,
    estimado: true,
    conteudo,
    conta: contaDoAtaque(feitos, porPalpite),
  };
};
