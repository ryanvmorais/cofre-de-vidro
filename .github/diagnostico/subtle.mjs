// Custo de cada chamada da Web Crypto, num motor, com 1, 1.000 e 100.000 iterações.
import { createRequire } from "node:module";
const exigir = createRequire(process.argv[2] + "/package.json");
const pw = exigir("@playwright/test");
const { criarServidor } = await import(
  "file:///" + process.argv[2].replace(/^\//, "") + "/e2e/servidor.mjs"
);
const servidor = criarServidor();
await new Promise((r) => servidor.listen(4198, "127.0.0.1", r));
for (const motor of process.argv.slice(3)) {
  const navegador = await pw[motor].launch();
  const pagina = await navegador.newPage();
  for (const caminho of ["/licencas", "/nivel-3"]) {
    await pagina.goto("http://127.0.0.1:4198" + caminho);
    const r = await pagina.evaluate(async () => {
      const s = crypto.subtle;
      const sal = new Uint8Array(16),
        iv = new Uint8Array(12);
      const medir = async (n, f) => {
        await f();
        const i = performance.now();
        for (let k = 0; k < n; k++) await f();
        return Math.round(((performance.now() - i) / n) * 100) / 100;
      };
      const base = await s.importKey("raw", new Uint8Array(8), "PBKDF2", false, [
        "deriveKey",
        "deriveBits",
      ]);
      const pb = (iterations) => ({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations });
      const aes = await s.deriveKey(pb(1), base, { name: "AES-GCM", length: 256 }, false, [
        "encrypt",
        "decrypt",
      ]);
      const cif = await s.encrypt({ name: "AES-GCM", iv }, aes, new Uint8Array(200));
      const ruim = new Uint8Array(cif);
      ruim[0] ^= 1;
      const paralelo = async () => {
        const i = performance.now();
        await Promise.all(Array.from({ length: 50 }, () => s.deriveBits(pb(1000), base, 256)));
        return Math.round(((performance.now() - i) / 50) * 100) / 100;
      };
      const canal = new MessageChannel();
      return {
        promessa: await medir(200, async () => {}),
        digest: await medir(50, () => s.digest("SHA-256", sal)),
        importKey: await medir(50, () =>
          s.importKey("raw", new Uint8Array(8), "PBKDF2", false, ["deriveKey"]),
        ),
        bits1: await medir(50, () => s.deriveBits(pb(1), base, 256)),
        bits1000: await medir(50, () => s.deriveBits(pb(1000), base, 256)),
        bits100mil: await medir(5, () => s.deriveBits(pb(100000), base, 256)),
        deriveKey1000: await medir(50, () =>
          s.deriveKey(pb(1000), base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]),
        ),
        decryptRuim: await medir(50, () =>
          s.decrypt({ name: "AES-GCM", iv }, aes, ruim).catch(() => null),
        ),
        paralelo50bits1000: await paralelo(),
        mensagem: await medir(
          50,
          () =>
            new Promise((r) => {
              canal.port1.onmessage = r;
              canal.port2.postMessage(0);
            }),
        ),
        timeout0: await medir(50, () => new Promise((r) => setTimeout(r, 0))),
      };
    });
    console.log(motor, caminho, JSON.stringify(r));
  }
  await navegador.close();
}
servidor.close();
