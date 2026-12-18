/**
 * @file A lista de palpites dos níveis 3 e 4 e os ataques que a percorrem (spec 002, RF-07,
 * RF-09, RNF-08).
 *
 * A lista junta cada palavra de `palavras.js` a cada final escolhido, e a conta que a descreve
 * aparece antes do ataque: palavras × finais × variações (RNF-04). O ataque tenta os palpites na
 * ordem, um a um, até um abrir o cofre ou a lista acabar. A função que tenta um palpite vem de
 * fora (`cifra.js` na página, uma falsa no teste), e o mesmo vale para o relógio e para a cessão
 * de vez: a cada quadro de trabalho, o ataque devolve a vez ao navegador, para a página continuar
 * respondendo (RNF-08), e o tempo dessa pausa fica fora do tempo medido.
 *
 * O nível 4 ataca a mesma lista em velocidade real: cada palpite vai ao Worker do Argon2id, que
 * mede a própria derivação, e "Pular para o fim" para o ataque e estima o resto pela média dos
 * palpites medidos (RF-09).
 */

// @ts-check

import { FINAIS, PALAVRAS } from "./palavras.js";
import { contaDoAtaque, numero } from "./tempo.js";

/**
 * @typedef {object} Escolhas O que o atacante junta a cada palavra.
 * @property {boolean} [numeros] Os finais 1, 123, 12 e 1234.
 * @property {boolean} [anos] Os finais 2024, 2025 e 2026.
 * @property {boolean} [simbolos] Os finais @123 e !.
 * @property {boolean} [maiuscula] Cada palpite também com a inicial maiúscula.
 */

/**
 * @typedef {object} Lista Os palpites e a conta que os descreve.
 * @property {readonly string[]} palpites Os palpites, na ordem em que o ataque os tenta.
 * @property {string} conta A conta, como "100 palavras × (sem final + 4 finais) = 500 palpites".
 */

/**
 * @template T
 * @typedef {object} Resultado O fim de um ataque.
 * @property {boolean} abriu Se algum palpite abriu o cofre.
 * @property {number | null} posicao O número do palpite que abriu, contado de 1; `null` se nenhum.
 * @property {number} total Quantos palpites a lista tem.
 * @property {number} ms O tempo do ataque, em milissegundos.
 * @property {boolean} estimado Se o tempo foi calculado a partir de palpites medidos.
 * @property {T | null} conteudo O que o palpite certo abriu; `null` se nenhum abriu.
 */

/**
 * @typedef {object} Relogio O relógio e a cessão de vez de um ataque.
 * @property {() => number} [agora] O relógio, em milissegundos; na página, `performance.now`.
 * @property {() => Promise<unknown>} [ceder] Devolve a vez ao navegador; na página, espera o
 *   próximo quadro.
 * @property {() => boolean} [vale] Se o ataque ainda vale: quando vira `false`, ele para.
 */

// Quanto trabalho, em milissegundos, cabe entre duas cessões de vez: um quadro a 60 por segundo.
const QUADRO_MS = 16;

/**
 * Monta a lista de palpites e a conta que a descreve.
 *
 * Primeiro todas as palavras sozinhas, depois todas com cada final, na ordem de `FINAIS`; com a
 * inicial maiúscula, a lista inteira se repete com a primeira letra trocada.
 *
 * @param {Escolhas} escolhas Os finais e as variações escolhidos.
 * @returns {Lista} A lista e a conta.
 */
export const montarPalpites = ({ numeros, anos, simbolos, maiuscula }) => {
  const finais = [
    "",
    ...(numeros ? FINAIS.numeros : []),
    ...(anos ? FINAIS.anos : []),
    ...(simbolos ? FINAIS.simbolos : []),
  ];
  const base = finais.flatMap((fim) => PALAVRAS.map((palavra) => palavra + fim));
  const palpites = maiuscula
    ? [...base, ...base.map((palpite) => palpite.charAt(0).toUpperCase() + palpite.slice(1))]
    : base;
  const fatores = [
    `${numero(PALAVRAS.length)} palavras`,
    // O "sem final" conta como uma das terminações, mas não é um dos finais que a pessoa marcou.
    ...(finais.length > 1 ? [`(sem final + ${numero(finais.length - 1)} finais)`] : []),
    ...(maiuscula ? ["2"] : []),
  ];
  return { palpites, conta: `${fatores.join(" × ")} = ${numero(palpites.length)} palpites` };
};

/**
 * Tenta os palpites na ordem até um abrir o cofre ou a lista acabar.
 *
 * @template T
 * @param {(palpite: string) => Promise<T | null>} tentar Tenta um palpite; devolve o conteúdo
 *   do cofre quando ele abre e `null` quando não.
 * @param {readonly string[]} palpites A lista de palpites.
 * @param {Relogio} [relogio] O relógio, a cessão de vez e o sinal de parada.
 * @returns {Promise<Resultado<T> | null>} O resultado, ou `null` se o ataque deixou de valer.
 */
