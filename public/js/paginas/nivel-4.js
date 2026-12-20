/**
 * @file Nível 4: o Argon2id atrasa o ataque, mas não salva a senha fraca (spec 002, RF-09,
 * RF-10, RF-03).
 *
 * Na etapa "Atacar", a lista do nível 3 (500 palpites) vai contra dois cofres em Argon2id
 * (19 MiB, 2 passadas, 1 via) e AES-GCM, gerados em Python: o da Dora cai no palpite 237, e o do
 * Caio, com cinco palavras sorteadas, resiste. Cada palpite vai ao `argon2-trabalhador.js`, um
 * por vez, em velocidade real (RNF-08); "Pular para o fim" para o ataque e estima o total pela
 * média dos palpites medidos, com a conta no status (RNF-04). O tempo de cada palpite é o que o
 * Worker mede em volta da derivação. A tabela compara o custo de um palpite com o do PBKDF2 do
 * nível 3, medido aqui.
 *
 * Na etapa "Adulterar", as contas da Dora são cifradas com a chave da senha dela, em AES-CTR e em
 * AES-GCM, e a pessoa troca bytes do arquivo sem saber o que guardam: os doze botões são os bytes
 * que escondem a senha do banco. Com AES-CTR, a Dora abre o arquivo mudado sem aviso, com a senha
 * trocada; com AES-GCM, a etiqueta não bate e o cofre recusa (RF-10).
 *
 * Sem Worker, sem WebAssembly ou sem a Web Crypto, o ataque para com o aviso do RF-03. Um Worker
 * que não responde ao primeiro pedido tem um prazo e um aviso próprio.
 */

// @ts-check

import { CONTAS_DA_DORA } from "../dados/arquivos.js";
import { COFRE_ARGON2ID_DA_DORA, COFRE_ARGON2ID_DO_CAIO } from "../dados/cofres.js";
import {
  abrirArquivo,
  abrirComChave,
  cifrarArquivo,
  derivarChave,
  lerCofreArgon2id,
  paraBase64,
  posicaoDaSenha,
  trocarBits,
} from "../logica/cifra.js";
import { atacarEmVelocidadeReal, MINIMO_MEDIDO, montarPalpites } from "../logica/palpites.js";
import { formatarTempo, medirPorPalpite, numero } from "../logica/tempo.js";
import { embaralharPapel, revelarPapel, semMovimento } from "./cofre.js";
import { elemento, esperar, FalhaExplicada, iniciarNivel } from "./nivel.js";

/** @typedef {import("./nivel.js").Sinal} Sinal */
/** @typedef {import("./nivel.js").Fim} Fim */
/** @typedef {import("../logica/cifra.js").CofreArgon2id} CofreArgon2id */
/** @typedef {import("../logica/cifra.js").Contas} Contas */
/** @typedef {import("../logica/cifra.js").Modo} Modo */
/** @typedef {import("../logica/cifra.js").Arquivo} Arquivo */

/**
 * @typedef {{ id: number, chave: Uint8Array<ArrayBuffer>, ms: number } | { id: number,
 *   erro: string }} Resposta O que o Worker devolve: a chave e o tempo da derivação, ou o erro.
 */

/**
 * @typedef {object} Derivada Uma chave derivada pelo Argon2id, com o tempo que levou.
 * @property {Uint8Array<ArrayBuffer>} chave A chave.
 * @property {number} ms O tempo da derivação, medido dentro do Worker, em milissegundos.
 */

// A lista do nível 3 com os finais numéricos: 100 palavras × (sem final + 4 finais) = 500.
const LISTA = montarPalpites({ numeros: true }).palpites;

// Os dois cofres em bytes, e as letras de cada um em Base64, que embaralham o papel.
/** @type {Readonly<Record<"dora" | "caio", CofreArgon2id>>} */
const COFRES = Object.freeze({
  dora: lerCofreArgon2id(COFRE_ARGON2ID_DA_DORA),
  caio: lerCofreArgon2id(COFRE_ARGON2ID_DO_CAIO),
});
const LETRAS = Object.freeze({
  dora: COFRE_ARGON2ID_DA_DORA.cifrado,
  caio: COFRE_ARGON2ID_DO_CAIO.cifrado,
});

