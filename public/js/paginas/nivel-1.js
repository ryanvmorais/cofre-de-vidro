/**
 * @file Nível 1: os arquivos se leem pelo vidro, e uma busca de verdade acha o que foi escondido
 * (spec 002, RF-05).
 *
 * Na etapa "Atacar", a pessoa escolhe um dos quatro arquivos da Dora e o leva: o cofre abre e o
 * status diz se havia senha nele. Na etapa "Esconder", ela disfarça o arquivo das contas, e a
 * página monta a pilha de arquivos fictícios e roda a busca pelo conteúdo (`esconderijo.js`); o
 * tempo mostrado é o da busca medida neste aparelho (RNF-04). A câmera lenta só mostra o caminho
 * da busca, que já terminou antes dela.
 */

// @ts-check

import { ARQUIVOS, CONTAS_DA_DORA } from "../dados/arquivos.js";
import { buscarSenha, montarPilha, relatarBusca } from "../logica/esconderijo.js";
import { formatarTempo, numero } from "../logica/tempo.js";
import { ANTES_DOS_CAMPOS, escreverPapel } from "./cofre.js";
import { cameraLenta, elemento, iniciarNivel } from "./nivel.js";

/** @typedef {keyof typeof ARQUIVOS} NomeDoArquivo */

/**
 * Lê o arquivo escolhido no formulário da etapa "Atacar".
 *
 * @param {Record<string, string>} escolhas As escolhas do formulário.
 * @returns {NomeDoArquivo} O nome do arquivo, sem `.txt`.
 */
const arquivoEscolhido = (escolhas) => {
  const nome = escolhas.arquivo ?? "";
  return nome in ARQUIVOS ? /** @type {NomeDoArquivo} */ (nome) : "mercado";
};

/**
 * Lê os disfarces marcados no formulário da etapa "Esconder": cada caixa marcada vira `true`.
 *
 * @param {Record<string, string>} escolhas As escolhas do formulário.
 * @returns {import("../logica/esconderijo.js").Escolhas} Os disfarces.
 */
const disfarces = (escolhas) => ({
  nome: "nome" in escolhas,
  pastas: "pastas" in escolhas,
  oculto: "oculto" in escolhas,
  multidao: "multidao" in escolhas,
});

iniciarNivel({
  atacar: {
    intro: "Você copiou uma pasta da Dora. Ela anotou as senhas num dos quatro arquivos.",
    botao: "Levar este arquivo",
    deNovo: "Levar de novo",
    contagem: () => "4 arquivos na pasta",
    dica: "O papel aparece através do vidro. Troque de arquivo e veja se precisa abrir para ler.",
    repouso: (escolhas) => {
      const arquivo = arquivoEscolhido(escolhas);
      elemento("palpite").textContent = `${arquivo}.txt`;
      escreverPapel(
        ARQUIVOS[arquivo],
        ANTES_DOS_CAMPOS[arquivo === "contas" ? "contas" : "outros"],
      );
    },
    agir: async (escolhas) => {
      const arquivo = arquivoEscolhido(escolhas);
      return {
        fase: "aberto",
        visor: `${arquivo}.txt`,
        status:
          arquivo === "contas"
            ? "Quatro senhas num clique. Você não quebrou nada, porque não havia o que quebrar. Agora vá à etapa 2 e tente esconder o arquivo."
            : "Nenhuma senha neste papel. A pasta tem outros três arquivos, e todos se leem pelo vidro.",
      };
    },
  },
  esconder: {
    // As aspas curvas são a tipografia do texto da página, de propósito (e2e/nivel-1.spec.js).
    intro:
      "Agora você está no lugar da Dora. Esconda o arquivo como quiser, e o atacante procura pela palavra “senha”.",
    botao: "Esconder e deixar procurar",
    deNovo: "Procurar de novo",
    contagem: (escolhas) =>
      `${"multidao" in escolhas ? "5.000" : "40"} arquivos fictícios para procurar`,
    dica: "Dá para marcar mais de uma opção. Qual delas segura a busca?",
    repouso: (escolhas) => {
      elemento("palpite").textContent = "nome" in escolhas ? "bolo.txt" : "contas.txt";
      escreverPapel(CONTAS_DA_DORA, ANTES_DOS_CAMPOS.contas);
    },
    agir: async (escolhas, sinal) => {
      const marcados = disfarces(escolhas);
      const arquivos = montarPilha(marcados);
      // A busca roda inteira antes da animação: o tempo medido é só o dela.
      const { posicao, ms } = buscarSenha(arquivos);
      elemento("status").textContent = "Busca em câmera lenta.";
      await cameraLenta(
        posicao,
        (k) => {
          elemento("palpite").textContent = arquivos[k]?.nome ?? "";
          elemento("contagem").textContent =
            `Arquivo ${numero(k + 1)} de ${numero(arquivos.length)}`;
        },
        sinal,
      );
      return {
        fase: "aberto",
        visor: arquivos[posicao]?.nome ?? "",
        status: `Achou no arquivo ${numero(posicao + 1)} de ${numero(arquivos.length)}, em ${formatarTempo(ms)} neste aparelho. ${relatarBusca(marcados)}`,
      };
    },
  },
});
