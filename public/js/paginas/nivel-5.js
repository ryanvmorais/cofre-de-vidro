/**
 * @file Nível 5: o cofre está intacto, e as senhas vazam mesmo assim (spec 002, RF-11).
 *
 * É uma encenação: nada aqui roda um vírus nem abre uma página de verdade, e o texto da página
 * diz isso. Na etapa "Atacar", a pessoa escolhe um dos três problemas e vê o resultado: o vírus
 * copia as contas que a Dora viu ao abrir o cofre, a página falsa leva a senha do banco, e a senha
 * mestra esquecida deixa o cofre fechado para ela também. Na etapa "Proteger", ela escolhe o que
 * muda em volta do cofre e repete os três; as regras ficam em `protecoes.js`, e a página escreve
 * o resultado na tabela, no visor e no status.
 */

// @ts-check

import { COFRE_ARGON2ID_DA_DORA } from "../dados/cofres.js";
import { CONTAS_DA_DORA } from "../dados/arquivos.js";
import { PROBLEMAS, PROTECOES, avaliarProtecoes } from "../logica/protecoes.js";
import { embaralharPapel, escreverPapel, revelarPapel } from "./cofre.js";
import { elemento, esperar, iniciarNivel } from "./nivel.js";

/** @typedef {import("./nivel.js").Fim} Fim */
/** @typedef {import("./nivel.js").Sinal} Sinal */
/** @typedef {import("../logica/protecoes.js").Problema} Problema */

// O papel embaralha com as letras do cofre Argon2id da Dora, o mesmo do nível 4.
const LETRAS = COFRE_ARGON2ID_DA_DORA.cifrado;

// Quanto cada passo da encenação fica na tela antes do resultado, em milissegundos.
const PAUSA_MS = 1100;
const PAUSA_DA_LEMBRANCA_MS = 700;

// O que a Dora tenta lembrar da senha mestra, e quantos graus o aro gira por letra de cada uma.
const LEMBRANCAS = ["era com rede?", "ou janela?", "cinco palavras"];
const GRAUS_POR_LETRA = 24;

/**
 * Mostra o papel que escapa do cofre, com as contas que vazaram.
 *
 * @param {readonly (readonly string[])[]} linhas As contas que vazaram.
 * @returns {void}
 */
const vazar = (linhas) => {
  // Sem o que separa os campos: este papel é desenho (aria-hidden), e o leitor não o lê.
  escreverPapel(linhas, [], "vazada");
  document.body.dataset.vazou = "";
};

/**
 * Põe o visor e o papel em repouso: o cofre fechado, com o papel embaralhado e nada vazado.
 *
 * @returns {void}
 */
const repouso = () => {
  delete document.body.dataset.vazou;
  elemento("palpite").textContent = "senha?";
  embaralharPapel(LETRAS);
};

// ---------------------------------------------------------------------------
// OS TRÊS PROBLEMAS
// ---------------------------------------------------------------------------

