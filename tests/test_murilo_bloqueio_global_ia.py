from unittest.mock import MagicMock, patch

import pytest

from ia.protecao_ia import (
    LimiteIA,
    reservar_ollama_global,
)


def test_bloqueio_desativado(monkeypatch):
    monkeypatch.setenv("IA_BLOQUEIO_GLOBAL", "false")

    with patch("database.connection.conectar") as conectar:
        with reservar_ollama_global():
            pass

        conectar.assert_not_called()


def test_bloqueio_ocupado(monkeypatch):
    monkeypatch.setenv("IA_BLOQUEIO_GLOBAL", "true")

    conn = MagicMock()
    cursor = conn.cursor.return_value

    cursor.fetchone.return_value = {"adquirido": 0}

    with patch("database.connection.conectar", return_value=conn):
        with pytest.raises(LimiteIA):
            with reservar_ollama_global():
                pytest.fail("Inferencia nao deveria iniciar.")

    conn.close.assert_called_once()


def test_bloqueio_liberado(monkeypatch):
    monkeypatch.setenv("IA_BLOQUEIO_GLOBAL", "true")

    conn = MagicMock()
    cursor = conn.cursor.return_value

    cursor.fetchone.side_effect = [
        {"adquirido": 1},
        {"liberado": 1}
    ]

    with patch("database.connection.conectar", return_value=conn):
        with reservar_ollama_global():
            pass

    cursor.execute.assert_any_call(
        "SELECT RELEASE_LOCK(%s) AS liberado",
        ("easyintern:avaliacao:global",)
    )

    conn.close.assert_called_once()


def test_bloqueio_liberado_apos_erro(monkeypatch):
    monkeypatch.setenv("IA_BLOQUEIO_GLOBAL", "true")

    conn = MagicMock()
    cursor = conn.cursor.return_value

    cursor.fetchone.side_effect = [
        {"adquirido": 1},
        {"liberado": 1}
    ]

    with patch("database.connection.conectar", return_value=conn):
        with pytest.raises(RuntimeError):
            with reservar_ollama_global():
                raise RuntimeError("Falha de inferencia")

    cursor.execute.assert_any_call(
        "SELECT RELEASE_LOCK(%s) AS liberado",
        ("easyintern:avaliacao:global",)
    )

    conn.close.assert_called_once()
