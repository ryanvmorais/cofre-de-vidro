"""
Executa os trechos de Python que as páginas mostram e confere o que cada um deixa.

Cada nível tem um `erro.py` e um `correcao.py` em `codigos/`, iguais caractere por caractere ao
que a página mostra (spec 002, RF-04). O trecho não confere nada sozinho (ADR-12): este teste o
roda com `runpy`, numa pasta temporária, e inspeciona o que ele deixou: os arquivos que gravou
(nível 1), as variáveis que criou (níveis 2 a 4) ou a função `preencher` que definiu (nível 5). O
erro tem de deixar a senha legível, ou legível sem chave nenhuma, ou aberta pela chave barata que o
atacante deriva, ou aceitar o arquivo adulterado, ou digitar a senha na página falsa; a correção,
não.

Isolamento: cada teste roda numa pasta temporária própria (`tmp_path`, com `chdir`), e os
trechos recebem por `init_globals` as variáveis que a página já apresentou (`contas`, `chave`).
Contas e senhas são as inventadas do site.
"""

import os
import re
import runpy
from base64 import b64decode
from hashlib import pbkdf2_hmac
from pathlib import Path
from typing import Any

import pytest
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers import Cipher
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.ciphers.algorithms import AES
from cryptography.hazmat.primitives.ciphers.modes import CTR
from cryptography.hazmat.primitives.kdf.argon2 import Argon2id

# ---------------------------------------------------------------------------
# Dados
# ---------------------------------------------------------------------------


CODIGOS = Path(__file__).parent / "codigos"

# As quatro contas da Dora, as mesmas da página: conta, usuário e senha.
CONTAS = [
    ("Banco Girândola", "dora.exemplo", "Lua-cheia-47"),
    ("Correio Pombal", "dora@exemplo.com", "cafe.com.bolo"),
    ("Loja Tamanduá", "dora.exemplo", "Meia9furada"),
    ("Rede Varanda", "doradoexemplo", "rede&sombra22"),
]
SENHAS = [senha.encode() for _, _, senha in CONTAS]
TEXTO_DAS_CONTAS = "\n".join(
    f"{conta}; usuário: {usuario}; senha: {senha}" for conta, usuario, senha in CONTAS
)


# ---------------------------------------------------------------------------
# Ajudantes
# ---------------------------------------------------------------------------


def executar(
    trecho: Path, pasta: Path, monkeypatch: pytest.MonkeyPatch, **globais: object
) -> dict[str, Any]:
    """
    Roda um trecho dentro de `pasta`, com as variáveis que a página já apresentou.

    Args:
        trecho (Path): o arquivo `.py` do trecho.
        pasta (Path): a pasta onde o trecho grava os arquivos dele.
        monkeypatch (pytest.MonkeyPatch): desfaz o `chdir` no fim do teste.
        **globais (object): as variáveis que o trecho usa sem definir.

    Returns:
        dict[str, Any]: as variáveis do trecho depois de rodar, como `guardado` e `lido`.
    """
    monkeypatch.chdir(pasta)
    return runpy.run_path(str(trecho), init_globals=globais)


def senhas_legiveis(pasta: Path) -> list[bytes]:
    """
    Procura, byte a byte, cada senha da Dora em todo arquivo que ficou na pasta.

    Args:
        pasta (Path): a pasta onde o trecho rodou.

    Returns:
        list[bytes]: as senhas achadas em algum arquivo, sem repetição, na ordem de `SENHAS`.
    """
    conteudos = [arquivo.read_bytes() for arquivo in pasta.rglob("*") if arquivo.is_file()]
    return [senha for senha in SENHAS if any(senha in conteudo for conteudo in conteudos)]


# ---------------------------------------------------------------------------
# Nível 1: texto puro e AES-GCM
# ---------------------------------------------------------------------------


