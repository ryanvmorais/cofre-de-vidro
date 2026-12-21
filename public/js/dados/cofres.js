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
  sal: "ZLCpX4MVAu/JP7NUjX4vkw==",
  iv: "Tf8CSpaN0jvmanKO",
  cifrado:
    "psWKY2qQWkBX8idsNTIJu/tTFswval4dik5SBi0ZqvB4yU1yMWTfgnbPJ+etaGAWx25k/5x9ZN72YHDaB6g/z42k6kTtneuNCCk1A2a5S6xZp4aRTz2D7sUNLEuR8CKRoiIC1xWrocc2eyp3HIEmV1SeDlLCnxdHVt/5CluVtKgsccDxme/W0iv4p3LMnfbJqfwT3i5Cxa81DS+VwSvMsVYff8fHA/BNLPh5H2cqVWNbxBVPpYlnu/N/fh4fLeqwams4q51+JjCU5ACHNEt96yCVQReIU9OSvbWDb5FOX7GcCLPeMCI=",
  iteracoes: 1000,
});

// O cofre da Dora, do nível 4: Argon2id com 19 MiB, 2 passadas e 1 via, e AES-GCM.
// A senha é a mesma do nível 3, e a lista do ataque a alcança no 237º palpite.
/** @type {Readonly<import("../logica/cifra.js").CofreArgon2idGuardado>} */
export const COFRE_ARGON2ID_DA_DORA = Object.freeze({
  sal: "v5r4SvBTkfCmsprxE3jr/g==",
  iv: "wLS42f8ceF83Mpva",
  cifrado:
    "tui09DnrbL6b8K67hZQt2CnkulqVWoQoc/hyfR016l3rf71YYhYKlYoX/BNUzlYjCIWWm9FR0BBUEREFlNpwAWBJlCHhDLbYDseC3+UJoG2e6fStY5yY8uP8E/VlhrNjOBqdS+HmzpOnakVpLeKGJ78HCy10xptsZJyKILBwho65Xl1fA737s55ZGOM2mj3RTm894LJaoAZT/UGhQysjxSmLAZJPIpXdbvgQcfSEfDvZ0vn5/AvvQQOTt5TdC7L24kNMHHYe3U04PkgHiGcAaqNp6LcA4qi65a2BVIKGw8QmGhU8I8I=",
  memoria: 19456,
  passadas: 2,
  vias: 1,
  bytes: 32,
});

// O cofre do Caio, do nível 4: a mesma tranca, com uma senha de cinco palavras
// sorteadas, que a lista do ataque não alcança.
/** @type {Readonly<import("../logica/cifra.js").CofreArgon2idGuardado>} */
export const COFRE_ARGON2ID_DO_CAIO = Object.freeze({
  sal: "qUDmavqYI40XQLwUAAVkig==",
  iv: "KPmkbItQuvGjmuO/",
  cifrado:
    "7AxtON1aKQ4UhkpPPwaPJrFZpazRCI28YknUBrMgNDGfXrd4ZvhrH1LukjGZoVXqO90kBdYcPRxxxtMMf36qzjKl0kNEkbZlFAfok74+7625fLaBWUfQR8K7i3ysQeH4q0yYMwxZSrVM0SDZKaZYme+uT524nntkJC4ynYPVfW8O7hjtodfMhM8Zse914YdiCCIpDBqsr0HA4KNYFt0W6KuF8+snuG2NCZHWsa5XCFCIUjWYx9GOOpIbj6TWzYs9md8R9bcjMKhCDhqD4Hl1oHmG0dZj6ajjeCJ45/QOoRtMNnMe",
  memoria: 19456,
  passadas: 2,
  vias: 1,
  bytes: 32,
});
