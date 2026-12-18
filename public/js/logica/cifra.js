/**
 * @file A criptografia dos cofres, toda da Web Crypto do navegador (spec 002, RF-07, RF-09,
 * RF-10, RNF-03).
 *
 * Um cofre do nível 3 guarda as contas cifradas com AES-GCM, e a chave sai da senha mestra pelo
 * PBKDF2-SHA-256, com sal e número de iterações guardados junto. Os do nível 4 usam o mesmo
 * AES-GCM, com a chave derivada pelo Argon2id, que a Web Crypto não tem: ele roda no
 * `argon2-trabalhador.js`, e daqui sai só a abertura com a chave pronta. Nenhum algoritmo é
 * escrito aqui: derivar, cifrar e decifrar são chamadas à `crypto.subtle`, a mesma no navegador
 * e no Node, e por isso os testes abrem os cofres com este mesmo arquivo. A senha errada dá uma
 * chave errada, e o AES-GCM recusa decifrar: é assim que o ataque sabe que errou.
 *
 * A adulteração do nível 4 cifra as mesmas contas com AES-CTR, que não confere nada, e com
 * AES-GCM, que confere a etiqueta, e troca um bit de cada byte escolhido: o AES-CTR abre o
 * arquivo mudado sem aviso, e o AES-GCM o recusa.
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

/**
 * @typedef {object} CofreArgon2id Um cofre trancado com Argon2id e AES-GCM, pronto para atacar.
 * @property {Uint8Array<ArrayBuffer>} sal O sal da derivação, sorteado ao trancar.
 * @property {Uint8Array<ArrayBuffer>} iv O vetor de inicialização do AES-GCM, sorteado ao trancar.
 * @property {Uint8Array<ArrayBuffer>} cifrado As contas cifradas, com a etiqueta do AES-GCM no fim.
 * @property {number} memoria Quanta memória o Argon2id usa por senha, em KiB.
 * @property {number} passadas Quantas passadas o Argon2id faz pela memória.
 * @property {number} vias Quantas vias paralelas o Argon2id usa.
 * @property {number} bytes O tamanho da chave derivada, em bytes.
 */

/**
 * @typedef {object} CofreArgon2idGuardado Um cofre Argon2id como `dados/cofres.js` o guarda.
 * @property {string} sal O sal, em Base64.
 * @property {string} iv O vetor de inicialização, em Base64.
 * @property {string} cifrado As contas cifradas, em Base64.
 * @property {number} memoria Quanta memória o Argon2id usa por senha, em KiB.
 * @property {number} passadas Quantas passadas o Argon2id faz pela memória.
 * @property {number} vias Quantas vias paralelas o Argon2id usa.
 * @property {number} bytes O tamanho da chave derivada, em bytes.
 */

/** @typedef {readonly (readonly string[])[]} Contas As contas, cada uma com os seus campos. */

/** @typedef {"AES-GCM" | "AES-CTR"} Modo A cifra do arquivo: com conferência ou sem. */

/**
 * @typedef {object} Arquivo As contas cifradas para a adulteração do nível 4.
 * @property {Modo} modo A cifra.
 * @property {Uint8Array<ArrayBuffer>} vetor O IV do AES-GCM (12 bytes) ou o contador inicial do
 *   AES-CTR (16 bytes).
 * @property {Uint8Array<ArrayBuffer>} cifrado As contas cifradas; no AES-GCM, com a etiqueta no
 *   fim. Nos dois modos, o byte `n` do cifrado esconde o byte `n` das contas.
 */

// Tamanhos, em bytes, do sal e do vetor de inicialização sorteados ao trancar.
const BYTES_DO_SAL = 16;
const BYTES_DO_IV = 12;

// O contador do AES-CTR: 8 bytes sorteados e 8 que contam os blocos a partir de zero. Com 64 bits
// para contar, o contador nunca dá a volta, e a mesma chave nunca repete um bloco de cifra.
const BYTES_DO_NONCE = 8;
const BITS_DO_CONTADOR = 64;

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
 * Lê um cofre Argon2id guardado em Base64.
 *
 * @param {CofreArgon2idGuardado} guardado O cofre como `dados/cofres.js` o guarda.
 * @returns {CofreArgon2id} O cofre com os bytes.
 */
export const lerCofreArgon2id = ({ sal, iv, cifrado, memoria, passadas, vias, bytes }) => ({
  sal: deBase64(sal),
  iv: deBase64(iv),
  cifrado: deBase64(cifrado),
  memoria,
  passadas,
  vias,
  bytes,
});

/**
 * Decifra com AES-GCM e lê as contas.
 *
 * @param {CryptoKey} chave A chave do AES-GCM.
 * @param {Uint8Array<ArrayBuffer>} iv O vetor de inicialização.
 * @param {Uint8Array<ArrayBuffer>} cifrado As contas cifradas, com a etiqueta no fim.
 * @returns {Promise<Contas | null>} As contas; `null`, se a etiqueta não bate.
 */
const decifrarGcm = async (chave, iv, cifrado) => {
  let aberto;
  try {
    aberto = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, chave, cifrado);
  } catch {
    // Chave errada ou cifrado mudado: a etiqueta não bate, e o AES-GCM recusa decifrar.
    return null;
  }
  return JSON.parse(new TextDecoder().decode(aberto));
};

/**
 * Importa os bytes de uma chave para a Web Crypto.
 *
 * @param {Uint8Array<ArrayBuffer>} bruta A chave, como o Argon2id a devolve.
 * @param {Modo} modo A cifra em que a chave vai ser usada.
 * @returns {Promise<CryptoKey>} A chave, que só cifra e decifra.
 */