// A senha da Dora é a do nível 3, que a página já mostrou. Ao pular para o fim, só ela é tentada
// de verdade, para o cofre cair só se abrir; e é com ela que a Dora abre o arquivo adulterado.
// A do Caio fica de fora: nenhum palpite da lista a alcança.
const SENHA_DA_DORA = "girassol123";

// Quantos graus o aro do disco gira a cada palpite.
const GRAUS_POR_PALPITE = 24;

// Com movimento reduzido, o visor só muda a cada tantos palpites (RNF-05).
const PALPITES_POR_QUADRO_REDUZIDO = 25;

// Quantas derivações PBKDF2 medir para a tabela: cada uma leva pouco mais de um milissegundo.
const MEDIDAS_DO_PBKDF2 = 60;

// O nível 3 atacou o PBKDF2 com 1.000 iterações, e a tabela compara com o mesmo custo.
const ITERACOES_DO_NIVEL_3 = 1000;

// A senha da Dora alcançada no palpite 237: a tabela mostra o custo de chegar até ela.
const PALPITES_ATE_A_DORA = LISTA.indexOf(SENHA_DA_DORA) + 1;

// A pausa antes de a Dora abrir o arquivo adulterado, para o byte mudado ficar à vista.
const ESPERA_DA_DORA_MS = 500;

// ---------------------------------------------------------------------------
// O ARGON2ID, NUM WORKER
// ---------------------------------------------------------------------------

// Quanto esperar pela primeira resposta de um Worker, que inclui baixar os dois scripts e compilar
// o WebAssembly. Medida a frio, ela leva até 0,2 s num notebook e 4,8 s numa rede 3G lenta
// simulada; pela conta, um aparelho 20 vezes mais lento nessa rede levaria uns 7 s.
const PRAZO_DA_PRIMEIRA_RESPOSTA_MS = 20_000;

// O evento que o prazo dispara no próprio Worker, para todo pedido à espera dele falhar junto.
const SEM_RESPOSTA = "semresposta";

// O que o status diz quando o prazo acaba (RF-03).
const AVISO_SEM_RESPOSTA =
  "O cálculo do Argon2id não respondeu, e a página parou de esperar. Tente de novo: ele recomeça do zero.";

/** @type {Worker | null} */
let trabalhador = null;
let pedidos = 0;

/**
 * Cria o Worker do Argon2id, com prazo para a primeira resposta.
 *
 * Só a primeira tem prazo: um Worker que já respondeu abriu e compilou o WebAssembly. Vencido o
 * prazo, ele é encerrado, também o que deu erro antes de responder.
 *
 * @returns {Worker} O Worker.
 */
const criarTrabalhador = () => {
  const worker = new Worker("/js/argon2-trabalhador.js");
  const prazo = setTimeout(() => {
    // Nesta ordem: o WebKit não entrega evento nenhum a um Worker já encerrado.
    worker.dispatchEvent(new Event(SEM_RESPOSTA));
    worker.terminate();
  }, PRAZO_DA_PRIMEIRA_RESPOSTA_MS);
  worker.addEventListener("message", () => clearTimeout(prazo), { once: true });
  return worker;
};

/**
 * Pede ao Worker a chave de uma senha com os parâmetros do cofre.
 *
 * Um Worker só, criado no primeiro pedido; a primeira derivação também compila o WebAssembly.
 * Se o Worker não abre (sem Worker, ou a biblioteca não carrega) ou não responde no prazo, o
 * pedido falha, e o próximo tenta um Worker novo.
 *
 * @param {string} senha A senha.
 * @param {CofreArgon2id} cofre O cofre, que dá o sal e os parâmetros.
 * @returns {Promise<Derivada>} A chave e o tempo medido no Worker.
 */
