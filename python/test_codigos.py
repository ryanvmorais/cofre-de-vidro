"""
Executa os trechos de Python que as páginas mostram e confere o que cada um deixa no disco.

Cada nível tem um `erro.py` e um `correcao.py` em `codigos/`, iguais caractere por caractere ao
que a página mostra (spec 002, RF-04). O trecho não confere nada sozinho (ADR-12): este teste o
roda com `runpy`, numa pasta temporária, e inspeciona os arquivos que ele gravou. O erro tem de
deixar a senha legível; a correção, não.

Isolamento: cada teste roda numa pasta temporária própria (`tmp_path`, com `chdir`), e os
trechos recebem por `init_globals` as variáveis que a página já apresentou (`contas`, `chave`).
Contas e senhas são as inventadas do site.
"""

import runpy
from pathlib import Path

import pytest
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


def executar(trecho: Path, pasta: Path, monkeypatch: pytest.MonkeyPatch, **globais: object) -> None:
    """
    Roda um trecho dentro de `pasta`, com as variáveis que a página já apresentou.

    Args:
        trecho (Path): o arquivo `.py` do trecho.
        pasta (Path): a pasta onde o trecho grava os arquivos dele.
        monkeypatch (pytest.MonkeyPatch): desfaz o `chdir` no fim do teste.
        **globais (object): as variáveis que o trecho usa sem definir.
    """
    monkeypatch.chdir(pasta)
    runpy.run_path(str(trecho), init_globals=globais)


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