def test_nivel_1_erro_deixa_todas_as_senhas_legiveis(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Também é o controle positivo da busca: ela acha as quatro senhas quando estão lá.
    executar(CODIGOS / "nivel_1" / "erro.py", tmp_path, monkeypatch, contas=TEXTO_DAS_CONTAS)

    assert senhas_legiveis(tmp_path) == SENHAS


def test_nivel_1_correcao_nao_deixa_senha_legivel(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    chave = AESGCM.generate_key(bit_length=256)

    executar(
        CODIGOS / "nivel_1" / "correcao.py",
        tmp_path,
        monkeypatch,
        contas=TEXTO_DAS_CONTAS,
        chave=chave,
    )

    assert senhas_legiveis(tmp_path) == []


def test_nivel_1_correcao_guarda_as_contas_que_a_chave_abre(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Sem isto, um trecho que gravasse lixo, ou nada, passaria no teste acima.
    chave = AESGCM.generate_key(bit_length=256)

    executar(
        CODIGOS / "nivel_1" / "correcao.py",
        tmp_path,
        monkeypatch,
        contas=TEXTO_DAS_CONTAS,
        chave=chave,
    )

    guardado = (tmp_path / "contas.cofre").read_bytes()
    iv, cofre = guardado[:12], guardado[12:]
    assert AESGCM(chave).decrypt(iv, cofre, None).decode() == TEXTO_DAS_CONTAS


def test_nivel_1_correcao_sorteia_um_iv_por_arquivo(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Com a mesma chave, o AES-GCM só protege se o IV nunca se repete.
    chave = AESGCM.generate_key(bit_length=256)
    ivs = []
    for _ in range(2):
        executar(
            CODIGOS / "nivel_1" / "correcao.py",
            tmp_path,
            monkeypatch,
            contas=TEXTO_DAS_CONTAS,
            chave=chave,
        )
        ivs.append((tmp_path / "contas.cofre").read_bytes()[:12])

    assert ivs[0] != ivs[1]


# ---------------------------------------------------------------------------
# Nível 2: Base64 e AES-GCM
# ---------------------------------------------------------------------------


# O nível 2 guarda os bytes do arquivo das contas, como o trecho mostra.
BYTES_DAS_CONTAS = TEXTO_DAS_CONTAS.encode()


def senhas_em(dados: bytes) -> list[bytes]:
    """
    Procura, byte a byte, cada senha da Dora em `dados`.

    Args:
        dados (bytes): o que o trecho guardou ou leu.

    Returns:
        list[bytes]: as senhas achadas, na ordem de `SENHAS`.
    """
    return [senha for senha in SENHAS if senha in dados]


def test_nivel_2_erro_esconde_as_senhas_de_quem_olha(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # O disfarce funciona contra os olhos: é a pré-condição do teste seguinte, que o desfaz.
    globais = executar(
        CODIGOS / "nivel_2" / "erro.py", tmp_path, monkeypatch, contas=BYTES_DAS_CONTAS
    )

    assert senhas_em(globais["guardado"]) == []


def test_nivel_2_erro_desfeito_sem_chave_mostra_todas_as_senhas(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    globais = executar(
        CODIGOS / "nivel_2" / "erro.py", tmp_path, monkeypatch, contas=BYTES_DAS_CONTAS
    )

    # Quem só tem o que foi guardado desfaz sem pedir nada, como o próprio trecho faz.
    assert senhas_em(b64decode(globais["guardado"])) == SENHAS
    assert globais["lido"] == BYTES_DAS_CONTAS


def test_nivel_2_correcao_nao_deixa_senha_legivel(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    chave = AESGCM.generate_key(bit_length=256)

    globais = executar(
        CODIGOS / "nivel_2" / "correcao.py",
        tmp_path,
        monkeypatch,
        contas=BYTES_DAS_CONTAS,
        chave=chave,
    )

    assert senhas_em(globais["guardado"]) == []


def test_nivel_2_correcao_abre_com_a_chave_e_recusa_outra(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Sem isto, um trecho que guardasse lixo passaria no teste acima.
    chave = AESGCM.generate_key(bit_length=256)

    globais = executar(
        CODIGOS / "nivel_2" / "correcao.py",
        tmp_path,
        monkeypatch,
        contas=BYTES_DAS_CONTAS,
        chave=chave,
    )

    assert globais["lido"] == BYTES_DAS_CONTAS
    outra = AESGCM.generate_key(bit_length=256)
    with pytest.raises(InvalidTag):
        AESGCM(outra).decrypt(globais["iv"], globais["guardado"], None)


def test_nivel_2_correcao_sorteia_um_iv_por_arquivo(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    chave = AESGCM.generate_key(bit_length=256)
    um, outro = (
        executar(
            CODIGOS / "nivel_2" / "correcao.py",
            tmp_path,
            monkeypatch,
            contas=BYTES_DAS_CONTAS,
            chave=chave,
        )["iv"]
        for _ in range(2)
    )

    assert len(um) == 12
    assert um != outro


# ---------------------------------------------------------------------------
# Nível 3: PBKDF2 com 1.000 iterações e Argon2id
# ---------------------------------------------------------------------------


# A senha mestra da Dora, a mesma do cofre do nível 3.
SENHA_MESTRA = "girassol123"


def globais_do_nivel_3() -> dict[str, Any]:
    """
    Monta as variáveis que os trechos do nível 3 usam sem definir.

    Returns:
        dict[str, Any]: a senha, o sal e o IV sorteados, as contas e a classe do AES-GCM.
    """
    return {
        "senha": SENHA_MESTRA,
        "sal": os.urandom(16),
        "iv": os.urandom(12),
        "contas": BYTES_DAS_CONTAS,
        "AESGCM": AESGCM,
    }


def chave_barata(sal: bytes) -> bytes:
    """
    Deriva a chave como o atacante do nível 3: PBKDF2-SHA-256 com 1.000 iterações.

    Args:
        sal (bytes): o sal do cofre.

    Returns:
        bytes: a chave de 32 bytes.
    """
    return pbkdf2_hmac("sha256", SENHA_MESTRA.encode(), sal, 1_000)


def test_nivel_3_erro_abre_com_a_chave_barata_do_atacante(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    globais = globais_do_nivel_3()

    saida = executar(CODIGOS / "nivel_3" / "erro.py", tmp_path, monkeypatch, **globais)

    # Quem copiou o cofre e acertou a senha abre com 1.000 iterações, quase de graça.
    chave = chave_barata(globais["sal"])
    assert AESGCM(chave).decrypt(globais["iv"], saida["cofre"], None) == BYTES_DAS_CONTAS


def test_nivel_3_correcao_recusa_a_chave_barata(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    globais = globais_do_nivel_3()

    saida = executar(CODIGOS / "nivel_3" / "correcao.py", tmp_path, monkeypatch, **globais)

    with pytest.raises(InvalidTag):
        AESGCM(chave_barata(globais["sal"])).decrypt(globais["iv"], saida["cofre"], None)


def test_nivel_3_correcao_abre_com_o_argon2id_da_senha_certa(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Sem isto, um trecho que guardasse lixo passaria no teste acima.
    globais = globais_do_nivel_3()

    saida = executar(CODIGOS / "nivel_3" / "correcao.py", tmp_path, monkeypatch, **globais)

    kdf = Argon2id(salt=globais["sal"], length=32, iterations=2, lanes=1, memory_cost=19_456)
    chave = kdf.derive(SENHA_MESTRA.encode())
    assert AESGCM(chave).decrypt(globais["iv"], saida["cofre"], None) == BYTES_DAS_CONTAS


# ---------------------------------------------------------------------------
# Nível 4: AES-CTR sem conferência e AES-GCM com etiqueta
# ---------------------------------------------------------------------------


# Onde começa a senha do banco nas contas: o atacante troca um bit do primeiro byte dela.
POSICAO_DA_SENHA = BYTES_DAS_CONTAS.index(b"Lua-cheia-47")


def adulterar(cifrado: bytes) -> bytes:
    """
    Troca o último bit do primeiro byte da senha do banco, sem saber o que ele guarda.

    Args:
        cifrado (bytes): o arquivo cifrado.

    Returns:
        bytes: o arquivo com um bit trocado.
    """
    trocado = bytearray(cifrado)
    trocado[POSICAO_DA_SENHA] ^= 1
    return bytes(trocado)


def cifrar_com_ctr(chave: bytes, contador: bytes) -> bytes:
    """
    Cifra as contas com AES-CTR, como o arquivo que o trecho do erro abre.

    Args:
        chave (bytes): a chave de 32 bytes.
        contador (bytes): o contador inicial, de 16 bytes.

    Returns:
        bytes: as contas cifradas, do mesmo tamanho, sem etiqueta.
    """
    return Cipher(AES(chave), CTR(contador)).encryptor().update(BYTES_DAS_CONTAS)


def test_nivel_4_erro_abre_o_arquivo_adulterado_sem_aviso(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    chave, contador = os.urandom(32), os.urandom(16)
    arquivo = adulterar(cifrar_com_ctr(chave, contador))

    saida = executar(
        CODIGOS / "nivel_4" / "erro.py",
        tmp_path,
        monkeypatch,
        chave=chave,
        contador=contador,
        arquivo=arquivo,
    )

    # Nenhum erro: a senha do banco sai trocada, de "Lua" para "Mua", e o resto fica igual.
    esperado = BYTES_DAS_CONTAS.replace(b"Lua-cheia-47", b"Mua-cheia-47")
    assert saida["contas"] == esperado


def test_nivel_4_erro_abre_o_arquivo_intacto(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Controle positivo do teste acima: sem a troca, as contas saem como foram guardadas.
    chave, contador = os.urandom(32), os.urandom(16)

    saida = executar(
        CODIGOS / "nivel_4" / "erro.py",
        tmp_path,
        monkeypatch,
        chave=chave,
        contador=contador,
        arquivo=cifrar_com_ctr(chave, contador),
    )

    assert saida["contas"] == BYTES_DAS_CONTAS


def test_nivel_4_correcao_recusa_o_arquivo_adulterado(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    chave, iv = AESGCM.generate_key(bit_length=256), os.urandom(12)
    arquivo = adulterar(AESGCM(chave).encrypt(iv, BYTES_DAS_CONTAS, None))

    saida = executar(
        CODIGOS / "nivel_4" / "correcao.py",
        tmp_path,
        monkeypatch,
        chave=chave,
        iv=iv,
        arquivo=arquivo,
        contas=None,
    )

    # A senha certa não basta: a etiqueta não bate, e nenhuma conta sai do arquivo.
    assert saida["contas"] is None
    assert capsys.readouterr().out == "Senha errada ou arquivo adulterado.\n"


def test_nivel_4_correcao_abre_o_arquivo_intacto(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    # Controle positivo do teste acima: sem a troca, a mesma chave abre.
    chave, iv = AESGCM.generate_key(bit_length=256), os.urandom(12)

    saida = executar(
        CODIGOS / "nivel_4" / "correcao.py",
        tmp_path,
        monkeypatch,
        chave=chave,
        iv=iv,
        arquivo=AESGCM(chave).encrypt(iv, BYTES_DAS_CONTAS, None),
        contas=None,
    )

    assert saida["contas"] == BYTES_DAS_CONTAS
    assert capsys.readouterr().out == ""


# ---------------------------------------------------------------------------
# Nível 5: preencher sem conferir o endereço e recusar o endereço diferente
# ---------------------------------------------------------------------------


# A conta do banco da Dora, com o endereço onde ela foi criada, e o da página falsa.
ENDERECO_DO_BANCO = "banco-girandola.exemplo"
ENDERECO_FALSO = "banco.exemplo"
SENHA_DO_BANCO = CONTAS[0][2]


class Conta:
    """Uma conta guardada no gerenciador: o endereço onde ela vale e a senha."""

    def __init__(self, endereco: str, senha: str) -> None:
        """
        Guarda o endereço e a senha da conta.

        Args:
            endereco (str): o endereço da página onde a conta foi criada.
            senha (str): a senha da conta.
        """
        self.endereco = endereco
        self.senha = senha


class Pagina:
    """Uma página aberta no navegador, que anota o que for digitado nela."""

    def __init__(self, endereco: str) -> None:
        """
        Abre a página sem nada digitado.

        Args:
            endereco (str): o endereço da página.
        """
        self.endereco = endereco
        self.digitado: list[str] = []

    def digitar(self, texto: str) -> None:
        """
        Anota o texto digitado na página.

        Args:
            texto (str): o que o gerenciador preencheu.
        """
        self.digitado.append(texto)


class EnderecoDiferente(Exception):
    """O erro que a correção levanta quando a página não é a da conta."""


def preencher_do_trecho(trecho: Path, pasta: Path, monkeypatch: pytest.MonkeyPatch) -> Any:
    """
    Roda um trecho do nível 5 e devolve a função `preencher` que ele define.

    Args:
        trecho (Path): o arquivo `.py` do trecho.
        pasta (Path): a pasta onde o trecho roda.
        monkeypatch (pytest.MonkeyPatch): desfaz o `chdir` no fim do teste.

    Returns:
        Any: a função `preencher(conta, pagina)` do trecho.
    """
    return executar(trecho, pasta, monkeypatch, EnderecoDiferente=EnderecoDiferente)["preencher"]


def test_nivel_5_erro_digita_a_senha_na_pagina_falsa(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    preencher = preencher_do_trecho(CODIGOS / "nivel_5" / "erro.py", tmp_path, monkeypatch)
    falsa = Pagina(ENDERECO_FALSO)

    preencher(Conta(ENDERECO_DO_BANCO, SENHA_DO_BANCO), falsa)

    assert falsa.digitado == [SENHA_DO_BANCO]


@pytest.mark.parametrize(
    "endereco",
    [
        pytest.param(ENDERECO_FALSO, id="outro"),
        pytest.param(f"{ENDERECO_DO_BANCO}.golpe.exemplo", id="comeca-igual"),
        pytest.param(f"golpe-{ENDERECO_DO_BANCO}", id="termina-igual"),
        pytest.param(ENDERECO_DO_BANCO.removeprefix("banco-"), id="pedaco"),
    ],
)
def test_nivel_5_correcao_recusa_a_pagina_falsa(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, endereco: str
) -> None:
    # Endereço parecido não é o mesmo: só o endereço inteiro, igual, vale.
    preencher = preencher_do_trecho(CODIGOS / "nivel_5" / "correcao.py", tmp_path, monkeypatch)
    falsa = Pagina(endereco)

    with pytest.raises(EnderecoDiferente, match=f"^{re.escape(endereco)}$"):
        preencher(Conta(ENDERECO_DO_BANCO, SENHA_DO_BANCO), falsa)

    # A recusa vem antes de digitar: a página falsa não recebe nada.
    assert falsa.digitado == []


def test_nivel_5_correcao_preenche_no_endereco_da_conta(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Controle positivo do teste acima: no endereço certo, a correção preenche a senha.
    preencher = preencher_do_trecho(CODIGOS / "nivel_5" / "correcao.py", tmp_path, monkeypatch)
    banco = Pagina(ENDERECO_DO_BANCO)

    preencher(Conta(ENDERECO_DO_BANCO, SENHA_DO_BANCO), banco)

    assert banco.digitado == [SENHA_DO_BANCO]