const importarChave = (bruta, modo) =>
  crypto.subtle.importKey("raw", bruta, modo, false, ["encrypt", "decrypt"]);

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
export const abrirCofre = async (senha, { sal, iv, cifrado, iteracoes }) =>
  decifrarGcm(await derivarChave(senha, sal, iteracoes), iv, cifrado);

/**
 * Tenta abrir um cofre Argon2id com a chave que o Worker derivou de um palpite.
 *
 * @param {Uint8Array<ArrayBuffer>} bruta A chave derivada do palpite.
 * @param {Pick<CofreArgon2id, "iv" | "cifrado">} cofre O cofre.
 * @returns {Promise<Contas | null>} As contas, se a chave abre; `null`, se o AES-GCM recusa.
 */
export const abrirComChave = async (bruta, { iv, cifrado }) =>
  decifrarGcm(await importarChave(bruta, "AES-GCM"), iv, cifrado);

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

// ---------------------------------------------------------------------------
// A ADULTERAÇÃO DO NÍVEL 4
// As mesmas contas, com e sem conferência: quem mexe no arquivo não precisa da senha.
// ---------------------------------------------------------------------------

/**
 * Monta os parâmetros da Web Crypto para cada cifra.
 *
 * @param {Modo} modo A cifra.
 * @param {Uint8Array<ArrayBuffer>} vetor O IV do AES-GCM ou o contador inicial do AES-CTR.
 * @returns {AesGcmParams | AesCtrParams} Os parâmetros de `encrypt` e `decrypt`.
 */
const parametros = (modo, vetor) =>
  modo === "AES-GCM"
    ? { name: modo, iv: vetor }
    : { name: modo, counter: vetor, length: BITS_DO_CONTADOR };

/**
 * Cifra as contas para a adulteração, sorteando o IV ou o começo do contador.
 *
 * @param {Uint8Array<ArrayBuffer>} bruta A chave, derivada da senha mestra.
 * @param {Modo} modo A cifra.
 * @param {Contas} contas O que guardar.
 * @returns {Promise<Arquivo>} O arquivo cifrado.
 */
export const cifrarArquivo = async (bruta, modo, contas) => {
  // No AES-CTR, só o começo é sorteado; o fim, zerado, é o contador de blocos.
  const vetor = new Uint8Array(modo === "AES-GCM" ? BYTES_DO_IV : BYTES_DO_NONCE * 2);
  crypto.getRandomValues(modo === "AES-GCM" ? vetor : vetor.subarray(0, BYTES_DO_NONCE));
  const dados = new TextEncoder().encode(JSON.stringify(contas));
  const chave = await importarChave(bruta, modo);
  const cifrado = new Uint8Array(
    await crypto.subtle.encrypt(parametros(modo, vetor), chave, dados),
  );
  return { modo, vetor, cifrado };
};

/**
 * Abre o arquivo com a chave certa, como a Dora abriria.
 *
 * O AES-CTR decifra qualquer coisa: um arquivo mudado sai mudado, sem erro. Só o AES-GCM confere
 * a etiqueta e recusa.
 *
 * @param {Uint8Array<ArrayBuffer>} bruta A chave, derivada da senha mestra.
 * @param {Arquivo} arquivo O arquivo, adulterado ou não.
 * @returns {Promise<Contas | null>} As contas como estão no arquivo; `null`, se o AES-GCM recusa.
 * @throws {SyntaxError} Se o AES-CTR devolver bytes que não formam as contas: nunca acontece com
 *   as trocas de `trocarBits` dentro de uma senha, que só mudam letras.
 */
export const abrirArquivo = async (bruta, { modo, vetor, cifrado }) => {
  const chave = await importarChave(bruta, modo);
  if (modo === "AES-GCM") return decifrarGcm(chave, vetor, cifrado);
  const aberto = await crypto.subtle.decrypt(parametros(modo, vetor), chave, cifrado);
  return JSON.parse(new TextDecoder().decode(aberto));
};

/**
 * Troca o último bit de cada byte escolhido, sem mexer no arquivo original.
 *
 * Nas duas cifras, o byte `n` do cifrado é o byte `n` das contas somado (em XOR) a um byte
 * da cifra: trocar um bit do cifrado troca o mesmo bit da letra que ele esconde.
 *
 * @param {Arquivo} arquivo O arquivo.
 * @param {readonly number[]} posicoes Os bytes a trocar, contados do começo do cifrado.
 * @returns {Arquivo} Uma cópia do arquivo, com os bits trocados.
 */
export const trocarBits = ({ modo, vetor, cifrado }, posicoes) => {
  const trocado = Uint8Array.from(cifrado);
  for (const posicao of posicoes) trocado[posicao] = (trocado[posicao] ?? 0) ^ 1;
  return { modo, vetor, cifrado: trocado };
};

/**
 * Acha onde a senha da primeira conta começa, em bytes, nas contas cifradas.
 *
 * Os acentos ocupam mais de um byte em UTF-8, então a posição é contada nos bytes, e não nas
 * letras.
 *
 * @param {Contas} contas As contas.
 * @returns {number} O byte em que a senha começa.
 */
export const posicaoDaSenha = (contas) => {
  const texto = JSON.stringify(contas);
  // A senha entre aspas, como o JSON a escreve: um pedaço igual noutro campo não a confunde.
  const inicio = texto.indexOf(JSON.stringify(contas[0]?.[2] ?? "")) + 1;
  return new TextEncoder().encode(texto.slice(0, inicio)).length;
};
