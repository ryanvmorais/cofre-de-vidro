/**
 * @file O padrão dos níveis: etapas, escolhas, botão de ação, visor e status (spec 002, RF-02).
 *
 * Cada nível tem duas etapas (atacar, depois proteger ou esconder), cada uma com o seu formulário
 * de escolhas. Um botão só dispara a etapa atual; durante o ataque, ele vira "Pular para o fim".
 * O resultado vai para o visor do cofre, para a contagem e para a região de status, que o leitor
 * de tela anuncia (RNF-05). Abaixo de 900 px, o botão leva a página até o cofre.
 *
 * Sem JavaScript, o HTML já mostra a primeira etapa, o papel e o botão desabilitado, com o aviso
 * do `<noscript>` no status (RF-02); este módulo habilita o botão quando carrega. Com
 * `prefers-reduced-motion`, a câmera lenta é pulada desde o começo (RNF-05).
 */

// @ts-check

import { mudarFase, semMovimento } from "./cofre.js";

/** @typedef {import("./cofre.js").Fase} Fase */

/**
 * @typedef {object} Sinal O controle de um ataque em andamento.
 * @property {boolean} vale Se o ataque ainda vale: vira `false` quando a pessoa muda de escolha.
 * @property {boolean} pular Se a câmera lenta deve ir direto ao fim.
 */

/**
 * @typedef {object} Relogio O tempo da câmera lenta.
 * @property {() => number} [agora] O relógio, em milissegundos.
 * @property {() => Promise<unknown>} [quadro] Espera o próximo quadro.
 * @property {(ms: number) => Promise<void>} [pausar] Espera um tempo, em milissegundos.
 */

/**
 * @typedef {object} Fim O resultado de um ataque, que a página mostra.
 * @property {Fase} fase A fase em que o cofre fica.
 * @property {string} visor O texto do visor.
 * @property {string} status O texto da região de status.
 * @property {string} [contagem] O texto da contagem, quando muda.
 * @property {() => void} [depois] O que fazer depois de mostrar o resultado, como revelar o papel.
 */

/**
 * @typedef {object} Lado Uma etapa do nível.
 * @property {string} intro O parágrafo que apresenta a etapa.
 * @property {string} botao O texto do botão antes do ataque.
 * @property {string} deNovo O texto do botão depois do ataque.
 * @property {(escolhas: Record<string, string>) => string} contagem A contagem em repouso.
 * @property {string} dica O status em repouso.
 * @property {(escolhas: Record<string, string>) => void} repouso Põe visor e papel em repouso.
 * @property {boolean} [velocidadeReal] Se a etapa ataca em velocidade real, sem câmera lenta: o
 *   movimento reduzido não a pula, e só o botão leva ao fim (RNF-05).
 * @property {(escolhas: Record<string, string>, sinal: Sinal) => Promise<Fim | null>} agir
 *   Roda o ataque; devolve `null` quando foi interrompido.
 */

// ---------------------------------------------------------------------------
// AJUDANTES
// ---------------------------------------------------------------------------

/**
 * Acha um elemento da página pelo `id`.
 *
 * @param {string} id O `id`.
 * @returns {HTMLElement} O elemento; a página do nível sempre o tem.
 */
export const elemento = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

/**
 * Espera um tempo.
 *
 * @param {number} ms Quanto esperar, em milissegundos.
 * @returns {Promise<void>} Resolve depois do tempo.
 */
export const esperar = (ms) =>
  new Promise((pronto) => {
    setTimeout(pronto, ms);
  });

/**
 * Espera o próximo quadro do navegador.
 *
 * @returns {Promise<number>} Resolve no quadro seguinte.
 */
const proximoQuadro = () => new Promise(requestAnimationFrame);

// A pausa de cada passo devagar da câmera lenta, quantos passos do meio ela mostra, no máximo, e
// quanto dura cada um: um quadro a 60 por segundo.
const PASSO_DEVAGAR_MS = 230;
const PASSOS_DO_MEIO = 210;
const PASSO_DO_MEIO_MS = 1000 / 60;

