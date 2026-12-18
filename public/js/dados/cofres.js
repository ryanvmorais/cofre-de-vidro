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
  sal: "JWkmyCLmU8ey49CU25yt0g==",
  iv: "WHa0Yipk+cTVOhaK",
  cifrado:
    "Ns9rw1/mSG3UbNd7khzd32e7cZfnecTe+aH0JPkyxrFf6Tu4e7rdEHRSjjnw6lKWkPE3J4YwKyM6qciI8zXQtjvg8D0FmN/DaDIYqLKe5y/W0L4gHEh8nWG4MmeC0orInpCNcH0aX1gqOmoiUy9mckg0UJiaFxzFsVBzos2Q4xDUG/UO8pACP1R4EjBBorMQEDDOwP//YfAG7yXKPJqkVVweYuVfuA0JR9WvNs6WGoT3gConCPDVhF754b+yhlNnRyfRuALONDSMhO02nSxkQi3SCpQb43IKrtE5ZH2jU2x5MgdIMFc=",
  iteracoes: 1000,
});

// O cofre da Dora, do nível 4: Argon2id com 19 MiB, 2 passadas e 1 via, e AES-GCM.
// A senha é a mesma do nível 3, e a lista do ataque a alcança no 237º palpite.
/** @type {Readonly<import("../logica/cifra.js").CofreArgon2idGuardado>} */
export const COFRE_ARGON2ID_DA_DORA = Object.freeze({
  sal: "02o3Ygdzj7uaXEOcpRX6LA==",
  iv: "+1aW7w9zq3pQlUt8",
  cifrado:
    "BTWp7J/RaFU7VFQToAM7Ygr89dGBFUzo8xNvq5Vr6U7f/PQupE6QaT0xUD1r5V/+jvJtm/lcC4+Rt4j9ZqDyh53YR/pXl0z2PIsk8azmgEpuk1zwXTNijnnRyxW1fhJdTOfyfuCPkyBqWZLfpCEKw0k6U6euYOZnwAsVQkTn5DeG2YsFEl5q2xWoLEwtLCJsIJbsY+W1kT0Hb21/NqiswIpLaWdKWgZrgFuTfHlmy729x3STxxUBGNyQyM5TQeYJpY26Ur5+kDxE0c2atjF3zz2M1I56LoOcxAKZIlAaWluMBWesP1A=",
  memoria: 19456,
  passadas: 2,
  vias: 1,
  bytes: 32,
});

// O cofre do Caio, do nível 4: a mesma tranca, com uma senha de cinco palavras
// sorteadas, que a lista do ataque não alcança.
/** @type {Readonly<import("../logica/cifra.js").CofreArgon2idGuardado>} */
export const COFRE_ARGON2ID_DO_CAIO = Object.freeze({
  sal: "DNmLrGtpdjipUeN0phINRA==",
  iv: "1jFXj9xgkAC5n76P",
  cifrado:
    "VvuePnLPWfTrXKNLKtJDy3riWsX41YPPrPVE6MKiTSMIoRdayTfuy9hWbqwdcXJxX3LCRRXXUqGsn8cJOmXG62mg41L8ef6WuvrzPEOUBWc4sjDWtxDg06YHwxskYPOxmUf+lyvsX5UwNiRgSnv8asUIemRqPPsy2i99WI6rGAi+Tgea5hl+gNbJptvy5vGBcZ0GdIZI3oMqytAksFHLV6VGZaugs5PB8QZsj0/cRchL7QI4PBU8I0R0VvpUuubRRu1YJInFdn1prRZtNRINQq4eyrRhEbMX2horgmYwPVS6HLQt",
  memoria: 19456,
  passadas: 2,
  vias: 1,
  bytes: 32,
});
