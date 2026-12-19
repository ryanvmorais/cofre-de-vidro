/**
 * @file Guia do gerenciador: liga as seis perguntas às fichas, ao visor e ao status (spec 002,
 * RF-12).
 *
 * Cada resposta muda a ficha da pergunta no fundo do cofre e na barra do pé, o visor conta os
 * "sim" e o status diz o que falta; as regras ficam em `perguntas.js`. "Limpar as respostas"
 * volta tudo ao início e leva o foco à primeira pergunta. Quando as fichas saem de vista, a barra
 * presa no pé as repete com o visor: no celular, quando o cofre inteiro some (menos de 40% dele à
 * vista); no desktop, onde o cofre fica ao lado das perguntas, quando uma ficha sai da tela. O
 * `<body>` já nasce com `data-cofre-visivel`, para a barra ficar escondida sem JavaScript.
 */

// @ts-check

import { PERGUNTAS, avaliarRespostas } from "../logica/perguntas.js";

/** @typedef {import("../logica/perguntas.js").Pergunta} Pergunta */
/** @typedef {import("../logica/perguntas.js").Resposta} Resposta */

/**
 * Acha um elemento da página pelo `id`.
 *
 * @param {string} id O `id` do elemento.
 * @returns {HTMLElement} O elemento.
 */
const elemento = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const formulario = /** @type {HTMLFormElement} */ (elemento("pontos"));
const limpar = elemento("limpar");
const status = elemento("status");

// As fichas do cofre e as da barra do pé, cada uma com a pergunta em `data-pergunta`.
const fichas = /** @type {NodeListOf<HTMLElement>} */ (
  document.querySelectorAll(":is(.fichas, .mini) [data-pergunta]")
);

/** @type {readonly Resposta[]} */
const VALIDAS = ["sim", "nao", "naosei"];

/**
 * Lê a resposta marcada em cada pergunta; o que não for uma das três vira sem resposta.
 *
 * @returns {Partial<Record<Pergunta, Resposta>>} As respostas.
 */
const respostasMarcadas = () => {
  const dados = new FormData(formulario);
  return Object.fromEntries(
    PERGUNTAS.map((pergunta) => {
      const valor = /** @type {Resposta} */ (dados.get(pergunta));
      return [pergunta, VALIDAS.includes(valor) ? valor : null];
    }),
  );
};

/**
 * Escreve as respostas marcadas nas fichas, nos dois visores, na contagem e no status.
 *
 * @returns {void}
 */
const atualizar = () => {
  const avaliacao = avaliarRespostas(respostasMarcadas());
  for (const ficha of fichas) {
    ficha.dataset.resposta = avaliacao.fichas[/** @type {Pergunta} */ (ficha.dataset.pergunta)];
  }
  elemento("placar-visor").textContent = avaliacao.visor;
  elemento("mini-visor").textContent = avaliacao.visor;
  elemento("contagem").textContent = avaliacao.contagem;
  limpar.hidden = !avaliacao.respondidas;
  status.textContent = avaliacao.status;
};

formulario.addEventListener("change", atualizar);
formulario.addEventListener("submit", (evento) => evento.preventDefault());
limpar.addEventListener("click", () => {
  formulario.reset();
  atualizar();
  /** @type {HTMLInputElement} */ (formulario.querySelector("input")).focus();
});

// O navegador pode devolver as respostas de uma visita anterior ao voltar à página: a página
// começa sempre do zero, como o cofre. Sem resposta, a contagem diz "0 de 6" e o status convida.
formulario.reset();
atualizar();

// ---------------------------------------------------------------------------
// A BARRA PRESA NO PÉ
// ---------------------------------------------------------------------------

const palco = /** @type {HTMLElement} */ (document.querySelector(".palco"));
const fundo = /** @type {HTMLElement} */ (document.querySelector(".fichas"));
const desktop = matchMedia("(min-width: 900px)");

/**
 * Mede a fração da altura de um elemento que está à vista na tela.
 *
 * Pela caixa desenhada, e não pelo `IntersectionObserver`: as fichas ficam recuadas em 3D no fundo
 * do cofre, e o WebKit calcula a interseção delas menor que a caixa. Com as fichas inteiras à vista,
 * ele responde 0,87, e a barra aparecia com o cofre na tela.
 *
 * @param {HTMLElement} alvo O elemento.
 * @returns {number} De 1, inteiro à vista, a 0 ou menos, fora da tela.
 */
const fracaoAVista = (alvo) => {
  const { top, bottom, height } = alvo.getBoundingClientRect();
  const tela = document.documentElement.clientHeight;
  return (Math.min(bottom, tela) - Math.max(top, 0)) / height;
};

/**
 * Marca no `<body>` se o cofre está à vista; a folha esconde a barra enquanto está. No celular conta
 * o cofre inteiro, que fica acima das perguntas; no desktop, as fichas.
 *
 * @returns {void}
 */
const marcar = () => {
  const aVista = desktop.matches ? fracaoAVista(fundo) >= 0.98 : fracaoAVista(palco) >= 0.4;
  document.body.toggleAttribute("data-cofre-visivel", aVista);
};

marcar();
addEventListener("scroll", marcar, { passive: true });
addEventListener("resize", marcar);
