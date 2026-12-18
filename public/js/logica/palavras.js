/**
 * @file As 100 palavras comuns e os finais que o atacante junta a elas (spec 002, RF-07).
 *
 * É a lista do atacante do nível 3: palavras que as pessoas costumam usar como senha, sem acento
 * e em minúscula, como se digitam num teclado qualquer. Os finais são o que se junta a uma palavra
 * quando um site pede uma senha "mais forte": números, anos e símbolos. A senha mestra da Dora,
 * `girassol123`, é a 37ª palavra com o final `123`.
 */

// @ts-check

/** @type {readonly string[]} */
export const PALAVRAS = Object.freeze(
  `senha amor brasil familia futebol cachorro gatinho princesa estrela felicidade
  saudade liberdade sucesso vitoria campeao dragao tigre leao aguia borboleta
  chocolate brigadeiro pipoca banana morango abacaxi laranja melancia cafezinho feijoada
  praia verao inverno primavera domingo janeiro girassol margarida violeta orquidea
  jardim floresta montanha cachoeira oceano planeta universo galaxia cometa foguete
  musica guitarra violao sanfona samba carnaval fantasia alegria esperanca coragem
  amizade namorado casamento menina menino mamae papai vovo filhinha irmao
  escola caderno professor estudante trabalho escritorio dinheiro tesouro segredo cofre
  mestre guerreiro soldado capitao pirata castelo rainha principe gigante fantasma
  computador internet teclado sistema usuario mudar entrar acesso bemvindo teste`.split(/\s+/),
);

/**
 * Os finais de cada grupo, na ordem em que o atacante os tenta.
 *
 * @type {Readonly<Record<"numeros" | "anos" | "simbolos", readonly string[]>>}
 */
export const FINAIS = Object.freeze({
  numeros: Object.freeze(["1", "123", "12", "1234"]),
  anos: Object.freeze(["2024", "2025", "2026"]),
  simbolos: Object.freeze(["@123", "!"]),
});