const derivar = (senha, { sal, memoria, passadas, vias, bytes }) =>
  new Promise((pronto, falhou) => {
    trabalhador ??= criarTrabalhador();
    const worker = trabalhador;
    const id = ++pedidos;
    const soltar = () => {
      worker.removeEventListener("message", ouvir);
      worker.removeEventListener("error", quebrou);
      worker.removeEventListener(SEM_RESPOSTA, calou);
    };
    const desistir = (/** @type {Error} */ erro) => {
      soltar();
      if (trabalhador === worker) trabalhador = null;
      falhou(erro);
    };
    const quebrou = () => desistir(new Error("o Worker do Argon2id não abriu"));
    const calou = () => desistir(new FalhaExplicada(AVISO_SEM_RESPOSTA));
    const ouvir = (/** @type {MessageEvent<Resposta>} */ { data }) => {
      if (data.id !== id) return;
      soltar();
      if ("erro" in data) falhou(new Error(data.erro));
      else pronto({ chave: data.chave, ms: data.ms });
    };
    worker.addEventListener("message", ouvir);
    worker.addEventListener("error", quebrou);
    worker.addEventListener(SEM_RESPOSTA, calou);
    worker.postMessage({ id, senha, sal, memoria, passadas, vias, bytes });
  });

/**
 * Tenta um palpite contra um cofre: deriva a chave no Worker e tenta o AES-GCM.
 *
 * @param {string} palpite O palpite.
 * @param {CofreArgon2id} cofre O cofre.
 * @returns {Promise<{ conteudo: Contas | null, ms: number }>} As contas, se o palpite abre, e o
 *   tempo da derivação.
 */
const tentar = async (palpite, cofre) => {
  const { chave, ms } = await derivar(palpite, cofre);
  return { conteudo: await abrirComChave(chave, cofre), ms };
};

// ---------------------------------------------------------------------------
// A TABELA DE CUSTOS
// ---------------------------------------------------------------------------

/**
 * Escreve um tempo numa célula da tabela.
 *
 * @param {string} nome O `data-celula` da célula.
 * @param {number} ms O tempo, em milissegundos.
 * @returns {void}
 */
const escreverCelula = (nome, ms) => {
  const celula = document.querySelector(`[data-celula="${nome}"]`);
  if (celula) celula.textContent = formatarTempo(ms);
};

/**
 * Mede o PBKDF2 do nível 3 neste aparelho e preenche a tabela com ele e com o Argon2id.
 *
 * O "Medir neste aparelho" some junto. Se o foco estava nele, vai para a tabela: sumir com o
 * elemento em foco deixaria quem usa o teclado sem lugar na página.
 *
 * @param {number} argon2id O tempo medido de um palpite com Argon2id, em milissegundos.
 * @returns {Promise<void>} Resolve com a tabela preenchida.
 */
const anotarCustos = async (argon2id) => {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const pbkdf2 = await medirPorPalpite(
    (palpite) => derivarChave(palpite, sal, ITERACOES_DO_NIVEL_3),
    LISTA.slice(0, MEDIDAS_DO_PBKDF2),
  );
  escreverCelula("p1", pbkdf2);
  escreverCelula("p237", pbkdf2 * PALPITES_ATE_A_DORA);
  escreverCelula("a1", argon2id);
  escreverCelula("a237", argon2id * PALPITES_ATE_A_DORA);
  const botao = elemento("medir");
  const tinhaFoco = document.activeElement === botao;
  botao.hidden = true;
  if (tinhaFoco) {
    const tabela = /** @type {HTMLElement} */ (document.querySelector("#comparacao table"));
    tabela.tabIndex = -1;
    tabela.focus({ preventScroll: true });
  }
};

/**
 * Mede o Argon2id sem atacar: aquece o Worker e mede alguns palpites contra o cofre da Dora.
 *
 * @returns {Promise<number>} O tempo médio de um palpite, em milissegundos.
 */
const medirArgon2id = async () => {
  await derivar("aquecer", COFRES.dora);
  const medicao = await atacarEmVelocidadeReal(
    (palpite) => tentar(palpite, COFRES.dora),
    LISTA.slice(0, MINIMO_MEDIDO),
  );
  return medicao?.porPalpite ?? 0;
};

