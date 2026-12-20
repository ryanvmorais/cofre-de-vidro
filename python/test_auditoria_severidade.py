"""
Testes do filtro de severidade da auditoria (``python/auditoria_severidade.py``).

A promessa: só alta, crítica ou desconhecida reprovam; baixa e moderada passam. O que não foi
conferido nunca é aprovação: a dependência pulada reprova, e o relatório ausente, vazio ou fora do
formato do pip-audit é erro.
Isolamento: o OSV é um dicionário passado no lugar da consulta, e o relatório é um arquivo em
``tmp_path``. A consulta real só é exercitada com o ``urlopen`` trocado; nada fala com a rede.
"""

import io
import json
import os
import subprocess
import sys
import urllib.error
from pathlib import Path
from typing import Any

import pytest

import auditoria_severidade
from auditoria_severidade import Aviso, consultar_osv, main, severidade

# ---------------------------------------------------------------------------
# Auxiliares
# ---------------------------------------------------------------------------


def _osv(registros: dict[str, dict[str, Any]]) -> auditoria_severidade.Consulta:
    """
    Monta um OSV falso a partir dos registros conhecidos.

    Args:
        registros (dict[str, dict[str, Any]]): O registro de cada identificador.

    Returns:
        auditoria_severidade.Consulta: Devolve o registro, ou ``None`` para o que não conhece.
    """
    return registros.get


def _ghsa(severidade_ghsa: str, *aliases: str) -> dict[str, Any]:
    """
    Monta um registro GHSA com a severidade do GitHub Advisory Database.

    Args:
        severidade_ghsa (str): O rótulo (``LOW``, ``MODERATE``, ``HIGH``, ``CRITICAL``).
        *aliases (str): Os aliases do registro.

    Returns:
        dict[str, Any]: O registro, no formato da API do OSV.
    """
    return {"aliases": list(aliases), "database_specific": {"severity": severidade_ghsa}}


def _relatorio(tmp_path: Path, *vulns: dict[str, Any], pulada: bool = False) -> Path:
    """
    Grava um relatório do pip-audit com uma dependência e os avisos dela.

    Args:
        tmp_path (Path): A pasta temporária do teste.
        *vulns (dict[str, Any]): Os avisos da dependência, como o pip-audit os escreve.
        pulada (bool): Acrescenta uma dependência que o pip-audit pulou (sem ``vulns``).

    Returns:
        Path: O caminho do arquivo.
    """
    dependencias: list[dict[str, Any]] = [
        {"name": "pacote", "version": "1.0", "vulns": list(vulns)}
    ]
    if pulada:
        dependencias.append({"name": "sumida", "skip_reason": "não está no PyPI"})
    caminho = tmp_path / "auditoria.json"
    caminho.write_text(json.dumps({"dependencies": dependencias, "fixes": []}), encoding="utf-8")
    return caminho


def _vuln(ident: str, *aliases: str) -> dict[str, Any]:
    """
    Monta um aviso no formato do pip-audit.

    Args:
        ident (str): O identificador principal.
        *aliases (str): Os outros identificadores.

    Returns:
        dict[str, Any]: O aviso, com uma versão corrigida.
    """
    return {"id": ident, "aliases": list(aliases), "fix_versions": ["1.1"], "description": "..."}


# ---------------------------------------------------------------------------
# A régua: o que reprova e o que passa
# ---------------------------------------------------------------------------


