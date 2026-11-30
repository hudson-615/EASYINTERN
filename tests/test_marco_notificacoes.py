from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app import app
from social.notificacoes_routes import obter_usuario_autenticado
from social.notificacoes_service import registrar_notificacao


BASE = "/api/notificacoes"

PREFERENCIAS = {
    "solicitacoes_conexao": True,
    "conexoes_aceitas": True,
    "mensagens": False
}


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
    conn = MagicMock()
    cursor = MagicMock()
    conn.cursor.return_value = cursor

    with patch(
        "social.notificacoes_routes.conectar",
        return_value=conn
    ):
        yield conn, cursor


def test_consultar_preferencias(cliente, banco):
    _, cursor = banco
    cursor.fetchone.return_value = PREFERENCIAS

    r = cliente.get(BASE + "/preferencias")

    assert r.status_code == 200
    assert r.json() == PREFERENCIAS
    assert cursor.execute.call_args.args[1] == (10,)


def test_salvar_preferencias(cliente, banco):
    conn, cursor = banco
    cursor.fetchone.return_value = {"id_usuario": 10}

    r = cliente.put(
        BASE + "/preferencias",
        json=PREFERENCIAS
    )

    assert r.status_code == 200
    assert r.json() == PREFERENCIAS
    assert cursor.execute.call_args.args[1] == (
        10, 1, 1, 0, 1, 1, 0
    )
    conn.commit.assert_called_once()


def test_preferencia_invalida(cliente):
    r = cliente.put(
        BASE + "/preferencias",
        json={**PREFERENCIAS, "mensagens": "sim"}
    )

    assert r.status_code == 422


def test_preferencia_outro_usuario(cliente):
    r = cliente.put(
        BASE + "/preferencias",
        json={**PREFERENCIAS, "id_usuario": 99}
    )

    assert r.status_code == 422


def test_contador(cliente, banco):
    _, cursor = banco
    cursor.fetchone.return_value = {"total": 3}

    r = cliente.get(BASE + "/contador")

    assert r.status_code == 200
    assert r.json() == {"nao_lidas": 3}
    assert cursor.execute.call_args.args[1] == (10,)


def test_listar_notificacoes(cliente, banco):
    _, cursor = banco

    cursor.fetchone.side_effect = [
        {"total": 1},
        {"total": 1}
    ]

    cursor.fetchall.return_value = [
        {
            "id_notificacao": 12,
            "tipo_evento": "CONEXAO_ACEITA",
            "lida": 0
        }
    ]

    r = cliente.get(BASE)

    assert r.status_code == 200
    assert r.json()["total"] == 1
    assert r.json()["nao_lidas"] == 1
    assert r.json()["items"][0]["id_notificacao"] == 12
    assert not r.json()["tem_proxima"]


def test_ler_notificacao(cliente, banco):
    conn, cursor = banco
    cursor.fetchone.return_value = {
        "id_notificacao": 12
    }

    r = cliente.patch(BASE + "/12/leitura")

    assert r.status_code == 200
    assert r.json() == {"lida": True}
    assert cursor.execute.call_args.args[1] == (12, 10)
    conn.commit.assert_called_once()


def test_notificacao_indisponivel(cliente, banco):
    conn, cursor = banco
    cursor.fetchone.return_value = None

    r = cliente.patch(BASE + "/99/leitura")

    assert r.status_code == 404
    assert cursor.execute.call_count == 1
    conn.rollback.assert_called_once()
    conn.commit.assert_not_called()


def test_ler_todas(cliente, banco):
    conn, cursor = banco

    cursor.fetchall.return_value = [
        {"id_notificacao": 12},
        {"id_notificacao": 13}
    ]

    r = cliente.patch(BASE + "/ler-todas")

    assert r.status_code == 200
    assert r.json()["notificacoes_lidas"] == 2
    assert cursor.executemany.call_args.args[1] == [
        (12, 10), (13, 10)
    ]
    conn.commit.assert_called_once()


def test_sem_autenticacao():
    r = TestClient(app).get(BASE + "/contador")
    assert r.status_code in (401, 403)


@pytest.mark.parametrize("tipo,campo", [
    ("SOLICITACAO_CONEXAO", "solicitacoes_conexao"),
    ("CONEXAO_ACEITA", "conexoes_aceitas"),
    ("NOVA_MENSAGEM", "mensagens")
])
def test_servico_notificacao(tipo, campo):
    cursor = MagicMock()
    cursor.rowcount = 1

    assert registrar_notificacao(
        cursor, 10, tipo, 12, "Teste"
    )

    sql, parametros = cursor.execute.call_args.args

    assert campo in sql
    assert "u.ativo = 1" in sql
    assert "u.deletado_em IS NULL" in sql
    assert parametros == (tipo, 12, "Teste", 10)


def test_notificacao_desabilitada():
    cursor = MagicMock()
    cursor.rowcount = 0

    assert not registrar_notificacao(
        cursor, 10, "CONEXAO_ACEITA", 12, "Teste"
    )


def test_evento_invalido():
    cursor = MagicMock()

    with pytest.raises(ValueError):
        registrar_notificacao(
            cursor, 10, "INVALIDO", 12, "Teste"
        )

    cursor.execute.assert_not_called()
