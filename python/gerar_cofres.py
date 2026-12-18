"""
Gera os cofres fictícios do site em `public/js/dados/cofres.js` (spec 002, ADR-6).

O cofre da Dora, do nível 3, guarda as quatro contas dela cifradas com AES-GCM, com a chave
derivada da senha mestra pelo PBKDF2-SHA-256 com 1.000 iterações: o mesmo erro que o trecho
`codigos/nivel_3/erro.py` mostra. Sal e IV são sorteados a cada execução, então rodar de novo
muda o arquivo inteiro. A senha mestra não vai para o arquivo: o ataque da página a descobre, e o
`test/cofres.test.js` abre o cofre com ela para provar que o Python e o navegador concordam.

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

# ---------------------------------------------------------------------------
# Dados
# ---------------------------------------------------------------------------


# O módulo que a página importa, a partir de `python/`: o caminho não depende de onde se roda.
SAIDA = Path(__file__).parent.parent / "public" / "js" / "dados" / "cofres.js"

# A senha mestra da Dora: uma palavra comum com final previsível, que a lista do nível 3 alcança,
# e as iterações do erro que o nível ataca, as mesmas do trecho `codigos/nivel_3/erro.py`.
SENHA_DA_DORA = "girassol123"
ITERACOES = 1_000

# As quatro contas da Dora, as mesmas da página: conta, usuário e senha. Todas inventadas.
CONTAS_DA_DORA = [
    ["Banco Girândola", "dora.exemplo", "Lua-cheia-47"],
    ["Correio Pombal", "dora@exemplo.com", "cafe.com.bolo"],
    ["Loja Tamanduá", "dora.exemplo", "Meia9furada"],
    ["Rede Varanda", "doradoexemplo", "rede&sombra22"],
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
    sal, iv = os.urandom(16), os.urandom(12)
    chave = pbkdf2_hmac("sha256", senha.encode(), sal, iteracoes)
    conteudo = json.dumps(contas, ensure_ascii=False).encode()
    cifrado = AESGCM(chave).encrypt(iv, conteudo, None)
    # A volta, antes de gravar: um cofre que não abre com a própria senha não sai daqui.
    if AESGCM(chave).decrypt(iv, cifrado, None) != conteudo:
        raise RuntimeError("o cofre não abriu com a própria senha")
    return {
        nome: b64encode(valor).decode()
        for nome, valor in [("sal", sal), ("iv", iv), ("cifrado", cifrado)]
    }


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


def escrever(cofre: dict[str, str], iteracoes: int) -> str:
    """
    Monta o módulo `cofres.js` com o cofre da Dora.

    Args:
        cofre (dict[str, str]): o sal, o IV e o cifrado, em Base64.
        iteracoes (int): quantas iterações o PBKDF2 faz.

    Returns:
        str: o conteúdo do arquivo.
    """
    linhas = [propriedade(nome, json.dumps(valor)) for nome, valor in cofre.items()]
    linhas.append(propriedade("iteracoes", str(iteracoes)))
    corpo = "\n".join(linhas)
    return (
        f"{CABECALHO}\n"
        "// O cofre da Dora, do nível 3: PBKDF2-SHA-256 com 1.000 iterações e AES-GCM.\n"
        '/** @type {Readonly<import("../logica/cifra.js").CofreGuardado>} */\n'
        f"export const COFRE_DA_DORA = Object.freeze({{\n{corpo}\n}});\n"
    )


def main() -> None:
    """Gera o cofre da Dora e grava `public/js/dados/cofres.js`."""
    cofre = trancar_com_pbkdf2(SENHA_DA_DORA, CONTAS_DA_DORA, ITERACOES)
    SAIDA.write_text(escrever(cofre, ITERACOES), encoding="utf-8", newline="\n")
    print(f"{SAIDA.name} gerado: o cofre da Dora abriu com a própria senha")


if __name__ == "__main__":
    main()