// ---------------------------------------------------------------------------
// O ATAQUE
// ---------------------------------------------------------------------------

/**
 * Lê o cofre escolhido no formulário da etapa "Atacar".
 *
 * @param {Record<string, string>} escolhas As escolhas do formulário.
 * @returns {"dora" | "caio"} O dono do cofre.
 */
const donoEscolhido = (escolhas) => (escolhas.dono === "caio" ? "caio" : "dora");

/**
 * Ataca o cofre escolhido em velocidade real, um palpite por vez.
 *
 * @param {Record<string, string>} escolhas As escolhas do formulário.
 * @param {Sinal} sinal O controle do ataque.
 * @returns {Promise<Fim | null>} O fim do ataque, ou `null` se ele deixou de valer.
 */
const atacarCofre = async (escolhas, sinal) => {
  const dono = donoEscolhido(escolhas);
  const cofre = COFRES[dono];
  elemento("status").textContent = "Velocidade real, um palpite por vez.";
  // A primeira derivação também compila o WebAssembly: fica fora da medida.
  await derivar("aquecer", cofre);
  if (!sinal.vale) return null;

  const aro = elemento("aro");
  const resultado = await atacarEmVelocidadeReal((palpite) => tentar(palpite, cofre), LISTA, {
    certo: dono === "dora" ? SENHA_DA_DORA : null,
    pular: () => sinal.pular,
    vale: () => sinal.vale,
    antes: (i) => {
      if (semMovimento() && i % PALPITES_POR_QUADRO_REDUZIDO !== 0) return;
      elemento("palpite").textContent = LISTA[i] ?? "";
      elemento("contagem").textContent = `Palpite ${numero(i + 1)} de ${numero(LISTA.length)}`;
      aro.style.transform = `rotate(${-i * GRAUS_POR_PALPITE}deg)`;
    },
  });
  if (!resultado) return null;
  await anotarCustos(resultado.porPalpite);

  const { abriu, posicao, total, ms, porPalpite, conta, conteudo } = resultado;
  const tempo = conta
    ? `Pela conta, ${conta} neste aparelho.`
    : `Foram ${formatarTempo(ms)} neste aparelho, a ${numero(porPalpite)}\xa0ms por palpite.`;
  const contagem = `Palpite ${numero(posicao ?? total)} de ${numero(total)}`;
  if (!abriu || !conteudo) {
    return {
      fase: "resistiu",
      visor: "não abriu",
      contagem,
      status: `A lista acabou, e o cofre do Caio não abriu. ${tempo} A tranca é a mesma da Dora. O que mudou foi a senha: cinco palavras sorteadas.`,
    };
  }
  const senha = LISTA[(posicao ?? 1) - 1] ?? "";
  return {
    fase: "aberto",
    visor: senha,
    contagem,
    depois: () => revelarPapel(conteudo, LETRAS[dono]),
    status: `A senha ${senha} caiu de novo. ${tempo} O Argon2id atrasou o ataque, mas a senha estava na lista. Tente o cofre do Caio.`,
  };
};

// ---------------------------------------------------------------------------
// A ADULTERAÇÃO
// ---------------------------------------------------------------------------

// Onde a senha do banco começa nas contas cifradas: os doze botões são os bytes dela.
const ALVO = posicaoDaSenha(CONTAS_DA_DORA);
const BANCO = CONTAS_DA_DORA[0]?.[2] ?? "";

const teclas = /** @type {HTMLButtonElement[]} */ ([...elemento("bytes").children]);
const adulterar = /** @type {HTMLFormElement} */ (elemento("adulterar"));

/**
 * @typedef {object} Preparo A chave da Dora e as contas cifradas nas duas cifras.
 * @property {Uint8Array<ArrayBuffer>} chave A chave derivada da senha da Dora.
 * @property {Record<Modo, Arquivo>} arquivos O arquivo cifrado em cada cifra.
 */

/** @type {Promise<Preparo> | null} */
let preparo = null;

/**
 * Cifra as contas da Dora nas duas cifras, uma vez só; se falhar, a próxima chamada tenta de novo.
 *
 * @returns {Promise<Preparo>} A chave e os arquivos.
 */
