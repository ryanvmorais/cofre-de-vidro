/**
 * @file A criptografia dos cofres, toda da Web Crypto do navegador (spec 002, RF-07, RNF-03).
 *
 * Um cofre do nível 3 guarda as contas cifradas com AES-GCM, e a chave sai da senha mestra pelo
 * PBKDF2-SHA-256, com sal e número de iterações guardados junto. Nenhum algoritmo é escrito aqui:
 * derivar, cifrar e decifrar são chamadas à `crypto.subtle`, a mesma no navegador e no Node, e
 * por isso os testes abrem os cofres com este mesmo arquivo. A senha errada dá uma chave errada,
 * e o AES-GCM recusa decifrar: é assim que o ataque sabe que errou.
 */

// @ts-check

/**
 * @typedef {object} Cofre Um cofre trancado com PBKDF2 e AES-GCM, pronto para atacar.
 * @property {Uint8Array<ArrayBuffer>} sal O sal da derivação, sorteado ao trancar.
 * @property {Uint8Array<ArrayBuffer>} iv O vetor de inicialização do AES-GCM, sorteado ao trancar.
 * @property {Uint8Array<ArrayBuffer>} cifrado As contas cifradas, com a etiqueta do AES-GCM no fim.
 * @property {number} iteracoes Quantas iterações o PBKDF2 faz por senha.
 */

/**
 * @typedef {object} CofreGuardado Um cofre como `dados/cofres.js` o guarda, em Base64.
 * @property {string} sal O sal.
 * @property {string} iv O vetor de inicialização.
 * @property {string} cifrado As contas cifradas.
 * @property {number} iteracoes Quantas iterações o PBKDF2 faz por senha.
 */

/** @typedef {readonly (readonly string[])[]} Contas As contas, cada uma com os seus campos. */

// Tamanhos, em bytes, do sal e do vetor de inicialização sorteados ao trancar.
const BYTES_DO_SAL = 16;
const BYTES_DO_IV = 12;

/**
 * Converte Base64 em bytes.
 *
 * @param {string} texto O Base64.
 * @returns {Uint8Array<ArrayBuffer>} Os bytes.
 */
export const deBase64 = (texto) => Uint8Array.from(atob(texto), (letra) => letra.charCodeAt(0));

/**
 * Converte bytes em Base64.
 *
 * @param {Uint8Array} bytes Os bytes.
 * @returns {string} O Base64.
 */
export const paraBase64 = (bytes) =>
  btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));

/**
 * Lê um cofre guardado em Base64.
 *
 * @param {CofreGuardado} guardado O cofre como `dados/cofres.js` o guarda.
 * @returns {Cofre} O cofre com os bytes.
 */
export const lerCofre = ({ sal, iv, cifrado, iteracoes }) => ({
  sal: deBase64(sal),
  iv: deBase64(iv),
  cifrado: deBase64(cifrado),
  iteracoes,
});

/**
 * Deriva a chave do AES-GCM a partir da senha, com PBKDF2-SHA-256.
 *
 * @param {string} senha A senha mestra.
 * @param {Uint8Array<ArrayBuffer>} sal O sal.
 * @param {number} iteracoes Quantas iterações fazer.
 * @returns {Promise<CryptoKey>} A chave de 256 bits, que só cifra e decifra.
 */
export const derivarChave = async (senha, sal, iteracoes) => {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(senha),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iteracoes },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
};

/**
 * Tenta abrir o cofre com uma senha.
 *
 * @param {string} senha O palpite.
 * @param {Cofre} cofre O cofre.
 * @returns {Promise<Contas | null>} As contas, se a senha abre; `null`, se o AES-GCM recusa.
 */
export const abrirCofre = async (senha, { sal, iv, cifrado, iteracoes }) => {
  const chave = await derivarChave(senha, sal, iteracoes);
  let aberto;
  try {
    aberto = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, chave, cifrado);
  } catch {
    // Senha errada: a etiqueta não bate, e o AES-GCM recusa decifrar.
    return null;
  }
  return JSON.parse(new TextDecoder().decode(aberto));
};

/**
 * Tranca um cofre novo: sorteia sal e vetor de inicialização e cifra as contas.
 *
 * @param {string} senha A senha mestra.
 * @param {number} iteracoes Quantas iterações o PBKDF2 faz por senha.
 * @param {Contas} contas O que guardar.
 * @returns {Promise<Cofre>} O cofre trancado.
 */
export const trancarCofre = async (senha, iteracoes, contas) => {
  const sal = crypto.getRandomValues(new Uint8Array(BYTES_DO_SAL));
  const iv = crypto.getRandomValues(new Uint8Array(BYTES_DO_IV));
  const chave = await derivarChave(senha, sal, iteracoes);
  const dados = new TextEncoder().encode(JSON.stringify(contas));
  const cifrado = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chave, dados),
  );
  return { sal, iv, cifrado, iteracoes };
};
