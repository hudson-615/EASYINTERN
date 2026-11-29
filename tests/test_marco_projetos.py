from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app import app
from usuarios.routes import obter_usuario_autenticado


BASE = "/api/social/meus-projetos"

DADOS = {
    "titulo": "EasyIntern",
    "categoria": "Academico",
    "descricao": "Plataforma de estagios",
    "tecnologias": "Python, MySQL, FastAPI",
    "url": "https://github.com/exemplo/projeto"
}

PROJETO = {"id": 1, **DADOS}


@pytest.fixture
def cliente():
    app.dependency_overrides[obter_usuario_autenticado] = lambda: {
        "sub": "10",
        "tipo_usuario": "candidato"
    }

    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.pop(
            obter_usuario_autenticado, None
        )


@pytest.fixture
def banco():
    conexao = MagicMock()
    cursor = MagicMock()
    conexao.cursor.return_value = cursor

    with patch(
        "social.projetos_routes.conectar",
        return_value=conexao
    ):
        yield conexao, cursor


def test_listar_projetos(cliente, banco):
    _, cursor = banco
    cursor.fetchone.return_value = {"id_candidato": 5}
    cursor.fetchall.return_value = [PROJETO]

    resposta = cliente.get(BASE)

    assert resposta.status_code == 200
    assert resposta.json()["items"] == [PROJETO]
    assert cursor.execute.call_args.args[1] == (5,)


def test_cadastrar_projeto(cliente, banco):
    conexao, cursor = banco

    cursor.fetchone.side_effect = [
        {"id_candidato": 5},
        PROJETO
    ]

    cursor.lastrowid = 1

    resposta = cliente.post(BASE, json=DADOS)

    assert resposta.status_code == 201
    assert resposta.json()["id"] == 1

    conexao.commit.assert_called_once()


def test_editar_projeto(cliente, banco):
    conexao, cursor = banco

    atualizado = {
        **PROJETO,
        "titulo": "Novo titulo"
    }

    cursor.fetchone.side_effect = [
        {"id_candidato": 5},
        PROJETO,
        atualizado
    ]

    resposta = cliente.patch(
        BASE + "/1",
        json={**DADOS, "titulo": "Novo titulo"}
    )

    assert resposta.status_code == 200
    assert resposta.json()["titulo"] == "Novo titulo"

    conexao.commit.assert_called_once()


def test_excluir_projeto(cliente, banco):
    conexao, cursor = banco
    cursor.fetchone.return_value = {"id_candidato": 5}
    cursor.rowcount = 1

    resposta = cliente.delete(BASE + "/1")

    assert resposta.status_code == 200
    assert cursor.execute.call_args.args[1] == (1, 5)

    conexao.commit.assert_called_once()


def test_editar_projeto_de_outro_usuario(cliente, banco):
    conexao, cursor = banco

    cursor.fetchone.side_effect = [
        {"id_candidato": 5},
        None
    ]

    resposta = cliente.patch(BASE + "/99", json=DADOS)

    assert resposta.status_code == 404
    conexao.commit.assert_not_called()


def test_excluir_projeto_de_outro_usuario(cliente, banco):
    conexao, cursor = banco
    cursor.fetchone.return_value = {"id_candidato": 5}
    cursor.rowcount = 0

    resposta = cliente.delete(BASE + "/99")

    assert resposta.status_code == 404
    conexao.commit.assert_not_called()


def test_empresa_sem_permissao(cliente):
    app.dependency_overrides[obter_usuario_autenticado] = lambda: {
        "sub": "20",
        "tipo_usuario": "empresa"
    }

    resposta = cliente.get(BASE)

    assert resposta.status_code == 403


def test_sem_autenticacao(cliente):
    app.dependency_overrides.pop(
        obter_usuario_autenticado, None
    )

    resposta = cliente.get(BASE)

    assert resposta.status_code in (401, 403)


@pytest.mark.parametrize("url", [
    "javascript:alert(1)",
    "ftp://exemplo.com",
    "https://",
    "https://usuario:senha@exemplo.com"
])
def test_url_invalida(cliente, url):
    resposta = cliente.post(
        BASE,
        json={**DADOS, "url": url}
    )

    assert resposta.status_code == 422


def test_titulo_vazio(cliente):
    resposta = cliente.post(
        BASE,
        json={**DADOS, "titulo": "   "}
    )

    assert resposta.status_code == 422


def test_proprietario_enviado_no_formulario(cliente):
    resposta = cliente.post(
        BASE,
        json={**DADOS, "id_candidato": 99}
    )

    assert resposta.status_code == 422


def test_listar_projetos_publicos(cliente, banco):
    _, cursor = banco

    cursor.fetchone.side_effect = [
        {"id_candidato": 5},
        {"id_candidato": 8}
    ]

    cursor.fetchall.return_value = [PROJETO]

    resposta = cliente.get(
        "/api/social/candidatos/8/projetos"
    )

    assert resposta.status_code == 200
    assert resposta.json()["items"] == [PROJETO]


def test_perfil_privado(cliente, banco):
    _, cursor = banco

    cursor.fetchone.side_effect = [
        {"id_candidato": 5},
        None
    ]

    resposta = cliente.get(
        "/api/social/candidatos/8/projetos"
    )

    assert resposta.status_code == 404