const preparar = () => {
  preparo ??= (async () => {
    const { chave } = await derivar(SENHA_DA_DORA, COFRES.dora);
    return {
      chave,
      arquivos: {
        "AES-CTR": await cifrarArquivo(chave, "AES-CTR", CONTAS_DA_DORA),
        "AES-GCM": await cifrarArquivo(chave, "AES-GCM", CONTAS_DA_DORA),
      },
    };
  })().catch((erro) => {
    preparo = null;
    throw erro;
  });
  return preparo;
};

/**
 * Diz quais bytes a pessoa trocou, contados do começo da senha do banco.
 *
 * @returns {number[]} Os índices dos botões marcados.
 */
const trocados = () =>
  teclas.filter((tecla) => tecla.ariaPressed === "true").map((tecla) => Number(tecla.value));

/**
 * Lê a cifra escolhida no formulário da etapa "Adulterar".
 *
 * @param {Record<string, string>} escolhas As escolhas do formulário.
 * @returns {Modo} A cifra.
 */
const modoEscolhido = (escolhas) => (escolhas.modo === "AES-GCM" ? "AES-GCM" : "AES-CTR");

/**
 * Monta o arquivo da cifra com os bytes marcados trocados.
 *
 * @param {Modo} modo A cifra.
 * @returns {Promise<{ chave: Uint8Array<ArrayBuffer>, arquivo: Arquivo }>} A chave da Dora e o
 *   arquivo adulterado.
 */
const comTrocas = async (modo) => {
  const { chave, arquivos } = await preparar();
  const arquivo = trocarBits(
    arquivos[modo],
    trocados().map((k) => ALVO + k),
  );
  return { chave, arquivo };
};

/**
 * Mostra os doze bytes nos botões e embaralha o papel com as letras do arquivo.
 *
 * @param {Arquivo} arquivo O arquivo, adulterado ou não.
 * @returns {void}
 */
const pintar = ({ cifrado }) => {
  teclas.forEach((tecla, k) => {
    const valor = (cifrado[ALVO + k] ?? 0).toString(16).padStart(2, "0");
    tecla.textContent = valor;
    tecla.ariaLabel = `Byte ${k + 1}: ${valor}`;
  });
  embaralharPapel(paraBase64(cifrado));
};

/**
 * Deixa a Dora abrir o arquivo, com a senha certa, depois das trocas.
 *
 * @param {Record<string, string>} escolhas As escolhas do formulário.
 * @param {Sinal} sinal O controle da abertura.
 * @returns {Promise<Fim>} O que aconteceu.
 */
const abrirAdulterado = async (escolhas, sinal) => {
  const modo = modoEscolhido(escolhas);
  const { chave, arquivo } = await comTrocas(modo);
  pintar(arquivo);
  const n = trocados().length;
  if (!sinal.pular) await esperar(ESPERA_DA_DORA_MS);
  const contas = await abrirArquivo(chave, arquivo);
  if (!contas) {
    const mudaram = n > 1 ? `${numero(n)} bytes mudaram` : "1 byte mudou";
    return {
      fase: "resistiu",
      visor: "recusado",
      status: `A senha está certa, e mesmo assim o cofre recusou: ${mudaram}. A etiqueta do AES-GCM não bateu, e a Dora sabe que o arquivo foi adulterado.`,
    };
  }
  const virou = contas[0]?.[2] ?? "";
  const repita = modo === "AES-CTR" ? " Repita com o AES-GCM." : "";
  return {
    fase: "aberto",
    visor: "aberto",
    depois: () =>
      revelarPapel(contas, paraBase64(arquivo.cifrado), () => {
        // A senha mudada fica em destaque no papel (RF-10).
        if (n) elemento("folha").firstElementChild?.lastElementChild?.classList.add("mudou");
      }),
    status: n
      ? `Abriu sem reclamar, com a senha do banco trocada: era ${BANCO} e virou ${virou}. Ninguém avisou a Dora.${repita}`
      : "O arquivo está como a Dora deixou, e abriu. Agora troque um byte e deixe a Dora abrir de novo.",
  };
};

