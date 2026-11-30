from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from mysql.connector import Error

from app import app
from social.routes import obter_usuario_autenticado


BASE = "/api/social/conexoes"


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
    cursor.fetchone.return_value = {"id_candidato": 5}
    cursor.rowcount = 1
    cursor.lastrowid = 12

    with patch(
        "social.routes.conectar",
        return_value=conexao
    ):
        yield conexao, cursor


def test_enviar_conexao(cliente, banco):
    conexao, cursor = banco
    cursor.fetchone.side_effect = [
        {"id_candidato": 5},
        {"id_usuario": 20}
    ]

    r = cliente.post(BASE, json={"id_candidato": 8})

    assert r.status_code == 201
    assert r.json()["id_conexao"] == 12
    assert r.json()["status"] == "pendente"
    chamadas = cursor.execute.call_args_list
    assert chamadas[1].args[1] == (5, 8)
    assert chamadas[-1].args[1] == (
        "SOLICITACAO_CONEXAO", 12,
        "Voce recebeu uma solicitacao de conexao.", 20
    )
    conexao.commit.assert_called_once()


def test_conexao_consigo_mesmo(cliente, banco):
    conexao, cursor = banco

    r = cliente.post(BASE, json={"id_candidato": 5})

    assert r.status_code == 400
    assert cursor.execute.call_count == 1
    conexao.commit.assert_not_called()


def test_perfil_indisponivel(cliente, banco):
    conexao, cursor = banco
    cursor.rowcount = 0

    r = cliente.post(BASE, json={"id_candidato": 8})

    assert r.status_code == 404
    conexao.commit.assert_not_called()
    conexao.rollback.assert_called_once()


def test_conexao_duplicada(cliente, banco):
    conexao, cursor = banco

    cursor.execute.side_effect = [
        None,
        Error(msg="Duplicado", errno=1062)
    ]

    r = cliente.post(BASE, json={"id_candidato": 8})

    assert r.status_code == 409
    conexao.rollback.assert_called_once()


def test_listar_conexoes(cliente, banco):
    _, cursor = banco

    cursor.fetchall.return_value = [
        {
            "id_conexao": 12,
            "status": "pendente",
            "direcao": "enviada"
        }
    ]

    r = cliente.get(BASE)

    assert r.status_code == 200
    assert len(r.json()["items"]) == 1
    assert cursor.execute.call_args.args[1] == (5, 5, 5, 5)


def test_listar_sem_conexoes(cliente, banco):
    _, cursor = banco
    cursor.fetchall.return_value = []

    r = cliente.get(BASE)

    assert r.status_code == 200
    assert r.json()["items"] == []


@pytest.mark.parametrize("status", ["aceita", "recusada"])
def test_responder_conexao(cliente, banco, status):
    conexao, cursor = banco
    cursor.fetchone.side_effect = [
        {"id_candidato": 5},
        {"id_usuario": 20}
    ]

    r = cliente.patch(
        BASE + "/12",
        json={"status": status}
    )

    assert r.status_code == 200
    assert r.json()["status"] == status
    chamadas = cursor.execute.call_args_list
    assert chamadas[1].args[1] == (status, 12, 5)

    if status == "aceita":
        assert chamadas[-1].args[1] == (
            "CONEXAO_ACEITA", 12,
            "Sua solicitacao de conexao foi aceita.", 20
        )
    else:
        assert len(chamadas) == 2
    conexao.commit.assert_called_once()


def test_responder_conexao_indisponivel(cliente, banco):
    conexao, cursor = banco
    cursor.rowcount = 0

    r = cliente.patch(
        BASE + "/99",
        json={"status": "aceita"}
    )

    assert r.status_code == 404
    conexao.commit.assert_not_called()


@pytest.mark.parametrize("status", [
    "pendente", "bloqueada", "invalida"
])
def test_status_invalido(cliente, status):
    r = cliente.patch(
        BASE + "/12",
        json={"status": status}
    )

    assert r.status_code == 422


def test_remover_conexao(cliente, banco):
    conexao, cursor = banco

    r = cliente.delete(BASE + "/12")

    assert r.status_code == 200
    assert cursor.execute.call_args.args[1] == (12, 5, 5)
    conexao.commit.assert_called_once()


def test_remover_conexao_indisponivel(cliente, banco):
    conexao, cursor = banco
    cursor.rowcount = 0

    r = cliente.delete(BASE + "/99")

    assert r.status_code == 404
    conexao.commit.assert_not_called()


def test_empresa_sem_permissao(cliente, banco):
    app.dependency_overrides[obter_usuario_autenticado] = lambda: {
        "sub": "20",
        "tipo_usuario": "empresa"
    }

    r = cliente.get(BASE)

    assert r.status_code == 403


def test_sem_autenticacao(cliente):
    app.dependency_overrides.pop(
        obter_usuario_autenticado, None
    )

    r = cliente.get(BASE)

    assert r.status_code in (401, 403)


@pytest.mark.parametrize("id_candidato", [0, -1])
def test_id_invalido(cliente, id_candidato):
    r = cliente.post(
        BASE,
        json={"id_candidato": id_candidato}
    )

    assert r.status_code == 422


def test_candidato_inexistente(cliente, banco):
    _, cursor = banco
    cursor.fetchone.return_value = None

    r = cliente.get(BASE)

    assert r.status_code == 404


def test_banco_indisponivel(cliente, banco):
    conexao, cursor = banco

    cursor.execute.side_effect = Error(
        msg="Banco indisponivel",
        errno=2006
    )

    r = cliente.get(BASE)

    assert r.status_code == 503
    conexao.rollback.assert_called_once()
