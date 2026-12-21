"""
Gera os cofres fictícios do site em `public/js/dados/cofres.js` (spec 002, ADR-6).

São três cofres, todos com as contas cifradas por AES-GCM; muda a derivação da chave:

- o da Dora, do nível 3, com PBKDF2-SHA-256 e 1.000 iterações, o erro que o trecho
  `codigos/nivel_3/erro.py` mostra;
- o da Dora, do nível 4, com Argon2id (19 MiB, 2 passadas, 1 via), a correção do mesmo trecho
  `codigos/nivel_3/correcao.py`, e a mesma senha mestra, que a lista do ataque ainda alcança;
- o do Caio, do nível 4, com o mesmo Argon2id e uma senha de cinco palavras sorteadas, que a lista
  não alcança.

Sal e IV são sorteados a cada execução, então rodar de novo muda o arquivo inteiro, e também o
papel embaralhado que o `public/nivel-3.html` traz escrito para quem está sem JavaScript, feito
das letras do cifrado da Dora: o `e2e/nivel-3.spec.js` reprova o papel velho. As senhas
mestras não vão para o arquivo: o ataque da página descobre a da Dora, e o `test/cofres.test.js`
abre cada cofre com a dele para provar que o Python e o navegador concordam.

Uso, dentro de `python/`::

    uv run python gerar_cofres.py

O arquivo sai no formato do Prettier do repositório; `pnpm format:check` confere.
"""

import json
import os
from base64 import b64encode
from hashlib import pbkdf2_hmac
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.argon2 import Argon2id

# ---------------------------------------------------------------------------
# Dados
# ---------------------------------------------------------------------------


# O módulo que a página importa, a partir de `python/`: o caminho não depende de onde se roda.
SAIDA = Path(__file__).parent.parent / "public" / "js" / "dados" / "cofres.js"

# A senha mestra da Dora: uma palavra comum com final previsível, que a lista dos níveis 3 e 4
# alcança.
SENHA_DA_DORA = "girassol123"

# A do Caio: cinco palavras sorteadas, fora de qualquer lista de palavras com final.
SENHA_DO_CAIO = "varanda-tijolo-neblina-garfo-apito"

# As iterações do erro que o nível 3 ataca, as mesmas do trecho `codigos/nivel_3/erro.py`.
ITERACOES = 1_000

# O Argon2id do nível 4, o mesmo do trecho `codigos/nivel_3/correcao.py`: memória em KiB
# (19 MiB), passadas pela memória, vias paralelas e o tamanho da chave em bytes.
ARGON2ID = {"memoria": 19_456, "passadas": 2, "vias": 1, "bytes": 32}

# As quatro contas de cada um, as mesmas da página: conta, usuário e senha. Todas inventadas.
CONTAS_DA_DORA = [
    ["Banco Girândola", "dora.exemplo", "Lua-cheia-47"],
    ["Correio Pombal", "dora@example.com", "cafe.com.bolo"],
    ["Loja Tamanduá", "dora.exemplo", "Meia9furada"],
    ["Rede Varanda", "doradoexemplo", "rede&sombra22"],
]
CONTAS_DO_CAIO = [
    ["Banco Girândola", "caio.exemplo", "Trem&bala-19"],
    ["Correio Pombal", "caio@example.com", "pao.na.chapa"],
    ["Loja Tamanduá", "caio.exemplo", "Bota7molhada"],
    ["Rede Varanda", "caiodoexemplo", "vento#sul31"],
]

# A largura de linha do Prettier do repositório.
LARGURA = 100

# O cabeçalho do módulo gerado: avisa que é gerado e por quem, como pede o estilo do repositório.
CABECALHO = """\
/**
 * @file Os cofres fictícios do site, em Base64 (spec 002, ADR-6).
 *
 * Gerado por `python/gerar_cofres.py`: não edite à mão. Sal e IV são sorteados a cada geração.
 * As senhas mestras não estão aqui: o ataque da página as descobre, e `test/cofres.test.js` abre
 * cada cofre com a dele.
 */

// @ts-check
"""


# ---------------------------------------------------------------------------
# Geração
# ---------------------------------------------------------------------------


def cifrar(chave: bytes, contas: list[list[str]]) -> tuple[bytes, bytes]:
    """
    Cifra as contas com AES-GCM e confere que a mesma chave as abre.

    Args:
        chave (bytes): a chave de 32 bytes, já derivada da senha mestra.
        contas (list[list[str]]): as contas, cada uma com conta, usuário e senha.

    Returns:
        tuple[bytes, bytes]: o IV sorteado e as contas cifradas, com a etiqueta no fim.

    Raises:
        RuntimeError: se o cofre não abre com a própria chave.
    """
    iv = os.urandom(12)
    conteudo = json.dumps(contas, ensure_ascii=False).encode()
    cifrado = AESGCM(chave).encrypt(iv, conteudo, None)
    # A volta, antes de gravar: um cofre que não abre com a própria senha não sai daqui.
    if AESGCM(chave).decrypt(iv, cifrado, None) != conteudo:
        raise RuntimeError("o cofre não abriu com a própria senha")
    return iv, cifrado


