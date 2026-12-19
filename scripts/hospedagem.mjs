/**
 * @file As regras da hospedagem em funções puras (spec 003).
 *
 * A hospedagem dá a cada página um endereço sem `.html` (ADR-3). O servidor local e os testes usam
 * a regra daqui, para responder e conferir os mesmos endereços.
 */

// @ts-check

/**
 * Diz o endereço de um arquivo de `public/`: a página perde o `.html`, o `index.html` vira a
 * própria pasta, e o resto fica com o caminho que tem.
 *
 * @param {string} arquivo O caminho a partir de `public/`, com `/`, como `css/site.css`.
 * @returns {string} O endereço, como `/nivel-1`, `/` ou `/css/site.css`.
 */
export const enderecoDe = (arquivo) => `/${arquivo}`.replace(/(?<=\/)index\.html$|\.html$/, "");
