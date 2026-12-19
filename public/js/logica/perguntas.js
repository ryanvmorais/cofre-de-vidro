/**
 * @file Guia do gerenciador: as fichas, a contagem dos "sim" e o texto do status (spec 002,
 * RF-12).
 *
 * A pessoa pensa no gerenciador que quer usar e responde a seis perguntas com "Sim", "Não" ou
 * "Não sei". Cada resposta muda a ficha da pergunta no fundo do cofre, o visor conta os "sim" de
 * 6, e o status junta o que falta: os pontos com "não", o que descobrir nos com "não sei" e as
 * perguntas sem resposta. Com os seis "sim", ele aponta os passos para mudar sem perder nada.
 */

// @ts-check

/** @typedef {"auditoria" | "zero" | "endereco" | "duas" | "recuperar" | "exportar"} Pergunta */

/** @typedef {"sim" | "nao" | "naosei" | null} Resposta */

/** @typedef {Readonly<Partial<Record<Pergunta, Resposta>>>} Respostas */

/**
 * @typedef {object} Avaliacao O que a página mostra com as respostas dadas.
 * @property {Readonly<Record<Pergunta, "sim" | "nao" | "naosei" | "vazio">>} fichas Como cada
 *   ficha fica: verde no sim, rachada no não, cinza no não sei, vazia sem resposta.
 * @property {number} sins Quantas respostas são "sim".
 * @property {number} respondidas Quantas perguntas têm resposta.
 * @property {string} visor O que o visor do cofre mostra: "?" sem resposta, "N de 6" com alguma.
 * @property {string} contagem A linha da contagem, como "2 de 6 respondidas".
 * @property {string} status O que a região de status diz.
 */

// As seis perguntas, na ordem do formulário, e como cada uma entra no texto do status: a pergunta
// da página, sem o ponto de interrogação e com a primeira letra minúscula.
/** @type {Readonly<Record<Pergunta, string>>} */
const PONTOS = Object.freeze({
  auditoria: "passou por auditoria de fora",
  zero: "nem a empresa consegue ler o seu cofre",
  endereco: "só preenche no endereço certo",
  duas: "aceita verificação em duas etapas",
  recuperar: "tem um plano para a senha mestra esquecida",
  exportar: "deixa exportar tudo",
});

// O status sem nenhuma resposta: ao abrir a página e depois de "Limpar as respostas". Sem
// JavaScript, o <noscript> da página troca a segunda frase pelo aviso de que a conta não aparece.
export const STATUS_INICIAL = "Responda às seis perguntas. O visor do cofre conta os sins.";

/** @type {readonly Pergunta[]} */
export const PERGUNTAS = Object.freeze(/** @type {Pergunta[]} */ (Object.keys(PONTOS)));

/**
 * Junta os itens numa lista em português: "a", "a e b", "a, b e c". Nenhum ponto tem vírgula
 * dentro, então a vírgula basta para separá-los.
 *
 * @param {readonly string[]} itens Os itens, ao menos um.
 * @returns {string} A lista.
 */
const lista = (itens) =>
  itens.length > 1 ? `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}` : (itens[0] ?? "");

/**
 * Diz o que a página mostra com as respostas dadas: cada ficha, o visor, a contagem e o status.
 *
 * O status junta, nesta ordem, os pontos com "não" (vale procurar outro gerenciador), os com "não
 * sei" (o que descobrir antes de decidir) e quantas perguntas faltam. Com os seis "sim", diz que o
 * gerenciador passa em todos e aponta os passos para mudar; sem nenhuma resposta, volta ao convite
 * do início.
 *
 * @param {Respostas} respostas A resposta de cada pergunta; sem chave ou `null` é sem resposta.
 * @returns {Avaliacao} As fichas, a contagem e o status.
 */
export const avaliarRespostas = (respostas) => {
  const com = (/** @type {Resposta} */ valor) =>
    PERGUNTAS.filter((pergunta) => respostas[pergunta] === valor).map((p) => PONTOS[p]);
  const [sins, naos, duvidas] = [com("sim"), com("nao"), com("naosei")];
  const respondidas = sins.length + naos.length + duvidas.length;
  const fichas = /** @type {Avaliacao["fichas"]} */ (
    Object.fromEntries(PERGUNTAS.map((p) => [p, respostas[p] ?? "vazio"]))
  );

  const partes = [];
  if (!respondidas) partes.push(STATUS_INICIAL);
  if (naos.length) {
    const falta = naos.length > 1 ? `Faltam ${naos.length} pontos` : "Falta 1 ponto";
    partes.push(`${falta}: ${lista(naos)}. Vale procurar outro gerenciador.`);
  }
  if (duvidas.length) {
    partes.push(`Antes de decidir, descubra: ${lista(duvidas)}. A seção abaixo diz onde procurar.`);
  }
  const semResposta = PERGUNTAS.length - respondidas;
  if (sins.length === PERGUNTAS.length) {
    partes.push("Passa nos seis pontos. Agora siga os passos abaixo para mudar sem perder nada.");
  } else if (semResposta && respondidas) {
    partes.push(semResposta > 1 ? `Faltam ${semResposta} perguntas.` : "Falta 1 pergunta.");
  }

  return {
    fichas,
    sins: sins.length,
    respondidas,
    visor: respondidas ? `${sins.length} de 6` : "?",
    contagem: `${respondidas} de 6 respondidas`,
    status: partes.join(" "),
  };
};