// ---------------------------------------------------------------------------
// A CÂMERA LENTA
// ---------------------------------------------------------------------------

/**
 * Mostra os passos de 0 a `fim` em câmera lenta: os primeiros e os últimos devagar, um a um, e o
 * meio em saltos, em até 3,5 s.
 *
 * O meio avança pelo relógio, e não um salto por quadro: num navegador que desenha devagar, a
 * câmera mostra menos passos, e não dura mais.
 *
 * Para quando o sinal pede para pular ou deixa de valer; se ainda vale, mostra o último passo.
 *
 * @param {number} fim O último passo.
 * @param {(passo: number) => void} mostrar Mostra um passo na página.
 * @param {Sinal} sinal O controle do ataque.
 * @param {Relogio} [relogio={}] O relógio; nos testes, um falso.
 * @returns {Promise<void>} Resolve quando a câmera chega ao fim ou é interrompida.
 */
export const cameraLenta = async (
  fim,
  mostrar,
  sinal,
  { agora = () => performance.now(), quadro = proximoQuadro, pausar = esperar } = {},
) => {
  const salto = Math.max(1, Math.ceil((fim - 12) / PASSOS_DO_MEIO));
  let i = 0;
  let inicioDoMeio = 0;
  while (i <= fim && !sinal.pular && sinal.vale) {
    mostrar(i);
    if (i < 8 || i >= fim - 4) {
      await pausar(PASSO_DEVAGAR_MS);
      i += 1;
      if (i === 8) inicioDoMeio = agora();
    } else {
      await quadro();
      const saltos = Math.round((agora() - inicioDoMeio) / PASSO_DO_MEIO_MS);
      i = Math.min(8 + saltos * salto, fim - 4);
    }
  }
  if (sinal.vale) mostrar(fim);
};

// ---------------------------------------------------------------------------
// AS ETAPAS E O BOTÃO
// ---------------------------------------------------------------------------

/**
 * Uma falha do ataque com explicação própria: a mensagem dela vai ao status, no lugar de `ERRO`.
 */
export class FalhaExplicada extends Error {}

// Quanto o status fica vazio entre um erro e a nova tentativa, em milissegundos. Um erro igual que
// voltasse no mesmo instante não mudaria o texto, e o leitor de tela não o anunciaria de novo.
const PAUSA_DEPOIS_DO_ERRO_MS = 150;

// O que o status diz quando o navegador não roda a criptografia da página (RF-03).
const ERRO =
  "O ataque não rodou: este navegador não oferece a criptografia que a página usa. Abra a página num navegador atualizado.";

/**
 * Prepara um texto para a página sem deixar o "AES-GCM" se partir no hífen, como no texto corrido.
 *
 * @param {string} texto O texto.
 * @returns {(string | HTMLElement)[]} Os pedaços, na ordem, com cada "AES-GCM" num `<span>` da
 *   classe `inteira`.
 */
const semPartir = (texto) =>
  texto.split(/(AES-GCM)/).map((parte) => {
    if (parte !== "AES-GCM") return parte;
    const palavra = document.createElement("span");
    palavra.className = "inteira";
    palavra.textContent = parte;
    return palavra;
  });

/**
 * @typedef {object} Controle O que a página do nível pode pedir de fora do botão de ação.
 * @property {(nome: string) => void} irPara Mostra uma etapa, em repouso.
 * @property {() => Promise<void>} agir Dispara o ataque da etapa atual, com as escolhas do
 *   formulário dela; um ataque em andamento deixa de valer.
 * @property {() => void} repouso Põe a etapa atual em repouso, como quando uma escolha muda: para
 *   os controles que não são campos do formulário, como os bytes do nível 4.
 */

/**
 * Liga as etapas, os formulários, o botão de ação, o visor e o status de um nível.
 *
 * Cada nome de `lados` é o `value` de um botão de `.etapas` e o `id` do formulário da etapa. A
 * primeira etapa é a que abre.
 *
 * @param {Record<string, Lado>} lados As etapas do nível, na ordem.
 * @returns {Controle} Como trocar de etapa e disparar o ataque, para os botões da página que não
 *   são o de ação, como os da tabela do nível 3.
 */
