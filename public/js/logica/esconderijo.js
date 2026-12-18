/**
 * @file Nível 1: a pilha de arquivos onde a senha se esconde e a busca que a acha
 * (spec 002, RF-05).
 *
 * A pessoa esconde o arquivo das contas como quiser: outro nome, dez pastas abaixo, a marca de
 * oculto, ou no meio de 5.000 arquivos. A busca não olha nada disso: ela lê o conteúdo de cada
 * arquivo e para no primeiro que tem a palavra "senha". É a lição do nível: esconder não tranca.
 * Os arquivos ficam só na memória, nada é gravado (RNF-01). O sorteio da posição e o relógio vêm
 * por parâmetro, para os testes fixarem os dois (ADR-9).
 */

// @ts-check

import { ARQUIVOS, CONTAS_DA_DORA } from "../dados/arquivos.js";

/**
 * @typedef {object} Escolhas O que a pessoa marcou para esconder o arquivo das contas.
 * @property {boolean} [nome] Trocar o nome para `bolo.txt`.
 * @property {boolean} [pastas] Guardar dez pastas abaixo.
 * @property {boolean} [oculto] Marcar como oculto.
 * @property {boolean} [multidao] Misturar com 5.000 arquivos.
 */

/**
 * @typedef {object} Arquivo Um arquivo fictício da pilha.
 * @property {string} nome O nome, como `nota-12.txt`.
 * @property {string} pasta O caminho da pasta, vazio na raiz.
 * @property {boolean} oculto Se tem a marca de oculto.
 * @property {string} texto O conteúdo.
 */

// ---------------------------------------------------------------------------
// OS ARQUIVOS
// ---------------------------------------------------------------------------

// O arquivo das contas, uma conta por linha, com a palavra que a busca procura.
const SEGREDO = CONTAS_DA_DORA.map(
  ([servico, usuario, senha]) => `${servico}; usuário: ${usuario}; senha: ${senha}`,
).join("\n");

// O conteúdo dos arquivos comuns: os outros três da pasta, que não têm senha, em rodízio.
const COMUNS = [ARQUIVOS.mercado, ARQUIVOS.bolo, ARQUIVOS.viagem].map((linhas) =>
  linhas.map((linha) => linha.join("; ")).join("\n"),
);

// Dez pastas abaixo da raiz.
export const PASTA_FUNDA =
  "documentos/antigos/2019/diversos/copias/outros/revisar/papelada/casa/receitas";

// O tamanho da pilha sem a multidão e com ela.
export const POUCOS = 40;
export const MULTIDAO = 5000;

// A palavra que a busca procura no conteúdo.
export const PALAVRA = "senha";

// ---------------------------------------------------------------------------
// MONTAR E BUSCAR
// ---------------------------------------------------------------------------

/**
 * Monta a pilha de arquivos fictícios e põe o das contas, disfarçado, entre eles.
 *
 * O das contas cai numa posição sorteada entre 55% e 95% da pilha, longe do começo, para a busca
 * passar por muitos arquivos antes de achá-lo.
 *
 * @param {Escolhas} escolhas Os disfarces marcados.
 * @param {() => number} [sortear=() => Math.random()] Um número em [0, 1) que decide a posição.
 * @returns {Arquivo[]} A pilha, com 40 arquivos, ou 5.000 com a multidão.
 */
export const montarPilha = (escolhas, sortear = () => Math.random()) => {
  const total = escolhas.multidao ? MULTIDAO : POUCOS;
  /** @type {Arquivo[]} */
  const arquivos = Array.from({ length: total - 1 }, (_, k) => ({
    nome: `nota-${k + 1}.txt`,
    pasta: "",
    oculto: false,
    texto: COMUNS[k % COMUNS.length] ?? "",
  }));
  const alvo = {
    nome: escolhas.nome ? "bolo.txt" : "contas.txt",
    pasta: escolhas.pastas ? PASTA_FUNDA : "",
    oculto: Boolean(escolhas.oculto),
    texto: SEGREDO,
  };
  arquivos.splice(Math.floor(total * (0.55 + sortear() * 0.4)), 0, alvo);
  return arquivos;
};

/**
 * Procura a palavra "senha" no conteúdo de cada arquivo, na ordem da pilha, e mede o tempo.
 *
 * Nome, pasta e marca de oculto não entram na busca: ela só lê o texto.
 *
 * @param {readonly Arquivo[]} arquivos A pilha.
 * @param {() => number} [agora=() => performance.now()] O relógio, em milissegundos.
 * @returns {{ posicao: number, ms: number }} O índice do primeiro arquivo com a palavra (ou -1)
 *   e quanto a busca levou.
 */
export const buscarSenha = (arquivos, agora = () => performance.now()) => {
  const inicio = agora();
  const posicao = arquivos.findIndex((arquivo) => arquivo.texto.includes(PALAVRA));
  return { posicao, ms: agora() - inicio };
};

// ---------------------------------------------------------------------------
// O QUE A PÁGINA DIZ
// ---------------------------------------------------------------------------

/**
 * Diz, em português, o que os disfarces marcados fizeram contra a busca.
 *
 * @param {Escolhas} escolhas Os disfarces marcados.
 * @returns {string} A frase do status: que nada foi escondido, ou que a busca passou por eles.
 */
export const relatarBusca = (escolhas) => {
  const feitos = [
    escolhas.nome && "o nome novo",
    escolhas.pastas && "as dez pastas",
    escolhas.oculto && "a marca de oculto",
    escolhas.multidao && "os 5.000 arquivos",
  ].filter((feito) => typeof feito === "string");
  if (feitos.length === 0) return "Você ainda não escondeu nada. Marque uma opção e tente de novo.";
  const lista =
    feitos.length > 1 ? `${feitos.slice(0, -1).join(", ")} e ${feitos.at(-1)}` : feitos[0];
  // "As dez pastas" e "os 5.000 arquivos" são plurais mesmo sozinhos.
  const plural = feitos.length > 1 || escolhas.pastas || escolhas.multidao;
  return `A busca lê o conteúdo, então ${lista} não ${plural ? "seguraram" : "segurou"} nada: esconder não é trancar.`;
};