def test_relatorio_sem_aviso_passa(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    caminho = _relatorio(tmp_path)

    assert main([str(caminho)], consultar=_osv({})) == 0
    assert capsys.readouterr().out == "Nenhuma vulnerabilidade conhecida nas dependências.\n"


def test_dependencia_pulada_reprova_com_o_motivo(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    caminho = _relatorio(tmp_path, pulada=True)

    assert main([str(caminho)], consultar=_osv({})) == 1
    # A saída inteira: a frase de que não há vulnerabilidade não pode aparecer junto.
    assert capsys.readouterr().out == (
        "REPROVA sumida  não auditado  (não está no PyPI)\n"
        "1 dependência(s) que o pip-audit não conferiu: veja o motivo acima.\n"
    )


def test_aviso_leve_nao_esconde_a_dependencia_pulada(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    caminho = _relatorio(tmp_path, _vuln("GHSA-baixa"), pulada=True)

    assert main([str(caminho)], consultar=_osv({"GHSA-baixa": _ghsa("LOW")})) == 1
    saida = capsys.readouterr().out
    assert "REPROVA sumida  não auditado" in saida
    assert "GHSA-baixa  severidade baixa" in saida


def test_baixa_e_moderada_passam_e_aparecem_no_log(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    caminho = _relatorio(tmp_path, _vuln("GHSA-baixa"), _vuln("GHSA-moderada"))
    osv = _osv({"GHSA-baixa": _ghsa("LOW"), "GHSA-moderada": _ghsa("MODERATE")})

    assert main([str(caminho)], consultar=osv) == 0
    assert capsys.readouterr().out == (
        "aviso   pacote 1.0  GHSA-baixa  severidade baixa  (correção: 1.1)\n"
        "aviso   pacote 1.0  GHSA-moderada  severidade moderada  (correção: 1.1)\n"
        "Só avisos de severidade baixa ou moderada: esperam a atualização normal.\n"
    )


@pytest.mark.parametrize(("rotulo", "nome"), [("HIGH", "alta"), ("CRITICAL", "crítica")])
def test_alta_e_critica_reprovam(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], rotulo: str, nome: str
) -> None:
    # Controle: uma baixa junto não esconde a grave.
    caminho = _relatorio(tmp_path, _vuln("GHSA-baixa"), _vuln("GHSA-grave"))
    osv = _osv({"GHSA-baixa": _ghsa("LOW"), "GHSA-grave": _ghsa(rotulo)})

    assert main([str(caminho)], consultar=osv) == 1
    assert capsys.readouterr().out == (
        "aviso   pacote 1.0  GHSA-baixa  severidade baixa  (correção: 1.1)\n"
        f"REPROVA pacote 1.0  GHSA-grave  severidade {nome}  (correção: 1.1)\n"
        "1 aviso(s) de severidade alta, crítica ou desconhecida: atualize já.\n"
    )


def test_aviso_pysec_usa_a_severidade_do_alias_ghsa(tmp_path: Path) -> None:
    caminho = _relatorio(tmp_path, _vuln("PYSEC-2026-1", "CVE-2026-1", "GHSA-alias"))
    consultados: list[str] = []

    def osv(ident: str) -> dict[str, Any] | None:
        consultados.append(ident)
        return {"GHSA-alias": _ghsa("HIGH")}.get(ident)

    assert main([str(caminho)], consultar=osv) == 1
    # O GHSA vai primeiro: é o único que traz a severidade.
    assert consultados == ["GHSA-alias"]


def test_registro_pysec_leva_ao_ghsa_que_o_pip_audit_nao_listou() -> None:
    aviso = Aviso("pacote", "1.0", "PYSEC-2026-2", (), ("1.1",))
    osv = _osv(
        {
            "PYSEC-2026-2": {"aliases": ["CVE-2026-2", "GHSA-escondido"], "database_specific": {}},
            "GHSA-escondido": _ghsa("CRITICAL"),
        }
    )

    assert severidade(aviso, osv) == "CRITICAL"


@pytest.mark.parametrize(
    ("rotulo", "esperada"), [("high", "HIGH"), ("SEVERE", "DESCONHECIDA"), ("", "DESCONHECIDA")]
)
def test_rotulo_em_outra_caixa_vale_e_rotulo_novo_e_desconhecido(
    rotulo: str, esperada: str
) -> None:
    aviso = Aviso("pacote", "1.0", "GHSA-rotulo", (), ("1.1",))

    assert severidade(aviso, _osv({"GHSA-rotulo": _ghsa(rotulo)})) == esperada


def test_registros_que_apontam_um_para_o_outro_sao_consultados_uma_vez() -> None:
    aviso = Aviso("pacote", "1.0", "GHSA-a", (), ("1.1",))
    registros: dict[str, dict[str, Any]] = {
        "GHSA-a": {"aliases": ["GHSA-b", "CVE-2026-4"]},
        "GHSA-b": {"aliases": ["GHSA-a"]},
    }
    consultados: list[str] = []

    def osv(ident: str) -> dict[str, Any] | None:
        consultados.append(ident)
        # Sem a memória do que já foi visto, a busca não terminaria: o teste falha em vez de travar.
        assert len(consultados) < 10, "a busca entrou em laço"
        return registros.get(ident)

    assert severidade(aviso, osv) == "DESCONHECIDA"
    assert consultados == ["GHSA-a", "GHSA-b"]


def test_sem_severidade_em_nenhum_registro_reprova(tmp_path: Path) -> None:
    caminho = _relatorio(tmp_path, _vuln("PYSEC-2026-3", "CVE-2026-3"))
    osv = _osv({"PYSEC-2026-3": {"aliases": ["CVE-2026-3"], "database_specific": {}}})

    assert main([str(caminho)], consultar=osv) == 1


@pytest.mark.parametrize(
    "falha", [OSError("sem rede"), ValueError("resposta que não é JSON")], ids=["rede", "resposta"]
)
def test_consulta_que_falha_vira_desconhecida_e_reprova(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], falha: Exception
) -> None:
    caminho = _relatorio(tmp_path, _vuln("GHSA-rede"))

    def osv(ident: str) -> dict[str, Any] | None:
        raise falha

    assert main([str(caminho)], consultar=osv) == 1
    assert "severidade desconhecida" in capsys.readouterr().out


# ---------------------------------------------------------------------------
# Relatório ausente ou inválido
# ---------------------------------------------------------------------------


def test_relatorio_ausente_e_erro(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert main([str(tmp_path / "nao-existe.json")], consultar=_osv({})) == 2
    assert "ausente ou inválido" in capsys.readouterr().err


@pytest.mark.parametrize(
    "texto",
    [
        "não é json",
        "[]",
        '{"fixes": []}',
        '{"dependencies": 3}',
        '{"dependencies": [], "fixes": []}',
        '{"dependencies": [{"name": "pacote", "version": "1.0"}], "fixes": []}',
    ],
)
def test_relatorio_fora_do_formato_e_erro(tmp_path: Path, texto: str) -> None:
    caminho = tmp_path / "auditoria.json"
    caminho.write_text(texto, encoding="utf-8")

    assert main([str(caminho)], consultar=_osv({})) == 2


# ---------------------------------------------------------------------------
# A linha de comando, num processo à parte, como o CI a roda
# ---------------------------------------------------------------------------


def test_linha_de_comando_sai_com_o_codigo_e_troca_o_acento_que_o_console_nao_tem(
    tmp_path: Path,
) -> None:
    # Só a dependência pulada: sem aviso, o script não consulta o OSV, e nada sai da máquina.
    caminho = _relatorio(tmp_path, pulada=True)
    resultado = subprocess.run(  # noqa: S603  # o próprio script, com um arquivo do teste
        [sys.executable, str(Path(auditoria_severidade.__file__)), str(caminho)],
        capture_output=True,
        text=True,
        encoding="ascii",
        env={**os.environ, "PYTHONIOENCODING": "ascii"},
        check=False,
    )

    assert resultado.stderr == ""
    assert resultado.stdout.splitlines() == [
        "REPROVA sumida  n?o auditado  (n?o est? no PyPI)",
        "1 depend?ncia(s) que o pip-audit n?o conferiu: veja o motivo acima.",
    ]
    assert resultado.returncode == 1


# ---------------------------------------------------------------------------
# A consulta ao OSV, com o urlopen trocado
# ---------------------------------------------------------------------------


def test_consulta_monta_a_url_e_le_o_registro(monkeypatch: pytest.MonkeyPatch) -> None:
    pedidos: list[tuple[str, int]] = []

    def urlopen(url: str, timeout: int) -> io.BytesIO:
        pedidos.append((url, timeout))
        return io.BytesIO(json.dumps(_ghsa("HIGH")).encode())

    monkeypatch.setattr("urllib.request.urlopen", urlopen)

    assert consultar_osv("GHSA-a/b") == _ghsa("HIGH")
    # Com o limite de 30 s: sem ele, uma consulta sem resposta prenderia o job.
    assert pedidos == [("https://api.osv.dev/v1/vulns/GHSA-a%2Fb", 30)]


@pytest.mark.parametrize(("codigo", "esperado"), [(404, None), (500, OSError)])
def test_consulta_trata_404_como_desconhecido_e_propaga_o_resto(
    monkeypatch: pytest.MonkeyPatch, codigo: int, esperado: type[Exception] | None
) -> None:
    def urlopen(url: str, timeout: int) -> io.BytesIO:
        raise urllib.error.HTTPError(url, codigo, "erro", {}, None)  # type: ignore[arg-type]

    monkeypatch.setattr("urllib.request.urlopen", urlopen)

    if esperado is None:
        assert consultar_osv("GHSA-x") is None
    else:
        with pytest.raises(esperado):
            consultar_osv("GHSA-x")
