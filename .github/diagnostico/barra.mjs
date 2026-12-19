/* eslint-disable no-undef -- temporário: roda código da página; sai antes do PR */
// A fração das fichas à vista ao abrir /gerenciador a 1280 px, e o estado da barra, com a fonte atrasada ou não.
import { createRequire } from "node:module";
const exigir = createRequire(process.argv[2] + "/package.json");
const pw = exigir("@playwright/test");
const { criarServidor } = await import(
  "file:///" + process.argv[2].replace(/^\//, "") + "/e2e/servidor.mjs"
);
const servidor = criarServidor();
await new Promise((r) => servidor.listen(4197, "127.0.0.1", r));
const N = Number(process.argv[4] ?? 5);
for (const motor of process.argv[3].split(",")) {
  const navegador = await pw[motor].launch();
  for (const atraso of [0, 300]) {
    const casos = {};
    let exemplo;
    for (let k = 0; k < N; k++) {
      const pagina = await navegador.newPage({
        reducedMotion: "reduce",
        viewport: { width: 1280, height: 720 },
      });
      await pagina.addInitScript(() => {
        window.medidas = [];
        const IO = window.IntersectionObserver;
        window.IntersectionObserver = class extends IO {
          constructor(f, o) {
            super((es, ob) => {
              for (const e of es)
                window.medidas.push([
                  e.target.className,
                  +e.intersectionRatio.toFixed(4),
                  [
                    e.intersectionRect.width,
                    e.intersectionRect.height,
                    e.boundingClientRect.width,
                    e.boundingClientRect.height,
                    e.target.offsetWidth,
                    e.target.offsetHeight,
                  ]
                    .map(Math.round)
                    .join("/"),
                  Math.round(e.boundingClientRect.bottom * 10) / 10,
                  innerHeight,
                  Math.round(performance.now()),
                ]);
              f(es, ob);
            }, o);
          }
        };
      });
      if (atraso)
        await pagina.route(/\.woff2$/, async (r) => {
          await new Promise((x) => setTimeout(x, atraso));
          await r.continue();
        });
      await pagina.setViewportSize({ width: 1280, height: 800 });
      await pagina.goto("http://127.0.0.1:4197/gerenciador");
      await pagina.waitForTimeout(700);
      const r = await pagina.evaluate(() => {
        const f = document.querySelector(".fichas").getBoundingClientRect();
        return {
          escondida: document.body.hasAttribute("data-cofre-visivel"),
          topo: f.top,
          base: f.bottom,
          altura: f.height,
          tela: innerHeight,
          rolou: scrollY,
          medidas: window.medidas,
        };
      });
      casos[r.escondida] = (casos[r.escondida] ?? 0) + 1;
      if (!exemplo || !r.escondida) exemplo = r;
      await pagina.close();
    }
    console.log(
      motor,
      "fonte+" + atraso,
      "escondida:",
      JSON.stringify(casos),
      JSON.stringify(exemplo),
    );
  }
  await navegador.close();
}
servidor.close();
