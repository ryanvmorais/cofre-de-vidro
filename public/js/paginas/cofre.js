/**
 * @file O cofre de vidro na página: a fase e o papel guardado (spec 002, RF-02).
 *
 * O desenho do cofre é todo CSS (`cofre.css` e `cofres.css`); o que muda com o ataque são duas
 * coisas. A fase da página, em `body[data-fase]` (`fechado`, `atacando`, `aberto`, `resistiu` ou
 * `erro`), decide se a porta gira, se os pinos recuam e o que o visor mostra. O papel dentro do
 * cofre é a lista `#folha`, reescrita linha a linha por `createElement` e `textContent`: o texto
 * dos arquivos é dado, nunca marcação.
 *
 * Nos níveis com tranca, o papel fica embaralhado com as letras do próprio cofre, e ao abrir as
 * contas aparecem da esquerda para a direita, em pouco menos de um segundo e meio; com
 * `prefers-reduced-motion`, aparecem de uma vez (RNF-05).
 *
 * Os campos de uma linha ficam lado a lado, sem nada escrito entre eles, e o leitor de tela os
 * juntaria numa palavra só. Por isso o papel legível leva, só para o leitor, o que separa um
 * campo do outro (RNF-05): "usuário:" e "senha:" nas contas, uma vírgula nos outros arquivos.
 */

// @ts-check

/** @typedef {"fechado" | "atacando" | "aberto" | "resistiu" | "erro"} Fase */

/**
 * Diz se quem visita pediu menos movimento.
 *
 * @returns {boolean} Se `prefers-reduced-motion: reduce` vale agora.
 */
export const semMovimento = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Muda a fase da página, que o CSS do cofre lê em `body[data-fase]`.
 *
 * @param {Fase} fase A fase nova.
 * @returns {void}
 */
export const mudarFase = (fase) => {
  document.body.dataset.fase = fase;
};

/**
 * O que o leitor de tela lê antes de cada campo, na ordem dos campos. O primeiro fica sem nada:
 * ele ocupa a linha inteira e já é lido à parte.
 *
 * @type {Readonly<Record<"contas" | "outros", readonly string[]>>}
 */
export const ANTES_DOS_CAMPOS = Object.freeze({
  contas: ["", "usuário: ", ", senha: "],
  outros: ["", "", ", "],
});

/**
 * Escreve o papel dentro do cofre: uma linha por item, o primeiro campo em destaque.
 *
 * @param {readonly (readonly string[])[]} linhas As linhas, cada uma com os seus campos.
 * @param {readonly string[]} [antes=[]] O que só o leitor de tela lê antes de cada campo
 *   (`ANTES_DOS_CAMPOS`); sem nada no papel embaralhado, que não tem o que ler.
 * @param {string} [id="folha"] O `id` da lista que recebe as linhas: o papel dentro do cofre,
 *   ou o que escapa dele no nível 5 (`vazada`).
 * @returns {void}
 */
export const escreverPapel = (linhas, antes = [], id = "folha") => {
  const folha = /** @type {HTMLElement} */ (document.getElementById(id));
  folha.replaceChildren(
    ...linhas.map((campos) => {
      const item = document.createElement("li");
      item.append(
        ...campos.map((valor, k) => {
          const campo = document.createElement(k === 0 ? "b" : "span");
          campo.textContent = valor;
          if (antes[k]) {
            const lido = document.createElement("span");
            lido.className = "oculto";
            lido.textContent = antes[k];
            campo.prepend(lido);
          }
          return campo;
        }),
      );
      return item;
    }),
  );
};

// ---------------------------------------------------------------------------
// O PAPEL EMBARALHADO
// ---------------------------------------------------------------------------

// Quantas letras tem cada campo de uma linha embaralhada e o salto entre uma linha e a seguinte.
const CAMPOS_EMBARALHADOS = [24, 14, 12];
const SALTO_DA_LINHA = 53;
const SALTO_DO_CAMPO = 17;

// A revelação espera a porta começar a abrir e depois leva este tempo, em milissegundos.
const ESPERA_DA_PORTA_MS = 500;
const REVELACAO_MS = 900;

/**
 * Tira `quantas` letras de `letras`, a partir de `salto`, voltando ao começo quando acabam.
 *
 * @param {string} letras As letras do cofre, como o Base64 guardado.
 * @param {number} quantas Quantas letras tirar.
 * @param {number} salto Onde começar.
 * @returns {string} As letras tiradas.
 */
const recortar = (letras, quantas, salto) =>
  Array.from({ length: quantas }, (_, k) => letras[(k + salto) % letras.length]).join("");

/**
 * Escreve o papel embaralhado: quatro linhas com as letras do cofre, sem nenhuma conta legível.
 *
 * @param {string} letras As letras do cofre, como o Base64 guardado.
 * @returns {void}
 */
export const embaralharPapel = (letras) => {
  escreverPapel(
    [0, 1, 2, 3].map((linha) => {
      let salto = linha * SALTO_DA_LINHA;
      return CAMPOS_EMBARALHADOS.map((quantas) => {
        const campo = recortar(letras, quantas, salto);
        salto += quantas;
        return campo;
      });
    }),
  );
};

/**
 * Revela as linhas no papel embaralhado, letra a letra, da esquerda para a direita.
 *
 * Para se a página sai da fase `aberto` antes do fim (a pessoa mudou de escolha). Com
 * `prefers-reduced-motion`, escreve as linhas de uma vez.
 *
 * @param {readonly (readonly string[])[]} linhas As contas que aparecem, cada uma com os campos.
 * @param {string} letras As letras do cofre, que preenchem o que ainda não apareceu.
 * @param {() => void} [aoFim] O que fazer quando as linhas aparecem inteiras, como destacar um
 *   campo; não roda se a revelação para antes.
 * @returns {void}
 */
export const revelarPapel = (linhas, letras, aoFim = () => {}) => {
  const fim = () => {
    escreverPapel(linhas, ANTES_DOS_CAMPOS.contas);
    aoFim();
  };
  if (semMovimento()) {
    fim();
    return;
  }
  const inicio = performance.now();
  const passo = (/** @type {number} */ agora) => {
    if (document.body.dataset.fase !== "aberto") return;
    const feito = Math.max(0, Math.min((agora - inicio - ESPERA_DA_PORTA_MS) / REVELACAO_MS, 1));
    if (feito === 1) {
      fim();
      return;
    }
    escreverPapel(
      linhas.map((campos, l) =>
        campos.map((valor, c) => {
          const n = Math.floor(valor.length * feito);
          const salto = l * SALTO_DA_LINHA + c * SALTO_DO_CAMPO;
          return valor.slice(0, n) + recortar(letras, valor.length - n, salto);
        }),
      ),
    );
    requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
};
