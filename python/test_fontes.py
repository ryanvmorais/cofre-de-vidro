"""
Confere que as duas fontes do site têm glifo para todo caractere do texto das páginas.

As fontes de `public/fontes/` são reduzidas ao latim (spec 002, ADR-4). Um caractere novo no
texto, fora do recorte, apareceria na fonte reserva do sistema, sem erro nenhum na tela: este
teste lê o mapa de caracteres de cada woff2 e o texto de cada `public/**/*.html`.

O texto é o que a página mostra: os nós de texto, menos os de `<head>`, `<script>` e `<style>`.
O texto que o JavaScript escreve e o `content` do CSS ficam de fora.

Isolamento: só lê arquivos do repositório; nada é gravado.
"""

from html.parser import HTMLParser
from pathlib import Path

import pytest
from fontTools.ttLib import TTFont

# ---------------------------------------------------------------------------
# Dados
# ---------------------------------------------------------------------------


PUBLICO = Path(__file__).parent.parent / "public"
FONTES = [
    PUBLICO / "fontes" / "familjen-grotesk" / "FamiljenGrotesk-latin.woff2",
    PUBLICO / "fontes" / "martian-mono" / "MartianMono-latin.woff2",
]
PAGINAS = sorted(PUBLICO.rglob("*.html"))

# Quebra de linha e tabulação são espaço em branco do HTML: o navegador não desenha glifo para
# elas.
SEM_GLIFO = frozenset("\n\r\t")


# ---------------------------------------------------------------------------
# Ajudantes
# ---------------------------------------------------------------------------


class _LeitorDeTexto(HTMLParser):
    """
    Junta os nós de texto que a página mostra, fora de `<head>`, `<script>` e `<style>`.

    Attributes:
        partes (list[str]): os nós de texto, na ordem do documento.
    """

    _ESCONDIDOS = frozenset({"head", "script", "style"})

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.partes: list[str] = []
        self._abertos: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in self._ESCONDIDOS:
            self._abertos.append(tag)

    def handle_endtag(self, tag: str) -> None:
        if self._abertos and self._abertos[-1] == tag:
            self._abertos.pop()

    def handle_data(self, data: str) -> None:
        if not self._abertos:
            self.partes.append(data)


def texto_visivel(html: str) -> str:
    """
    Extrai o texto que a página mostra.

    Args:
        html (str): o documento inteiro.

    Returns:
        str: os nós de texto do corpo, concatenados, com as entidades já convertidas.
    """
    leitor = _LeitorDeTexto()
    leitor.feed(html)
    leitor.close()
    return "".join(leitor.partes)


def sem_glifo(texto: str, fonte: TTFont) -> set[str]:
    """
    Lista os caracteres do texto que a fonte não desenha.

    Args:
        texto (str): o texto a conferir.
        fonte (TTFont): a fonte aberta.

    Returns:
        set[str]: os caracteres sem entrada no mapa de caracteres da fonte.
    """
    mapa = fonte.getBestCmap()
    return {caractere for caractere in set(texto) - SEM_GLIFO if ord(caractere) not in mapa}


# ---------------------------------------------------------------------------
# Testes
# ---------------------------------------------------------------------------


@pytest.fixture(scope="module", params=FONTES, ids=lambda caminho: caminho.stem)
def fonte(request: pytest.FixtureRequest) -> TTFont:
    """
    Abre cada fonte do site uma vez por módulo.

    Args:
        request (pytest.FixtureRequest): traz o caminho da fonte em `param`.

    Returns:
        TTFont: a fonte aberta.
    """
    return TTFont(request.param)


@pytest.mark.parametrize("pagina", PAGINAS, ids=lambda caminho: caminho.name)
def test_toda_letra_da_pagina_tem_glifo(pagina: Path, fonte: TTFont) -> None:
    texto = texto_visivel(pagina.read_text(encoding="utf-8"))

    assert sem_glifo(texto, fonte) == set()


def test_o_texto_lido_e_o_da_pagina() -> None:
    # Controle: sem isto, um leitor que não achasse texto nenhum passaria no teste acima.
    texto = texto_visivel((PUBLICO / "index.html").read_text(encoding="utf-8"))

    assert "Cofre de Vidro" in texto
    assert "senha" in texto


def test_caractere_fora_do_recorte_e_apontado(fonte: TTFont) -> None:
    # Controle positivo: o boneco de neve (U+2603) está fora do recorte das duas fontes.
    assert sem_glifo("Cofre ☃", fonte) == {"☃"}
