/**
 * @file Nível 2: o Base64 parece uma tranca e é um adesivo, e nenhum disfarce pede senha
 * (spec 002, RF-06).
 *
 * Na etapa "Atacar", testar senhas não leva a nada, porque o Base64 não tem chave; desfazer abre o
 * cofre, e o status mostra o tempo médio de uma decodificação medida neste aparelho (RNF-04). Na
 * etapa "Disfarçar", a pessoa escolhe o disfarce, e o atacante, sem saber qual foi, combina as
 * ferramentas que conhece até o texto ficar legível (`disfarce.js`); a animação só mostra os passos
 * de um ataque que já terminou. A seção "Como três letras viram quatro" mostra os mesmos 24 bits
 * cortados de 8 em 8 e de 6 em 6.
 */

// @ts-check

import { CONTAS_DA_DORA, TEXTO_DAS_CONTAS } from "../dados/arquivos.js";
import {
  DISFARCES,
  REPETICOES,
  codificarBase64,
  cortarBits,
  desfazer,
  medirBase64,
} from "../logica/disfarce.js";
import { formatarTempo, numero } from "../logica/tempo.js";
import { embaralharPapel, revelarPapel } from "./cofre.js";
import { elemento, esperar, iniciarNivel } from "./nivel.js";

/** @typedef {import("../logica/disfarce.js").NomeDoDisfarce} NomeDoDisfarce */
/** @typedef {import("../logica/disfarce.js").Pedaco} Pedaco */

// O cofre da etapa "Atacar": o arquivo das contas em Base64.
const GUARDADO = codificarBase64(TEXTO_DAS_CONTAS);

// Quanto cada passo do atacante fica no visor.
const PASSO_DO_ATACANTE_MS = 700;

/**
 * Lê o disfarce escolhido no formulário da etapa "Disfarçar".
 *
 * @param {Record<string, string>} escolhas As escolhas do formulário.
 * @returns {NomeDoDisfarce} O disfarce.
 */
const disfarceEscolhido = (escolhas) => {
  const nome = escolhas.disfarce ?? "";
  return nome in DISFARCES ? /** @type {NomeDoDisfarce} */ (nome) : "b64";
};

/**
 * Escreve um passo do atacante como o visor o mostra.
 *
 * @param {string} passo O nome da ferramenta, como "Base64".
 * @returns {string} O texto do visor, como "base64" ou "invertendo".
 */
const noVisor = (passo) => (passo === "de trás para a frente" ? "invertendo" : passo.toLowerCase());

iniciarNivel({
  atacar: {
    intro: "Dora guardou o arquivo em Base64, e de fora não dá para ler nada. Como você abriria?",
    botao: "Abrir o cofre",
    deNovo: "Abrir de novo",
    contagem: () => `${numero(GUARDADO.length)} letras embaralhadas`,
    dica: "Repare na tranca antes de escolher.",
    repouso: () => {
      elemento("palpite").textContent = "base64";
      embaralharPapel(GUARDADO);
    },
    agir: async (escolhas) => {
      if (escolhas.modo === "senhas") {
        return {
          fase: "resistiu",
          visor: "sem chave",
          status:
            "Não há senha para testar. A tranca é um desenho: o Base64 não usa chave nenhuma. Tente só desfazer.",
        };
      }
      const ms = medirBase64(GUARDADO);
      return {
        fase: "aberto",
        visor: "aberto",
        depois: () => revelarPapel(CONTAS_DA_DORA, GUARDADO),
        status: `Voltou ao normal em ${formatarTempo(ms)}, na média de ${numero(REPETICOES)} repetições neste aparelho. Nenhuma senha foi pedida. Agora vá à etapa 2 e tente outro disfarce.`,
      };
    },
  },
  disfarcar: {
    intro:
      "Agora o arquivo é seu. Escolha o disfarce, e o atacante tenta desfazer sem saber qual foi.",
    botao: "Disfarçar e deixar atacar",
    deNovo: "Atacar de novo",
    contagem: (escolhas) =>
      `${numero(DISFARCES[disfarceEscolhido(escolhas)](TEXTO_DAS_CONTAS).length)} letras embaralhadas`,
    dica: "O atacante tem três ferramentas prontas e pode combinar mais de uma.",
    repouso: (escolhas) => {
      elemento("palpite").textContent = "disfarçado";
      embaralharPapel(DISFARCES[disfarceEscolhido(escolhas)](TEXTO_DAS_CONTAS));
    },
    agir: async (escolhas, sinal) => {
      const texto = DISFARCES[disfarceEscolhido(escolhas)](TEXTO_DAS_CONTAS);
      // O ataque roda inteiro antes da animação: o tempo medido é só o dele.
      const { passos, tentativas, ms } = desfazer(texto);
      elemento("status").textContent = "O atacante está testando as ferramentas.";
      for (const passo of passos) {
        if (sinal.pular || !sinal.vale) break;
        elemento("palpite").textContent = noVisor(passo);
        await esperar(PASSO_DO_ATACANTE_MS);
      }
      return {
        fase: "aberto",
        visor: "aberto",
        depois: () => revelarPapel(CONTAS_DA_DORA, texto),
        contagem: `${numero(tentativas)} ${tentativas > 1 ? "tentativas" : "tentativa"}`,
        status: `Desfeito em ${formatarTempo(ms)} neste aparelho: ${passos.join(", depois ")}. O disfarce muda a aparência, mas não pede nada que só a Dora saiba.`,
      };
    },
  },
});

// ---------------------------------------------------------------------------
// TRÊS LETRAS VIRAM QUATRO
// ---------------------------------------------------------------------------

/**
 * Monta uma fileira de letras, cada uma com os seus bits; a cor do bit diz de que letra da
 * palavra ele veio (`data-letra`, no `cofres.css`).
 *
 * @param {"tres" | "quatro"} classe A fileira: a palavra ou o Base64.
 * @param {Pedaco[]} pedacos As letras com os bits.
 * @returns {HTMLDivElement} A fileira, escondida do leitor de tela: o resumo diz o mesmo.
 */
const fileira = (classe, pedacos) => {
  const linha = document.createElement("div");
  linha.className = `fileira ${classe}`;
  linha.ariaHidden = "true";
  linha.append(
    ...pedacos.map(({ letra, bits }) => {
      const coluna = document.createElement("div");
      const titulo = document.createElement("strong");
      titulo.textContent = letra;
      coluna.append(
        titulo,
        ...bits.map(({ valor, origem }) => {
          const bit = document.createElement("i");
          bit.textContent = valor;
          bit.dataset.letra = String(origem);
          return bit;
        }),
      );
      return coluna;
    }),
  );
  return linha;
};

// Os botões das palavras de exemplo; o HTML já traz os bits de "Sol", o primeiro deles.
const palavras = /** @type {HTMLButtonElement[]} */ ([
  ...document.querySelectorAll(".escolher button"),
]);

/**
 * Mostra os bits de uma palavra e o resumo, e marca o botão dela.
 *
 * @param {string} palavra Uma das palavras de exemplo.
 * @returns {void}
 */
const mostrarBits = (palavra) => {
  const { tres, quatro, saida } = cortarBits(palavra);
  elemento("bits").replaceChildren(fileira("tres", tres), fileira("quatro", quatro));
  elemento("resumo").textContent =
    `${palavra} vira ${saida}. São os mesmos 24 bits, na mesma ordem: só mudou onde cortar.`;
  for (const botao of palavras) botao.ariaPressed = String(botao.value === palavra);
};

for (const botao of palavras) botao.addEventListener("click", () => mostrarBits(botao.value));