// ---------------------------------------------------------------------------
// AS ETAPAS
// ---------------------------------------------------------------------------

const nivel = iniciarNivel({
  atacar: {
    intro: `São dois cofres em Argon2id. A lista é a mesma que abriu o cofre da Dora no nível 3: ${numero(LISTA.length)} palpites.`,
    botao: "Atacar o cofre",
    deNovo: "Atacar de novo",
    contagem: () =>
      `${numero(LISTA.length)} palpites, com ${numero(COFRES.dora.memoria / 1024)} MiB de memória em cada um`,
    dica: "Desta vez não há câmera lenta: o que você vai ver é a velocidade real.",
    // Com movimento reduzido, o ataque também roda inteiro; só o visor muda menos (RNF-05).
    velocidadeReal: true,
    repouso: (escolhas) => {
      elemento("palpite").textContent = "senha?";
      embaralharPapel(LETRAS[donoEscolhido(escolhas)]);
    },
    agir: atacarCofre,
  },
  adulterar: {
    intro:
      "Você não tem a senha, mas consegue mexer no arquivo. Depois, a Dora abre com a senha certa.",
    botao: "Deixar a Dora abrir",
    deNovo: "Abrir de novo",
    contagem: () => {
      const n = trocados().length;
      if (!n) return "Nenhum byte trocado";
      return `${numero(n)} ${n > 1 ? "bytes trocados" : "byte trocado"}`;
    },
    dica: "Cada botão é um byte do arquivo cifrado. Escolha quais trocar, sem saber o que guardam.",
    repouso: (escolhas) => {
      elemento("palpite").textContent = "senha?";
      const modo = modoEscolhido(escolhas);
      comTrocas(modo).then(
        ({ arquivo }) => {
          // Pinta só se a pessoa ainda está na mesma etapa, na mesma cifra e em repouso.
          const ainda =
            document.body.dataset.fase === "fechado" &&
            !adulterar.hidden &&
            modoEscolhido(
              /** @type {Record<string, string>} */ (Object.fromEntries(new FormData(adulterar))),
            ) === modo;
          if (ainda) pintar(arquivo);
        },
        // O erro aparece quando a pessoa pede para a Dora abrir (RF-03).
        () => {},
      );
    },
    agir: abrirAdulterado,
  },
});

for (const tecla of teclas) {
  tecla.addEventListener("click", () => {
    tecla.ariaPressed = String(tecla.ariaPressed !== "true");
    nivel.repouso();
  });
}

// O botão de medir só aparece com JavaScript, porque mede de verdade neste aparelho.
const medir = /** @type {HTMLButtonElement} */ (elemento("medir"));
medir.hidden = false;

/**
 * Muda o texto do botão de medir e o repete na região que o leitor de tela anuncia.
 *
 * @param {string} texto O texto do botão.
 * @returns {void}
 */
const avisarNoBotao = (texto) => {
  medir.textContent = texto;
  elemento("medida").textContent = texto;
};

medir.addEventListener("click", async () => {
  // O `aria-disabled`, e não o `disabled`, que tiraria o foco do botão durante a medida.
  if (medir.ariaDisabled === "true") return;
  medir.ariaDisabled = "true";
  avisarNoBotao("Medindo…");
  try {
    await anotarCustos(await medirArgon2id());
    const tempo = (/** @type {string} */ nome) =>
      document.querySelector(`[data-celula="${nome}"]`)?.textContent;
    elemento("medida").textContent =
      `Medido. Um palpite leva ${tempo("p1")} no nível 3 e ${tempo("a1")} no nível 4.`;
  } catch (erro) {
    // Sem resposta, um Worker novo pode funcionar: o botão volta a valer. Nos outros erros, não.
    const semResposta = erro instanceof FalhaExplicada;
    medir.ariaDisabled = String(!semResposta);
    avisarNoBotao(
      semResposta ? "Sem resposta. Tentar de novo" : "Não deu para medir neste navegador",
    );
  }
});
