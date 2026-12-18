"""
Executa os trechos de Python que as páginas mostram e confere o que cada um deixa.

Cada nível tem um `erro.py` e um `correcao.py` em `codigos/`, iguais caractere por caractere ao
que a página mostra (spec 002, RF-04). O trecho não confere nada sozinho (ADR-12): este teste o
roda com `runpy`, numa pasta temporária, e inspeciona o que ele deixou: os arquivos que gravou
(nível 1) ou as variáveis que criou (nível 2). O erro tem de deixar a senha legível, ou legível
sem chave nenhuma; a correção, não.

Isolamento: cada teste roda numa pasta temporária própria (`tmp_path`, com `chdir`), e os
trechos recebem por `init_globals` as variáveis que a página já apresentou (`contas`, `chave`).
Contas e senhas são as inventadas do site.
"""

import runpy
from base64 import b64decode
from pathlib import Path
from typing import Any

import pytest
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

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
