/**
 * @file O cofre de vidro na página: a fase e o papel guardado (spec 002, RF-02).
 *
 * O desenho do cofre é todo CSS (`cofre.css` e `cofres.css`); o que muda com o ataque são duas
 * coisas. A fase da página, em `body[data-fase]` (`fechado`, `atacando`, `aberto`, `resistiu` ou
 * `erro`), decide se a porta gira, se os pinos recuam e o que o visor mostra. O papel dentro do
 * cofre é a lista `#folha`, reescrita linha a linha por `createElement` e `textContent`: o texto
 * dos arquivos é dado, nunca marcação.
 */

// @ts-check

/** @typedef {"fechado" | "atacando" | "aberto" | "resistiu" | "erro"} Fase */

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
 * Escreve o papel dentro do cofre: uma linha por item, o primeiro campo em destaque.
 *
 * @param {readonly (readonly string[])[]} linhas As linhas, cada uma com os seus campos.
 * @returns {void}
 */
export const escreverPapel = (linhas) => {
  const folha = /** @type {HTMLElement} */ (document.getElementById("folha"));
  folha.replaceChildren(
    ...linhas.map((campos) => {
      const item = document.createElement("li");
      item.append(
        ...campos.map((valor, k) => {
          const campo = document.createElement(k === 0 ? "b" : "span");
          campo.textContent = valor;
          return campo;
        }),
      );
      return item;
    }),
  );
};
