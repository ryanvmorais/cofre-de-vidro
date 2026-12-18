/**
 * @file Os confortos do menu do cabeçalho, em todas as páginas (spec 002, RF-01).
 *
 * O menu funciona sem JavaScript (RF-02): no celular, o painel é um `popover` nativo, aberto pelo
 * botão de três linhas; a partir de 900 px, o "Níveis" é um `<details>` suspenso. Este módulo só
 * acrescenta o que o HTML não faz sozinho: o suspenso fecha com Esc, com um clique fora ou quando
 * o foco sai dele, e no celular o painel já abre com os cinco níveis à vista.
 */

// @ts-check

// ---------------------------------------------------------------------------
// ELEMENTOS
// ---------------------------------------------------------------------------

const menu = /** @type {HTMLElement} */ (document.getElementById("menu"));
const niveis = /** @type {HTMLDetailsElement} */ (menu.querySelector(".niveis"));
const resumo = /** @type {HTMLElement} */ (niveis.querySelector("summary"));

// A mesma largura em que o CSS troca o painel do celular pelos itens em linha.
const suspenso = matchMedia("(min-width: 900px)");

// ---------------------------------------------------------------------------
// CELULAR: O PAINEL
// ---------------------------------------------------------------------------

// No painel do celular, os cinco níveis já aparecem abertos; ao fechar, o "Níveis" fecha junto.
menu.addEventListener("beforetoggle", (evento) => {
  if (evento.target === menu) {
    niveis.open = /** @type {ToggleEvent} */ (evento).newState === "open";
  }
});

// Ao cruzar os 900 px, nenhum dos dois menus fica aberto no leiaute do outro.
suspenso.addEventListener("change", () => {
  niveis.open = false;
  if (menu.matches(":popover-open")) menu.hidePopover();
});

// ---------------------------------------------------------------------------
// DESKTOP: O SUSPENSO "NÍVEIS"
// ---------------------------------------------------------------------------

// Um clique em qualquer lugar fora do suspenso o fecha.
document.addEventListener("click", (evento) => {
  if (suspenso.matches && !niveis.contains(/** @type {Node} */ (evento.target))) {
    niveis.open = false;
  }
});

// O Tab que sai do suspenso o fecha, para ele não ficar aberto sobre o conteúdo.
niveis.addEventListener("focusout", (evento) => {
  const destino = /** @type {Node | null} */ (evento.relatedTarget);
  if (suspenso.matches && destino && !niveis.contains(destino)) niveis.open = false;
});

// O Esc fecha o suspenso e devolve o foco ao "Níveis", de onde a pessoa partiu.
niveis.addEventListener("keydown", (evento) => {
  if (evento.key !== "Escape" || !suspenso.matches || !niveis.open) return;
  niveis.open = false;
  resumo.focus();
});
