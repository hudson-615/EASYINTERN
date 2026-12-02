from unittest.mock import MagicMock
from urllib.parse import urlsplit, parse_qs

import pytest

from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import app
from usuarios import google_routes as rotas
from seguranca.rate_limit import Limitador


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("GOOGLE_OAUTH_ENABLED", "true")
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "cliente-teste")
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "segredo-teste")

    monkeypatch.setenv(
        "GOOGLE_REDIRECT_URI",
        "http://localhost:8000/api/auth/google/callback"
    )

    return TestClient(app)


def test_google_habilitado(client):
    resposta = client.get("/api/auth/google/status")

    assert resposta.status_code == 200
    assert resposta.json()["habilitado"] is True


def test_google_desabilitado(client, monkeypatch):
    monkeypatch.setenv(
        "GOOGLE_OAUTH_ENABLED", "false"
    )

    resposta = client.get("/api/auth/google/status")

    assert resposta.json()["habilitado"] is False


def test_inicio_google(client, monkeypatch):
    monkeypatch.setattr(
        rotas, "salvar_fluxo", lambda dados: "x" * 43
    )

    resposta = client.get(
        "/api/auth/google/iniciar",
        follow_redirects=False
    )

    assert resposta.status_code == 303

    url = urlsplit(resposta.headers["location"])
    query = parse_qs(url.query)

    assert url.hostname == "accounts.google.com"
    assert "state" in query
    assert "nonce" in query
    assert "code_challenge" in query
    assert "client_secret" not in query

    cookie = resposta.headers["set-cookie"].lower()

    assert "httponly" in cookie
    assert "samesite=lax" in cookie
    assert "max-age=300" in cookie


def test_callback_sem_fluxo(client, monkeypatch):
    monkeypatch.setattr(
        rotas, "consumir_fluxo", lambda chave: None
    )

    resposta = client.get(
        "/api/auth/google/callback"
    )

    assert resposta.status_code == 400


def test_callback_state_invalido(client, monkeypatch):
    monkeypatch.setattr(
        rotas,
        "consumir_fluxo",
        lambda chave: {
            "tipo_fluxo": "autorizacao",
            "state": "state-correto",
        }
    )

    trocar_codigo = MagicMock()

    monkeypatch.setattr(
        rotas, "trocar_codigo_google", trocar_codigo
    )

    resposta = client.get(
        "/api/auth/google/callback",
        params={
            "code": "codigo-teste",
            "state": "state-incorreto"
        }
    )

    assert resposta.status_code == 400

    trocar_codigo.assert_not_called()


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"Origin": "https://externo.example"},
    ]
)
def test_concluir_origem_invalida(client, headers):
    resposta = client.post(
        "/api/auth/google/concluir",
        headers=headers
    )

    assert resposta.status_code == 403


def test_concluir_sem_identidade(client, monkeypatch):
    monkeypatch.setattr(
        rotas, "consumir_fluxo", lambda chave: None
    )

    resposta = client.post(
        "/api/auth/google/concluir",
        headers={"Origin": "http://localhost:8000"}
    )

    assert resposta.status_code == 400


def test_concluir_conta_vinculada(client, monkeypatch):
    identidade = {
        "sub": "google-teste",
        "email": "teste@example.com",
    }

    monkeypatch.setattr(
        rotas,
        "consumir_fluxo",
        lambda chave: {
            "tipo_fluxo": "identidade",
            "identidade": identidade,
        }
    )

    monkeypatch.setattr(
        rotas,
        "login_google_vinculado",
        lambda identidade: {
            "access_token": "jwt-teste",
            "tipo_usuario": "candidato",
            "nome": "Usuario Teste",
        }
    )

    resposta = client.post(
        "/api/auth/google/concluir",
        headers={"Origin": "http://localhost:8000"}
    )

    assert resposta.status_code == 200
    assert resposta.json()["access_token"] == "jwt-teste"
    assert resposta.headers["cache-control"] == "no-store"


def test_limitador_oauth():
    limitador = Limitador(15, 60)

    for _ in range(15):
        limitador.verificar("ip-teste")

    with pytest.raises(HTTPException) as erro:
        limitador.verificar("ip-teste")

    assert erro.value.status_code == 429
    assert "Retry-After" in erro.value.headers



def test_impede_renovacao_indefinida(client, monkeypatch):
    monkeypatch.setattr(
        rotas,
        "consumir_fluxo",
        lambda chave: {
            "tipo_fluxo": "vinculo",
            "identidade": {
                "sub": "google-teste",
                "email": "teste@example.com",
            },
        }
    )

    monkeypatch.setattr(
        rotas,
        "login_google_vinculado",
        lambda identidade: None
    )

    salvar = MagicMock()
    monkeypatch.setattr(rotas, "salvar_fluxo", salvar)

    resposta = client.post(
        "/api/auth/google/concluir",
        headers={"Origin": "http://localhost:8000"}
    )

    assert resposta.status_code == 400
    salvar.assert_not_called()
