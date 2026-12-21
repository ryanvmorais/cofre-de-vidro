/**
 * @file Nível 3: a senha mestra fraca cai numa lista de palpites (spec 002, RF-07, RF-08).
 *
 * Na etapa "Atacar", a pessoa escolhe os finais que o atacante junta às 100 palavras, vê a conta
 * dos palpites e ataca de verdade o cofre da Dora (PBKDF2 com 1.000 iterações e AES-GCM, gerado
 * em Python): sem final, ele resiste; com os números, cai no palpite 237. Na etapa "Trancar", a
 * pessoa escolhe a senha mestra e as iterações, a página tranca um cofre novo com a Web Crypto e
 * o ataca com a lista completa; com 600.000 iterações, o tempo é estimado a partir de palpites
 * medidos, com a conta no status (RNF-04), e a senha que cai é conferida de verdade. A tabela das
 * seis combinações guarda cada resultado.
 *
 * O ataque roda inteiro antes da animação, cedendo a vez ao navegador a cada quadro (RNF-08); a
 * câmera lenta do `nivel.js` só repete os palpites de um ataque que já terminou, girando o aro do
 * disco a cada palpite.
 */

// @ts-check

import { COFRE_DA_DORA } from "../dados/cofres.js";
import { abrirCofre, lerCofre, paraBase64, trancarCofre } from "../logica/cifra.js";
import { atacar, montarPalpites } from "../logica/palpites.js";
import { estimarAtaque, formatarTempo, numero } from "../logica/tempo.js";
import { embaralharPapel, revelarPapel, semMovimento } from "./cofre.js";
import { cameraLenta, elemento, iniciarNivel } from "./nivel.js";

/** @typedef {import("./nivel.js").Sinal} Sinal */
/** @typedef {import("./nivel.js").Fim} Fim */
/** @typedef {import("../logica/cifra.js").Cofre} Cofre */
/** @typedef {import("../logica/cifra.js").Contas} Contas */

/**
 * @typedef {object} Escolha A combinação da etapa "Trancar".
 * @property {string} senha A senha mestra.
 * @property {number} iteracoes As iterações do PBKDF2.
 */

// As três senhas mestras de exemplo e o que o status diz de cada uma depois do ataque.
/** @type {Readonly<Record<string, string>>} */
const SENHAS = Object.freeze({
  girassol123: "Palavra comum com final previsível.",
  "Girassol@123": "A maiúscula e o símbolo só empurraram a senha para o fim da mesma lista.",
  "pincel-nuvem-cesto-novelo-sineta":
    "As cinco palavras foram sorteadas, então não formam um palpite comum.",
});

// As contas do cofre que a pessoa tranca na etapa 2. Todas inventadas.
/** @type {Contas} */
const SUAS_CONTAS = Object.freeze([
  ["Banco Jangada", "voce.exemplo", "Rio&pedra-88"],
  ["Correio Arara", "voce@example.com", "bule.de.louca"],
  ["Loja Caju", "voce.exemplo", "Pano7verde"],
  ["Rede Coreto", "voceexemplo", "som&praca41"],
]);

// O custo alto, cujo ataque inteiro levaria minutos: o tempo dele é estimado (RF-08).
const ITERACOES_ALTAS = 600_000;

// Quantos graus o aro do disco gira a cada palpite.
const GRAUS_POR_PALPITE = 24;

// A lista completa, que o atacante usa contra o cofre trancado na etapa 2.
const COMPLETA = montarPalpites({ numeros: true, anos: true, simbolos: true, maiuscula: true });

// O cofre da Dora em bytes, lido uma vez: cada palpite do ataque o reusa.
const DORA = lerCofre(COFRE_DA_DORA);

/**
 * Espera o próximo quadro do navegador: é como o ataque cede a vez.
 *
 * @returns {Promise<number>} Resolve no quadro seguinte.
 */
const quadro = () => new Promise(requestAnimationFrame);

/**
 * Lê os finais marcados no formulário da etapa "Atacar".
 *
 * @param {Record<string, string>} escolhas As escolhas do formulário: cada caixa marcada aparece.
 * @returns {import("../logica/palpites.js").Lista} A lista de palpites e a conta.
 */
