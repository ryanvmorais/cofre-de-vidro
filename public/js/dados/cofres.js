/**
 * @file Os cofres fictícios do site, em Base64 (spec 002, ADR-6).
 *
 * Gerado por `python/gerar_cofres.py`: não edite à mão. Sal e IV são sorteados a cada geração.
 * As senhas mestras não estão aqui: o ataque da página as descobre, e `test/cofres.test.js` abre
 * cada cofre com a dele.
 */

// @ts-check

// O cofre da Dora, do nível 3: PBKDF2-SHA-256 com 1.000 iterações e AES-GCM.
/** @type {Readonly<import("../logica/cifra.js").CofreGuardado>} */
export const COFRE_DA_DORA = Object.freeze({
  sal: "1QdJTa2NlvdUcsfQgwnOGQ==",
  iv: "zc+SB+fpgDeiYKS6",
  cifrado:
    "LM3T1yyi9ow8aCqytOXm1GMlLcm9DqY904jSVnFzst4OOBTpq0jir8mzhqpfngau2vhNut21BtP43sFwNpZp54DFBMy3phRnJEzeZ84yST+3F53X7NWumrwqsw38wMq3ohtUu57PbFX5ivQdV1TDKg/GDCqav4xr1+qLpcw7ohJPhb1vcQ6XEbzEUpWkOSlauAJa2ymKKTTZ6UZPYIjnZF9iW7GMiwvvWW/8RfDmsuxwTDTEM+66rl8G/TwDONL92MueBINAuM9ygRIvkW/jJHTevT3DE2iEcWjVwgz3/Pm8YKnqlDI=",
  iteracoes: 1000,
});
