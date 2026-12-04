import pytest
from fastapi.testclient import TestClient

from app import app


@pytest.mark.parametrize(
    ("caminho", "status"),
    [
        ("/", 200),
        ("/auth", 200),
        ("/api/health", 200),
        ("/dashboard/candidato", 200),
        ("/dashboard/empresa", 200),
        ("/api/auth/me", 401),
        ("/dashboard/api/candidato/curriculo/arquivo", 401),
    ],
)
def test_pagina_ou_api_com_cabecalhos(caminho, status):
    resposta = TestClient(app).get(caminho, follow_redirects=False)
    assert resposta.status_code == status
    assert resposta.headers["X-Content-Type-Options"] == "nosniff"
    assert resposta.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"
    if caminho != "/":
        assert "no-store" in resposta.headers["Cache-Control"]


@pytest.mark.parametrize("caminho", ["/api/docs", "/openapi.json", "/teste-banco"])
def test_diagnostico_desativado_por_padrao(caminho):
    assert TestClient(app).get(caminho, follow_redirects=False).status_code == 404


def test_autenticacao_sem_link_para_documentacao():
    resposta = TestClient(app).get("/auth")
    assert 'href="/api/docs"' not in resposta.text