export const atacar = async (
  tentar,
  palpites,
  { agora = () => performance.now(), ceder = async () => {}, vale = () => true } = {},
) => {
  let ms = 0;
  let marco = agora();
  for (const [i, palpite] of palpites.entries()) {
    const conteudo = await tentar(palpite);
    if (conteudo !== null) {
      ms += agora() - marco;
      return { abriu: true, posicao: i + 1, total: palpites.length, ms, estimado: false, conteudo };
    }
    // A pausa para o navegador desenhar não é tempo de ataque: fica fora da conta.
    if (agora() - marco >= QUADRO_MS) {
      ms += agora() - marco;
      await ceder();
      if (!vale()) return null;
      marco = agora();
    }
  }
  ms += agora() - marco;
  return {
    abriu: false,
    posicao: null,
    total: palpites.length,
    ms,
    estimado: false,
    conteudo: null,
  };
};

// ---------------------------------------------------------------------------
// O ATAQUE EM VELOCIDADE REAL DO NÍVEL 4
// ---------------------------------------------------------------------------

/**
 * @template T
 * @typedef {object} Tentativa O que um palpite deu, com o tempo que ele custou.
 * @property {T | null} conteudo O conteúdo do cofre, se o palpite abriu; `null`, se não.
 * @property {number} ms O tempo da derivação do palpite, em milissegundos, medido onde ela roda.
 */

/**
 * @template T
 * @typedef {Resultado<T> & { porPalpite: number, conta?: string }} Medicao O fim de um ataque
 *   em velocidade real: o tempo médio de um palpite e, quando o ataque pulou para o fim, a conta
 *   que estima o total, como "237 palpites × 105 ms = 25 s".
 */

/**
 * @typedef {object} Controle O que a página controla num ataque em velocidade real.
 * @property {string | null} [certo] A senha do cofre, quando a página a conhece: ao pular para o
 *   fim, só ela é tentada de verdade, e o cofre cai só se ela o abrir.
 * @property {() => boolean} [pular] Se a pessoa pediu para pular para o fim.
 * @property {() => boolean} [vale] Se o ataque ainda vale: quando vira `false`, ele para.
 * @property {(indice: number) => void} [antes] Chamado antes de cada palpite, com o índice dele,
 *   para a página mostrá-lo.
 */

// Quantos palpites medir, no mínimo, antes de pular para o fim e estimar o resto.
export const MINIMO_MEDIDO = 5;

/**
 * Tenta os palpites na ordem, um por vez, somando o tempo que cada um custou, até um abrir o cofre,
 * a lista acabar ou a pessoa pular para o fim.
 *
 * O tempo de cada palpite vem da própria tentativa, medido onde a derivação roda (no nível 4, o
 * Worker), e não entre uma chamada e outra. Ao pular, depois de pelo menos `MINIMO_MEDIDO`
 * palpites, o total é estimado pela média dos medidos, com a conta à vista (RNF-04): até a senha
 * do cofre, quando ela está na lista e abre de verdade, ou até o fim da lista.
 *
 * @template T
 * @param {(palpite: string) => Promise<Tentativa<T>>} tentar Tenta um palpite.
 * @param {readonly string[]} palpites A lista de palpites, na ordem do ataque.
 * @param {Controle} [controle] A senha conhecida, o pulo, o sinal de parada e o aviso de cada
 *   palpite.
 * @returns {Promise<Medicao<T> | null>} O resultado, ou `null` se o ataque deixou de valer.
 */
export const atacarEmVelocidadeReal = async (
  tentar,
  palpites,
  { certo = null, pular = () => false, vale = () => true, antes = () => {} } = {},
) => {
  const total = palpites.length;
  let soma = 0;
  let feitos = 0;
  for (const palpite of palpites) {
    if (!vale()) return null;
    if (pular() && feitos >= MINIMO_MEDIDO) break;
    antes(feitos);
    const { conteudo, ms } = await tentar(palpite);
    soma += ms;
    feitos += 1;
    if (conteudo !== null) {
      const porPalpite = soma / feitos;
      return {
        abriu: true,
        posicao: feitos,
        total,
        ms: soma,
        estimado: false,
        conteudo,
        porPalpite,
      };
    }
  }
  if (!vale()) return null;
  const porPalpite = soma / feitos;
  if (feitos === total) {
    return {
      abriu: false,
      posicao: null,
      total,
      ms: soma,
      estimado: false,
      conteudo: null,
      porPalpite,
    };
  }
  // Pulou: a senha conhecida é tentada de verdade, e o tempo vai pela conta.
  const indice = certo === null ? -1 : palpites.indexOf(certo);
  const conteudo = indice < 0 ? null : (await tentar(palpites[indice] ?? "")).conteudo;
  const abriu = conteudo !== null;
  const ate = abriu ? indice + 1 : total;
  return {
    abriu,
    posicao: abriu ? ate : null,
    total,
    ms: porPalpite * ate,
    estimado: true,
    conteudo,
    porPalpite,
    conta: contaDoAtaque(ate, porPalpite),
  };
};