const listaDoAtaque = (escolhas) =>
  montarPalpites({
    numeros: "numeros" in escolhas,
    anos: "anos" in escolhas,
    simbolos: "simbolos" in escolhas,
    maiuscula: "maiuscula" in escolhas,
  });

/**
 * Lê a combinação do formulário da etapa "Trancar".
 *
 * @param {Record<string, string>} escolhas As escolhas do formulário.
 * @returns {Escolha} A senha e as iterações.
 */
const combinacao = (escolhas) => ({
  senha: escolhas.senha ?? "girassol123",
  iteracoes: Number(escolhas.iteracoes ?? 1000),
});

// ---------------------------------------------------------------------------
// A TABELA DAS SEIS COMBINAÇÕES
// ---------------------------------------------------------------------------

/**
 * Escreve o resultado de um ataque na célula da combinação.
 *
 * @param {Escolha} escolha A combinação atacada.
 * @param {boolean} abriu Se o cofre caiu.
 * @param {number} ms O tempo do ataque, medido ou estimado.
 * @returns {void}
 */
const anotar = ({ senha, iteracoes }, abriu, ms) => {
  const botao = document.querySelector(
    `.testar[data-senha="${CSS.escape(senha)}"][data-iteracoes="${iteracoes}"]`,
  );
  const celula = botao?.closest("td");
  if (!celula) return;
  celula.dataset.fim = abriu ? "caiu" : "resistiu";
  const titulo = document.createElement("strong");
  titulo.textContent = abriu ? "Caiu" : "Resistiu";
  // O espaço do começo some na tela, porque o título é bloco, mas separa as palavras no texto
  // que o leitor de tela lê: "Caiu em 2 s", e não "Caiuem 2 s".
  celula.replaceChildren(
    titulo,
    abriu ? ` em ${formatarTempo(ms)}` : ` a ${formatarTempo(ms)} de ataque`,
  );
};

// ---------------------------------------------------------------------------
// O ATAQUE
// ---------------------------------------------------------------------------

/**
 * Escreve o status do fim do ataque.
 *
 * @param {import("../logica/palpites.js").Resultado<Contas> & { conta?: string }} resultado O
 *   resultado do ataque.
 * @param {readonly string[]} palpites A lista atacada.
 * @param {Escolha | null} escolha A combinação da etapa "Trancar"; `null` no cofre da Dora.
 * @param {number} vezes Quantas vezes a câmera lenta foi mais lenta que o ataque; 0 se pulou.
 * @returns {string} O status.
 */
const relatar = (resultado, palpites, escolha, vezes) => {
  const { abriu, posicao, total, ms } = resultado;
  if (!escolha) {
    if (!abriu) {
      return `Nenhum dos ${numero(total)} palpites abriu. O que as pessoas costumam juntar a uma palavra quando o site pede uma senha melhor?`;
    }
    const lenta = vezes > 1 ? ` A repetição foi cerca de ${numero(vezes)} vezes mais lenta.` : "";
    return `A senha mestra era ${palpites[(posicao ?? 1) - 1]}. Caiu no palpite ${numero(posicao ?? 0)}, em ${formatarTempo(ms)} neste aparelho.${lenta} Agora vá à etapa 2 e tranque melhor.`;
  }
  const tempo = resultado.conta
    ? `Pela conta, ${resultado.conta} neste aparelho.`
    : `O ataque levou ${formatarTempo(ms)} neste aparelho.`;
  const fim = abriu
    ? `Caiu no palpite ${numero(posicao ?? 0)}.`
    : `Resistiu aos ${numero(total)} palpites.`;
  return `${fim} ${tempo} ${SENHAS[escolha.senha] ?? ""}`;
};

/**
 * Ataca um cofre com uma lista e repete o ataque em câmera lenta.
 *
 * @param {readonly string[]} palpites A lista de palpites.
 * @param {Escolha | null} escolha A combinação a trancar; `null` para atacar o cofre da Dora.
 * @param {Sinal} sinal O controle do ataque.
 * @returns {Promise<Fim | null>} O fim do ataque, ou `null` se ele deixou de valer.
 */
