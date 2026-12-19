/* eslint-disable no-undef -- temporário: roda código da página; sai antes do PR */
// Mede, num motor, o intervalo entre quadros parado e em ataque, o ataque e a câmera lenta.
import { createRequire } from "node:module";
const exigir = createRequire(process.argv[2] + "/package.json");
const pw = exigir("@playwright/test");
const { criarServidor } = await import(
  "file:///" + process.argv[2].replace(/^\//, "") + "/e2e/servidor.mjs"
);
const servidor = criarServidor();
await new Promise((r) => servidor.listen(4199, "127.0.0.1", r));
const mediana = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];

for (const motor of process.argv.slice(3)) {
  const navegador = await pw[motor].launch();
  for (const movimento of ["no-preference", "reduce"]) {
    const pagina = await navegador.newPage({
      reducedMotion: movimento,
      viewport: { width: 1280, height: 720 },
    });
    await pagina.goto("http://127.0.0.1:4199/nivel-3");
    await pagina.getByLabel("1, 12, 123 e 1234").check();
    const quadros = (n) =>
      pagina.evaluate(async (n) => {
        const t = [];
        let a = await new Promise(requestAnimationFrame);
        for (let i = 0; i < n; i++) {
          const b = await new Promise(requestAnimationFrame);
          t.push(b - a);
          a = b;
        }
        return t;
      }, n);
    const parado = mediana(await quadros(30));
    // PBKDF2 + AES de verdade, sem ceder a vez: quanto custa um palpite.
    const palpite = await pagina.evaluate(async () => {
      const { abrirCofre, lerCofre } = await import("/js/logica/cifra.js");
      const { COFRE_DA_DORA } = await import("/js/dados/cofres.js");
      const c = lerCofre(COFRE_DA_DORA);
      const i = performance.now();
      for (let n = 0; n < 60; n++) await abrirCofre("x" + n, c);
      return (performance.now() - i) / 60;
    });
    const tempos = await pagina.evaluate(
      () =>
        new Promise((resolver) => {
          const inicio = performance.now();
          let camera = 0,
            quadros = 0,
            vivo = true;
          const conta = () => {
            quadros++;
            if (vivo) requestAnimationFrame(conta);
          };
          requestAnimationFrame(conta);
          let noInicio = 0;
          new MutationObserver(() => {
            if (document.getElementById("contagem").textContent.startsWith("Palpite") && !camera) {
              camera = performance.now();
              noInicio = quadros;
            }
          }).observe(document.getElementById("contagem"), {
            childList: true,
            characterData: true,
            subtree: true,
          });
          new MutationObserver(() => {
            if (document.body.dataset.fase === "atacando") return;
            vivo = false;
            const fim = performance.now();
            resolver({
              ataque: camera - inicio,
              camera: fim - camera,
              quadrosNoAtaque: noInicio,
              quadrosNaCamera: quadros - noInicio,
              msPorQuadroNaCamera: (fim - camera) / (quadros - noInicio),
              status: document.getElementById("status").textContent,
            });
          }).observe(document.body, { attributes: true, attributeFilter: ["data-fase"] });
          document.getElementById("acao").click();
        }),
    );
    console.log(
      motor,
      movimento,
      JSON.stringify({ quadroParado: parado, msPorPalpite: palpite, ...tempos }, (k, v) =>
        typeof v === "number" ? Math.round(v * 10) / 10 : v,
      ),
    );
    await pagina.close();
  }
  await navegador.close();
}
servidor.close();
