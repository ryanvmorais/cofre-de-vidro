/**
 * @file Nível 5: o que cada proteção faz a cada problema que a criptografia não resolve
 * (spec 002, RF-11).
 *
 * O cofre da Dora é o forte do nível 4, e mesmo assim as senhas vazam de três jeitos: um vírus no
 * computador copia o que ela vê, uma página falsa leva a senha do banco, e a senha mestra
 * esquecida deixa o cofre fechado para ela também. A pessoa escolhe o que muda em volta do cofre,
 * e estas regras dizem, para cada problema, se a combinação "Falha", "Ajuda" ou "Resolve".
 *
 * É uma encenação: nada aqui roda um vírus nem abre uma página de verdade. A lição está nas
 * regras: o vírus nunca é resolvido, só diminui, e a senha mestra mais longa não muda nenhum dos
 * três, porque ela protege o arquivo copiado, como no nível 3.
 */

// @ts-check

/** @typedef {"virus" | "phishing" | "esquecida"} Problema */

/**
 * @typedef {object} Protecoes O que a Dora passa a fazer em volta do cofre.
 * @property {boolean} [longa] Usar senha mestra mais longa.
 * @property {boolean} [atualizar] Atualizar o sistema e evitar programa pirata.
 * @property {boolean} [endereco] Usar gerenciador que confere o endereço.
 * @property {boolean} [duas] Ligar a verificação em duas etapas.
 * @property {boolean} [papel] Guardar a senha mestra em papel, em casa.
 */

/**
 * @typedef {object} Efeito O resultado de um problema com as proteções escolhidas.
 * @property {"caiu" | "parcial" | "resistiu"} fim Como a célula da tabela fica: `caiu` é
 *   "Falha", `parcial` é "Ajuda" e `resistiu` é "Resolve".
 * @property {"Falha" | "Ajuda" | "Resolve"} rotulo O rótulo, em destaque na célula.
 * @property {string} texto O que acontece, em uma frase.
 */

/**
 * @typedef {object} Avaliacao O resultado dos três problemas com as proteções escolhidas.
 * @property {Readonly<Record<Problema, Efeito>>} efeitos O efeito em cada problema.
 * @property {number} resolvidos Quantos dos três foram resolvidos.
 * @property {string} status O que a região de status diz.
 */

// Os três problemas, na ordem da tabela, e as cinco proteções, na ordem do formulário.
/** @type {readonly Problema[]} */
export const PROBLEMAS = Object.freeze(["virus", "phishing", "esquecida"]);
/** @type {readonly (keyof Protecoes)[]} */
export const PROTECOES = Object.freeze(["longa", "atualizar", "endereco", "duas", "papel"]);

// ---------------------------------------------------------------------------
// AS REGRAS
// ---------------------------------------------------------------------------

/**
 * Monta um efeito a partir do resultado.
 *
 * @param {Efeito["fim"]} fim O resultado.
 * @param {string} texto O que acontece.
 * @returns {Efeito} O efeito, com o rótulo do resultado.
 */
const efeito = (fim, texto) => {
  /** @type {Record<Efeito["fim"], Efeito["rotulo"]>} */
  const rotulos = { caiu: "Falha", parcial: "Ajuda", resistiu: "Resolve" };
  return { fim, rotulo: rotulos[fim], texto };
};

// O que cada problema vira com as proteções. A senha mais longa não aparece em nenhuma regra.
/** @type {Readonly<Record<Problema, (protecoes: Protecoes) => Efeito>>} */
const REGRAS = Object.freeze({
  // Nada resolve o vírus: num computador infectado, o cofre aberto é lido por quem está dentro.
  virus: ({ atualizar, duas }) => {
    if (atualizar && duas) {
      return efeito("parcial", "Menos chance de entrar, e as contas pedem mais um passo");
    }
    if (atualizar) return efeito("parcial", "O vírus tem menos chance de entrar");
    if (duas) return efeito("parcial", "As senhas vazam, mas as contas pedem mais um passo");
    return efeito("caiu", "Vazam todas as senhas");
  },
  phishing: ({ endereco, duas }) => {
    if (endereco) return efeito("resistiu", "O gerenciador não preenche no endereço errado");
    if (duas) return efeito("parcial", "A senha vaza, mas o banco pede mais um passo");
    return efeito("caiu", "Vaza a senha do banco");
  },
  esquecida: ({ papel }) =>
    papel
      ? efeito("resistiu", "A Dora lê o papel e abre o cofre")
      : efeito("caiu", "Perde todas as contas"),
});

/**
 * Diz o que acontece com um problema quando a Dora adota as proteções escolhidas.
 *
 * @param {Problema} problema O problema.
 * @param {Protecoes} protecoes As proteções escolhidas.
 * @returns {Efeito} O efeito: "Falha", "Ajuda" ou "Resolve", com o que acontece.
 */
export const aplicarProtecoes = (problema, protecoes) => REGRAS[problema](protecoes);

// ---------------------------------------------------------------------------
// A TABELA E O STATUS
// ---------------------------------------------------------------------------

// O começo do status, pelo número de problemas resolvidos; o vírus nunca é, então o máximo é 2.
const FRASES = [
  "Nenhum dos três problemas foi resolvido",
  "Um dos três problemas foi resolvido",
  "Dois dos três problemas foram resolvidos",
];

/**
 * Repete os três problemas com as proteções escolhidas: o efeito em cada um, quantos foram
 * resolvidos e o que a região de status diz.
 *
 * Sem nenhuma proteção, o status diz que o cofre forte sozinho não evita nenhum. Com a senha mais
 * longa, ele avisa que ela não mudou nada; com os três problemas resolvidos ou diminuídos, que o
 * vírus só diminui.
 *
 * @param {Protecoes} protecoes As proteções escolhidas.
 * @returns {Avaliacao} Os efeitos, a contagem dos resolvidos e o status.
 */
export const avaliarProtecoes = (protecoes) => {
  const efeitos = /** @type {Record<Problema, Efeito>} */ (
    Object.fromEntries(
      PROBLEMAS.map((problema) => [problema, aplicarProtecoes(problema, protecoes)]),
    )
  );
  const contar = (/** @type {Efeito["fim"]} */ fim) =>
    PROBLEMAS.filter((problema) => efeitos[problema].fim === fim).length;
  const resolvidos = contar("resistiu");
  const ajudados = contar("parcial");

  if (!PROTECOES.some((nome) => protecoes[nome])) {
    return {
      efeitos,
      resolvidos,
      status:
        "Sem mudar nada em volta, o cofre forte não evita nenhum dos três. Marque uma opção e repita.",
    };
  }
  const menores = ajudados ? `, e ${ajudados > 1 ? "dois ficaram menores" : "um ficou menor"}` : "";
  let aviso = "";
  if (protecoes.longa) {
    aviso =
      " A senha mais longa não mudou nada aqui: ela protege contra quem copia o arquivo, como no nível 3.";
  } else if (resolvidos + ajudados === PROBLEMAS.length) {
    aviso = " O vírus só diminui: num computador infectado, nenhum cofre é garantia.";
  }
  return {
    efeitos,
    resolvidos,
    status: `${FRASES[resolvidos]}${menores}. Veja cada um na tabela abaixo.${aviso}`,
  };
};