const rodar = async (palpites, escolha, sinal) => {
  elemento("status").textContent = "Ataque em câmera lenta.";
  /** @type {Cofre} */
  let cofre = DORA;
  let letras = COFRE_DA_DORA.cifrado;
  if (escolha) {
    cofre = await trancarCofre(escolha.senha, escolha.iteracoes, SUAS_CONTAS);
    if (!sinal.vale) return null;
    letras = paraBase64(cofre.cifrado);
    embaralharPapel(letras);
  }
  const tentar = (/** @type {string} */ palpite) => abrirCofre(palpite, cofre);
  const resultado =
    escolha?.iteracoes === ITERACOES_ALTAS
      ? await estimarAtaque(tentar, palpites, escolha.senha)
      : await atacar(tentar, palpites, { ceder: quadro, vale: () => sinal.vale });
  if (!resultado || !sinal.vale) return null;

  const aro = elemento("aro");
  const mostrar = (/** @type {number} */ i) => {
    elemento("palpite").textContent = palpites[i] ?? "";
    elemento("contagem").textContent = `Palpite ${numero(i + 1)} de ${numero(palpites.length)}`;
    aro.style.transform = `rotate(${-i * GRAUS_POR_PALPITE}deg)`;
  };
  const inicio = performance.now();
  const fim = (resultado.posicao ?? palpites.length) - 1;
  await cameraLenta(fim, mostrar, sinal);
  if (!sinal.vale) return null;
  // Quantas vezes a repetição foi mais lenta que o ataque medido; sem sentido se pulou ou estimou.
  const vezes =
    sinal.pular || resultado.estimado ? 0 : Math.round((performance.now() - inicio) / resultado.ms);

  const { abriu, conteudo, ms } = resultado;
  return {
    fase: abriu ? "aberto" : "resistiu",
    visor: abriu ? (palpites[fim] ?? "") : "não abriu",
    status: relatar(resultado, palpites, escolha, vezes),
    depois: () => {
      if (abriu && conteudo) revelarPapel(conteudo, letras);
      if (escolha) anotar(escolha, abriu, ms);
    },
  };
};

// ---------------------------------------------------------------------------
// AS ETAPAS
// ---------------------------------------------------------------------------

/**
 * Põe o visor e o papel em repouso: a senha por descobrir e as letras do cofre da Dora.
 *
 * @returns {void}
 */
const repouso = () => {
  elemento("palpite").textContent = "senha?";
  embaralharPapel(COFRE_DA_DORA.cifrado);
};

const nivel = iniciarNivel({
  atacar: {
    intro:
      "Dora guardou quatro contas aqui. Você copiou o arquivo cifrado e tem uma lista com 100 palavras comuns.",
    botao: "Atacar o cofre",
    deNovo: "Atacar de novo",
    contagem: (escolhas) => listaDoAtaque(escolhas).conta,
    dica: "Na velocidade real, o ataque acaba antes de você ver. Por isso ele passa em câmera lenta.",
    repouso,
    agir: (escolhas, sinal) => rodar(listaDoAtaque(escolhas).palpites, null, sinal),
  },
  trancar: {
    intro: "Agora o cofre é seu. Escolha como trancar, e o atacante testa a lista completa.",
    botao: "Trancar e deixar atacar",
    deNovo: "Atacar de novo",
    contagem: () => COMPLETA.conta,
    dica: "Qual combinação segura o ataque? Os resultados ficam na tabela, mais abaixo.",
    repouso,
    agir: (escolhas, sinal) => rodar(COMPLETA.palpites, combinacao(escolhas), sinal),
  },
});

// Cada "Testar" da tabela escolhe a combinação na etapa 2, sobe ao cofre e ataca.
const trancar = /** @type {HTMLFormElement} */ (elemento("trancar"));
for (const botao of /** @type {NodeListOf<HTMLButtonElement>} */ (
  document.querySelectorAll(".testar")
)) {
  botao.addEventListener("click", () => {
    nivel.irPara("trancar");
    for (const campo of /** @type {HTMLInputElement[]} */ ([...trancar.elements])) {
      if (campo.name === "senha") campo.checked = campo.value === botao.dataset.senha;
      if (campo.name === "iteracoes") campo.checked = campo.value === botao.dataset.iteracoes;
    }
    elemento("acao").focus({ preventScroll: true });
    scrollTo({ top: 0, behavior: semMovimento() ? "auto" : "smooth" });
    void nivel.agir();
  });
}
elemento("placar").hidden = false;