/** @type {Readonly<Record<Problema, (sinal: Sinal) => Promise<Fim>>>} */
const PROBLEMA = Object.freeze({
  // A Dora abre o cofre com a senha certa, e o vírus copia o que ela vê.
  virus: async (sinal) => {
    elemento("palpite").textContent = "senha certa";
    elemento("status").textContent = "A Dora digita a senha mestra e abre o cofre.";
    if (!sinal.pular) await esperar(PAUSA_MS);
    return {
      fase: "aberto",
      visor: "aberto",
      depois: () => revelarPapel(CONTAS_DA_DORA, LETRAS, () => vazar(CONTAS_DA_DORA)),
      status:
        "A Dora abriu com a senha certa, e o vírus copiou o que ela viu. A cifra não foi quebrada: o programa estava no computador dela, do lado de dentro.",
    };
  },
  // O cofre nem abre: a própria Dora digita a senha do banco na página falsa.
  phishing: async (sinal) => {
    elemento("palpite").textContent = "fechado";
    elemento("status").textContent = "A Dora recebe um link e cai numa página igual à do banco.";
    if (!sinal.pular) await esperar(PAUSA_MS);
    return {
      fase: "fechado",
      visor: "fechado",
      depois: () => vazar(CONTAS_DA_DORA.slice(0, 1)),
      status:
        "A Dora digitou a senha do banco na página falsa. O cofre nem foi aberto: ela mesma entregou essa conta. As outras três continuam guardadas.",
    };
  },
  // A Dora tenta lembrar a senha, e o aro gira a cada tentativa; o cofre resiste a ela também.
  esquecida: async (sinal) => {
    elemento("status").textContent = "A Dora tenta lembrar a senha mestra.";
    const aro = elemento("aro");
    for (const lembranca of LEMBRANCAS) {
      if (sinal.pular || !sinal.vale) break;
      elemento("palpite").textContent = lembranca;
      aro.style.transform = `rotate(${-lembranca.length * GRAUS_POR_LETRA}deg)`;
      await esperar(PAUSA_DA_LEMBRANCA_MS);
    }
    return {
      fase: "resistiu",
      visor: "não abriu",
      status:
        "A tranca que barra o atacante barra a Dora também. Só ela tinha a senha, e por isso ninguém consegue recuperar as contas.",
    };
  },
});

/**
 * Lê o problema escolhido no formulário da etapa "Atacar".
 *
 * @param {Record<string, string>} escolhas As escolhas do formulário.
 * @returns {Problema} O problema.
 */
const problemaEscolhido = (escolhas) => {
  const caso = /** @type {Problema} */ (escolhas.caso);
  return PROBLEMAS.includes(caso) ? caso : "virus";
};

// ---------------------------------------------------------------------------
// AS PROTEÇÕES
// ---------------------------------------------------------------------------

/**
 * Lê as proteções marcadas no formulário da etapa "Proteger": cada caixa marcada vira `true`.
 *
 * @param {Record<string, string>} escolhas As escolhas do formulário.
 * @returns {import("../logica/protecoes.js").Protecoes} As proteções.
 */
const protecoesEscolhidas = (escolhas) =>
  Object.fromEntries(PROTECOES.map((nome) => [nome, nome in escolhas]));

/**
 * Repete os três problemas com as proteções escolhidas e escreve o resultado na tabela.
 *
 * @param {Record<string, string>} escolhas As escolhas do formulário.
 * @returns {Promise<Fim>} O visor com os resolvidos e o status.
 */
const proteger = async (escolhas) => {
  const { efeitos, resolvidos, status } = avaliarProtecoes(protecoesEscolhidas(escolhas));
  for (const problema of PROBLEMAS) {
    const { fim, rotulo, texto } = efeitos[problema];
    const celula = /** @type {HTMLElement} */ (document.querySelector(`[data-caso="${problema}"]`));
    const destaque = document.createElement("strong");
    destaque.textContent = rotulo;
    celula.dataset.fim = fim;
    celula.replaceChildren(destaque, texto);
  }
  return { fase: "fechado", visor: `${resolvidos} de 3`, status };
};

iniciarNivel({
  atacar: {
    intro:
      "O cofre da Dora é o do nível 4, agora com uma senha forte. Este nível é uma encenação: nenhum vírus roda aqui.",
    botao: "Ver o que acontece",
    deNovo: "Ver de novo",
    contagem: () => "Três problemas, o mesmo cofre",
    dica: "Em qual deles a criptografia falha?",
    repouso,
    agir: async (escolhas, sinal) => PROBLEMA[problemaEscolhido(escolhas)](sinal),
  },
  proteger: {
    intro: "O cofre fica como está. Escolha o que muda em volta dele e repita os três problemas.",
    botao: "Repetir os três problemas",
    deNovo: "Repetir de novo",
    contagem: (escolhas) => {
      const marcadas = Object.keys(escolhas).length;
      return marcadas ? `${marcadas} de 5 proteções` : "Nenhuma proteção escolhida";
    },
    dica: "Uma delas não muda nenhum dos três. Qual?",
    repouso,
    agir: proteger,
  },
});
