import json

import pytest

from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import app

from chat.chamadas_config import (
    chamadas_ativas,
    exigir_chamadas_ativas,
    configuracao_ice,
)


def test_desativado_por_padrao(monkeypatch):
    monkeypatch.delenv(
        "CHAT_CHAMADAS_ATIVAS",
        raising=False
    )

    assert chamadas_ativas() is False


def test_ativacao_explicita(monkeypatch):
    monkeypatch.setenv(
        "CHAT_CHAMADAS_ATIVAS", "true"
    )

    assert chamadas_ativas() is True

    exigir_chamadas_ativas()


def test_bloquear_chamadas_desativadas(monkeypatch):
    monkeypatch.setenv(
        "CHAT_CHAMADAS_ATIVAS", "false"
    )

    with pytest.raises(HTTPException) as erro:
        exigir_chamadas_ativas()

    assert erro.value.status_code == 503


def test_ice_vazio_por_padrao(monkeypatch):
    monkeypatch.delenv(
        "CHAT_ICE_SERVERS",
        raising=False
    )

    assert configuracao_ice() == []


def test_stun_configurado(monkeypatch):
    monkeypatch.setenv(
        "CHAT_ICE_SERVERS",
        json.dumps([
            {"urls": "stun:teste.example:3478"}
        ])
    )

    assert configuracao_ice() == [
        {"urls": ["stun:teste.example:3478"]}
    ]


@pytest.mark.parametrize(
    "valor",
    [
        "invalido",
        "{}",
        "[123]",
        '[{"urls": []}]',
        '[{"urls": "https://teste.example"}]',
        '[{"urls": "turn:teste.example:3478"}]',
    ]
)
def test_ice_invalido(monkeypatch, valor):
    monkeypatch.setenv(
        "CHAT_ICE_SERVERS",
        valor
    )

    with pytest.raises(HTTPException) as erro:
        configuracao_ice()

    assert erro.value.status_code == 503


@pytest.mark.parametrize(
    "metodo, caminho",
    [
        ("GET", "/api/chat/chamadas/ativas"),
        ("GET", "/api/chat/chamadas/configuracao"),
        ("GET", "/api/chat/chamadas/1"),
        ("GET", "/api/chat/chamadas/1/sinais"),
        ("POST", "/api/chat/chamadas/1/sinais"),
        ("PATCH", "/api/chat/chamadas/1"),
        ("POST", "/api/chat/chamadas/conversas/social/1"),
    ]
)
def test_api_desativada(
    monkeypatch, metodo, caminho
):
    monkeypatch.setenv(
        "CHAT_CHAMADAS_ATIVAS", "false"
    )

    with TestClient(app) as client:
        resposta = client.request(
            metodo,
            caminho,
            json={} if metodo != "GET" else None
        )

    assert resposta.status_code == 503
