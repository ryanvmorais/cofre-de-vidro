/**
 * @file O conteúdo em texto dos arquivos fictícios da Dora (spec 002, RF-05).
 *
 * Cada arquivo é uma lista de linhas, e cada linha tem três campos: o primeiro em destaque no
 * papel, os outros dois ao lado. O `contas` guarda as quatro contas da Dora no formato
 * `[servico, usuario, senha]` do modelo de dados; os outros três são os arquivos comuns da pasta,
 * que não têm senha nenhuma. As contas, os usuários e as senhas são inventados.
 */

// @ts-check

/** @typedef {readonly [string, string, string]} Linha */

// As quatro contas da Dora, iguais às do desenho de referência: o nível 1 as mostra em texto puro.
/** @type {readonly Linha[]} */
export const CONTAS_DA_DORA = Object.freeze([
  ["Banco Girândola", "dora.exemplo", "Lua-cheia-47"],
  ["Correio Pombal", "dora@exemplo.com", "cafe.com.bolo"],
  ["Loja Tamanduá", "dora.exemplo", "Meia9furada"],
  ["Rede Varanda", "doradoexemplo", "rede&sombra22"],
]);

// O arquivo das contas em texto, uma conta por linha, com a palavra "senha" que o atacante dos
// níveis 1 e 2 procura: o nível 1 o esconde numa pilha de arquivos, o nível 2 o disfarça.
export const TEXTO_DAS_CONTAS = CONTAS_DA_DORA.map(
  ([servico, usuario, senha]) => `${servico}; usuário: ${usuario}; senha: ${senha}`,
).join("\n");

/**
 * Os quatro arquivos da pasta que o nível 1 copia, pelo nome sem a extensão `.txt`.
 *
 * @type {Readonly<Record<"mercado" | "bolo" | "contas" | "viagem", readonly Linha[]>>}
 */
export const ARQUIVOS = Object.freeze({
  mercado: [
    ["Farinha de trigo", "2 kg", "corredor 3"],
    ["Café torrado", "500 g", "corredor 5"],
    ["Banana-prata", "1 dúzia", "na feira"],
    ["Sabão em pó", "1 caixa", "corredor 8"],
  ],
  bolo: [
    ["Cenoura", "3 médias", "sem casca"],
    ["Ovos", "4", "inteiros"],
    ["Óleo de milho", "1 xícara", "bem cheia"],
    ["Forno", "40 min", "a 180 graus"],
  ],
  contas: CONTAS_DA_DORA,
  viagem: [
    ["Chapada", "12 de maio", "4 diárias"],
    ["Litoral", "20 de julho", "7 diárias"],
    ["Serra", "3 de agosto", "2 diárias"],
    ["Interior", "dezembro", "a combinar"],
  ],
});