export const iniciarNivel = (lados) => {
  const botoes = /** @type {HTMLButtonElement[]} */ ([
    ...document.querySelectorAll(".etapas button"),
  ]);
  const acao = /** @type {HTMLButtonElement} */ (elemento("acao"));
  const nomes = Object.keys(lados);
  let lado = nomes[0] ?? "";
  /** @type {Sinal | null} */
  let sinal = null;

  const atual = () => /** @type {Lado} */ (lados[lado]);
  const formulario = (/** @type {string} */ nome) =>
    /** @type {HTMLFormElement} */ (elemento(nome));
  const escolhas = () =>
    /** @type {Record<string, string>} */ (Object.fromEntries(new FormData(formulario(lado))));
  const fase = (/** @type {Fase} */ nome, /** @type {string} */ textoDoBotao) => {
    mudarFase(nome);
    acao.textContent = textoDoBotao;
  };

  // Volta ao repouso: invalida o ataque em andamento e mostra a etapa como antes de agir.
  const repouso = () => {
    if (sinal) sinal.vale = false;
    sinal = null;
    fase("fechado", atual().botao);
    elemento("contagem").textContent = atual().contagem(escolhas());
    elemento("status").textContent = atual().dica;
    atual().repouso(escolhas());
  };

  const irPara = (/** @type {string} */ nome) => {
    lado = nome;
    for (const botao of botoes) botao.ariaPressed = String(botao.value === nome);
    for (const outro of nomes) formulario(outro).hidden = outro !== nome;
    elemento("intro").textContent = atual().intro;
    repouso();
  };

  const falhar = (/** @type {unknown} */ erro) => {
    fase("erro", "Tentar de novo");
    elemento("status").textContent = erro instanceof FalhaExplicada ? erro.message : ERRO;
  };

  const agir = async () => {
    const depoisDeErro = document.body.dataset.fase === "erro";
    repouso();
    // Com movimento reduzido, a câmera lenta é pulada; o ataque em velocidade real, não.
    const meu = (sinal = { vale: true, pular: semMovimento() && !atual().velocidadeReal });
    fase("atacando", "Pular para o fim");
    if (depoisDeErro) {
      elemento("status").textContent = "";
      await esperar(PAUSA_DEPOIS_DO_ERRO_MS);
      if (!meu.vale) return;
      elemento("status").textContent = atual().dica;
    }
    try {
      const fim = await atual().agir(escolhas(), meu);
      if (!meu.vale || !fim) return;
      fase(fim.fase, atual().deNovo);
      elemento("palpite").textContent = fim.visor;
      if (fim.contagem) elemento("contagem").textContent = fim.contagem;
      elemento("status").replaceChildren(...semPartir(fim.status));
      fim.depois?.();
      sinal = null;
    } catch (erro) {
      if (meu.vale) {
        sinal = null;
        falhar(erro);
      }
    }
  };

  acao.addEventListener("click", () => {
    // Durante o ataque, o mesmo botão pula para o fim.
    if (sinal) {
      sinal.pular = true;
      return;
    }
    // No celular, o cofre fica acima das escolhas: a página sobe até ele para mostrar o ataque.
    if (innerWidth < 900) {
      document
        .querySelector(".palco")
        ?.scrollIntoView({ behavior: semMovimento() ? "auto" : "smooth" });
    }
    void agir();
  });
  for (const botao of botoes) botao.addEventListener("click", () => irPara(botao.value));
  for (const nome of nomes) {
    const form = formulario(nome);
    form.addEventListener("change", repouso);
    form.addEventListener("submit", (evento) => evento.preventDefault());
    // O navegador restaura as escolhas ao voltar pelo histórico; a página sempre abre do começo.
    form.reset();
  }
  acao.disabled = false;
  irPara(lado);
  return { irPara, agir, repouso };
};