def em_base64(sal: bytes, iv: bytes, cifrado: bytes) -> dict[str, str]:
    """
    Escreve os bytes do cofre em Base64, como a página os lê.

    Args:
        sal (bytes): o sal da derivação.
        iv (bytes): o IV do AES-GCM.
        cifrado (bytes): as contas cifradas.

    Returns:
        dict[str, str]: o sal, o IV e o cifrado, em Base64.
    """
    return {
        nome: b64encode(valor).decode()
        for nome, valor in [("sal", sal), ("iv", iv), ("cifrado", cifrado)]
    }


def trancar_com_pbkdf2(senha: str, contas: list[list[str]], iteracoes: int) -> dict[str, str]:
    """
    Cifra as contas com AES-GCM e a chave derivada da senha pelo PBKDF2-SHA-256.

    Args:
        senha (str): a senha mestra.
        contas (list[list[str]]): as contas, cada uma com conta, usuário e senha.
        iteracoes (int): quantas iterações o PBKDF2 faz.

    Returns:
        dict[str, str]: o sal, o IV e o cifrado, em Base64.
    """
    sal = os.urandom(16)
    chave = pbkdf2_hmac("sha256", senha.encode(), sal, iteracoes)
    return em_base64(sal, *cifrar(chave, contas))


def trancar_com_argon2id(senha: str, contas: list[list[str]]) -> dict[str, str]:
    """
    Cifra as contas com AES-GCM e a chave derivada da senha pelo Argon2id de `ARGON2ID`.

    Args:
        senha (str): a senha mestra.
        contas (list[list[str]]): as contas, cada uma com conta, usuário e senha.

    Returns:
        dict[str, str]: o sal, o IV e o cifrado, em Base64.
    """
    sal = os.urandom(16)
    kdf = Argon2id(
        salt=sal,
        length=ARGON2ID["bytes"],
        iterations=ARGON2ID["passadas"],
        lanes=ARGON2ID["vias"],
        memory_cost=ARGON2ID["memoria"],
    )
    return em_base64(sal, *cifrar(kdf.derive(senha.encode()), contas))


def propriedade(nome: str, valor: str) -> str:
    """
    Escreve uma propriedade do objeto como o Prettier a escreve.

    Args:
        nome (str): o nome da propriedade.
        valor (str): o valor, já em JavaScript.

    Returns:
        str: a linha, ou duas linhas quando o valor não cabe ao lado do nome.
    """
    linha = f"  {nome}: {valor},"
    if len(linha) <= LARGURA:
        return linha
    return f"  {nome}:\n    {valor},"


def exportar(comentario: str, nome: str, tipo: str, campos: dict[str, str | int]) -> str:
    """
    Escreve um cofre como uma constante exportada e congelada.

    Args:
        comentario (str): o comentário acima da constante, já com `//` em cada linha.
        nome (str): o nome da constante.
        tipo (str): o typedef de `logica/cifra.js` que descreve o cofre.
        campos (dict[str, str | int]): os campos do cofre; texto vira texto em JavaScript.

    Returns:
        str: o bloco da constante, com o comentário e o tipo.
    """
    corpo = "\n".join(propriedade(campo, json.dumps(valor)) for campo, valor in campos.items())
    return (
        f"{comentario}\n"
        f'/** @type {{Readonly<import("../logica/cifra.js").{tipo}>}} */\n'
        f"export const {nome} = Object.freeze({{\n{corpo}\n}});\n"
    )


def escrever() -> str:
    """
    Tranca os três cofres e monta o módulo `cofres.js`.

    Returns:
        str: o conteúdo do arquivo.
    """
    blocos = [
        exportar(
            "// O cofre da Dora, do nível 3: PBKDF2-SHA-256 com 1.000 iterações e AES-GCM.",
            "COFRE_DA_DORA",
            "CofreGuardado",
            {
                **trancar_com_pbkdf2(SENHA_DA_DORA, CONTAS_DA_DORA, ITERACOES),
                "iteracoes": ITERACOES,
            },
        ),
        exportar(
            "// O cofre da Dora, do nível 4: Argon2id com 19 MiB, 2 passadas e 1 via, e AES-GCM.\n"
            "// A senha é a mesma do nível 3, e a lista do ataque a alcança no 237º palpite.",
            "COFRE_ARGON2ID_DA_DORA",
            "CofreArgon2idGuardado",
            {**trancar_com_argon2id(SENHA_DA_DORA, CONTAS_DA_DORA), **ARGON2ID},
        ),
        exportar(
            "// O cofre do Caio, do nível 4: a mesma tranca, com uma senha de cinco palavras\n"
            "// sorteadas, que a lista do ataque não alcança.",
            "COFRE_ARGON2ID_DO_CAIO",
            "CofreArgon2idGuardado",
            {**trancar_com_argon2id(SENHA_DO_CAIO, CONTAS_DO_CAIO), **ARGON2ID},
        ),
    ]
    return f"{CABECALHO}\n" + "\n".join(blocos)


def main() -> None:
    """Gera os três cofres e grava `public/js/dados/cofres.js`."""
    SAIDA.write_text(escrever(), encoding="utf-8", newline="\n")
    print(f"{SAIDA.name} gerado: os três cofres abriram com a própria senha")


if __name__ == "__main__":
    main()
