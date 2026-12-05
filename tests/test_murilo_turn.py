import base64
import hashlib
import hmac
import json

import pytest

from fastapi import HTTPException

from chat.chamadas_config import (
    credenciais_turn,
    configuracao_ice,
)


SEGREDO = "a" * 64


def test_credencial_turn_temporaria(monkeypatch):
    monkeypatch.setenv("CHAT_TURN_SECRET", SEGREDO)

    monkeypatch.setattr(
        "chat.chamadas_config.time.time",
        lambda: 1800000000
    )

    dados = credenciais_turn(42)

    assert dados["username"] == "1800010800:42"

    esperado = base64.b64encode(
        hmac.new(
            SEGREDO.encode(),
            dados["username"].encode(),
            hashlib.sha1
        ).digest()
    ).decode()

    assert dados["credential"] == esperado

    assert SEGREDO not in str(dados)


@pytest.mark.parametrize(
    "segredo",
    ["", "curto"]
)
def test_segredo_invalido(monkeypatch, segredo):
    monkeypatch.setenv("CHAT_TURN_SECRET", segredo)

    with pytest.raises(HTTPException) as erro:
        credenciais_turn(42)

    assert erro.value.status_code == 503


@pytest.mark.parametrize(
    "usuario",
    [None, 0, -1, True, "42"]
)
def test_usuario_invalido(monkeypatch, usuario):
    monkeypatch.setenv("CHAT_TURN_SECRET", SEGREDO)

    with pytest.raises(HTTPException) as erro:
        credenciais_turn(usuario)

    assert erro.value.status_code == 401


def test_configuracao_turn(monkeypatch):
    monkeypatch.setenv("CHAT_TURN_SECRET", SEGREDO)

    monkeypatch.setenv(
        "CHAT_ICE_SERVERS",
        json.dumps([
            {"urls": "stun:teste.example:3478"},
            {
                "urls": [
                    "turn:teste.example:3478?transport=udp",
                    "turn:teste.example:3478?transport=tcp"
                ]
            }
        ])
    )

    servidores = configuracao_ice(42)

    assert len(servidores) == 2

    assert "credential" not in servidores[0]

    assert servidores[1]["username"].endswith(":42")

    assert servidores[1]["credential"]

    assert SEGREDO not in str(servidores)


def test_turn_sem_segredo(monkeypatch):
    monkeypatch.delenv(
        "CHAT_TURN_SECRET",
        raising=False
    )

    monkeypatch.setenv(
        "CHAT_ICE_SERVERS",
        '[{"urls":"turn:teste.example:3478"}]'
    )

    with pytest.raises(HTTPException) as erro:
        configuracao_ice(42)

    assert erro.value.status_code == 503
