from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from mysql.connector import Error

from app import app
from usuarios.routes import obter_usuario_autenticado

BASE = "/api/social/chat"
CHAT = BASE + "/conversas/12"
MSG = CHAT + "/mensagens"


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
    cursor.fetchone.return_value = {"id_candidato": 5}
    cursor.fetchall.return_value = []
    cursor.lastrowid = 12
    cursor.rowcount = 1

    with patch("social.routes.conectar", return_value=conn):
        yield conn, cursor


def payload(texto="Ola, tudo bem?"):
    return {
        "conteudo": texto,
        "uuid_cliente": str(uuid4())
    }


def autorizar(cursor, *resultados):
    cursor.fetchone.side_effect = [
        {"id_candidato": 5},
        {"id_chat": 12, "id_conexao": 8},
        *resultados
    ]


def test_listar_disponiveis(cliente, banco):
    _, cursor = banco
    cursor.fetchall.return_value = [
        {"id_candidato": 8, "nome": "Teste"}
    ]
    r = cliente.get(BASE + "/disponiveis")
    assert r.status_code == 200
    assert len(r.json()["items"]) == 1
    assert cursor.execute.call_args.args[1] == (5, 5, 5)


def test_criar_conversa(cliente, banco):
    conn, cursor = banco
    cursor.fetchone.side_effect = [
        {"id_candidato": 5},
        {"id_conexao": 8},
        None
    ]
    r = cliente.post(
        BASE + "/conversas",
        json={"id_candidato": 8}
    )
    assert r.status_code == 200
    assert r.json() == {
        "id_chat": 12,
        "criado": True
    }
    conn.commit.assert_called_once()


def test_conversa_existente(cliente, banco):
    _, cursor = banco
    cursor.fetchone.side_effect = [
        {"id_candidato": 5},
        {"id_conexao": 8},
        {"id_chat": 12}
    ]
    r = cliente.post(
        BASE + "/conversas",
        json={"id_candidato": 8}
    )
    assert r.status_code == 200
    assert r.json()["criado"] is False
    assert cursor.execute.call_count == 3


def test_sem_conexao_aceita(cliente, banco):
    conn, cursor = banco
    cursor.fetchone.side_effect = [
        {"id_candidato": 5}, None
    ]
    r = cliente.post(
        BASE + "/conversas",
        json={"id_candidato": 8}
    )
    assert r.status_code == 403
    conn.rollback.assert_called_once()


def test_conversa_consigo_mesmo(cliente, banco):
    r = cliente.post(
        BASE + "/conversas",
        json={"id_candidato": 5}
    )
    assert r.status_code == 400


def test_listar_conversas(cliente, banco):
    _, cursor = banco
    cursor.fetchall.return_value = [
        {"id_chat": 12},
        {"id_chat": 13}
    ]
    r = cliente.get(BASE + "/conversas?limite=1")
    assert r.status_code == 200
    assert len(r.json()["items"]) == 1
    assert r.json()["tem_proxima"] is True


def test_enviar_mensagem(cliente, banco):
    conn, cursor = banco

    autorizar(cursor, None, {
        "id_mensagem": 20,
        "conteudo": "Ola, tudo bem?"
    })

    r = cliente.post(MSG, json=payload())
    assert r.status_code == 200
    assert r.json()["criado"] is True
    assert r.json()["minha"] is True
    conn.commit.assert_called_once()


def test_mensagem_duplicada(cliente, banco):
    _, cursor = banco
    autorizar(cursor, {
        "id_mensagem": 20,
        "conteudo": "Ola, tudo bem?"
    })

    r = cliente.post(MSG, json=payload())
    assert r.status_code == 200
    assert r.json()["criado"] is False
    assert cursor.execute.call_count == 3


def test_uuid_com_conteudo_diferente(cliente, banco):
    _, cursor = banco
    autorizar(cursor, {
        "id_mensagem": 20,
        "conteudo": "Outra mensagem"
    })

    r = cliente.post(MSG, json=payload())
    assert r.status_code == 409


@pytest.mark.parametrize("texto", [
    "", "   ", "a" * 2001
])
def test_conteudo_invalido(cliente, texto):
    r = cliente.post(MSG, json=payload(texto))
    assert r.status_code == 422


def test_uuid_invalido(cliente):
    r = cliente.post(MSG, json={
        "conteudo": "Ola",
        "uuid_cliente": "invalido"
    })
    assert r.status_code == 422


def test_listar_mensagens(cliente, banco):
    _, cursor = banco
    autorizar(cursor)

    cursor.fetchone.side_effect = [
        *list(cursor.fetchone.side_effect),
        {"ultimo": 20}
    ]

    cursor.fetchall.return_value = [
        {"id_mensagem": 21, "id_remetente": 8},
        {"id_mensagem": 20, "id_remetente": 5}
    ]

    r = cliente.get(MSG)
    assert r.status_code == 200

    assert r.json()["ultimo_lido_destinatario"] == 20

    items = r.json()["items"]
    assert items[0]["id_mensagem"] == 20
    assert items[0]["minha"] is True
    assert items[1]["minha"] is False


def test_cursores_incompativeis(cliente):
    r = cliente.get(MSG + "?antes_de=20&depois_de=10")
    assert r.status_code == 422


@pytest.mark.parametrize("metodo,rota", [
    ("GET", MSG),
    ("POST", MSG),
    ("PATCH", CHAT + "/leitura?ate_id=20")
])
def test_conversa_de_terceiros(cliente, banco, metodo, rota):
    conn, cursor = banco

    cursor.fetchone.side_effect = [
        {"id_candidato": 5},
        None
    ]

    kwargs = {"json": payload()} if metodo == "POST" else {}
    r = cliente.request(metodo, rota, **kwargs)

    assert r.status_code == 404
    conn.commit.assert_not_called()
    conn.rollback.assert_called_once()


def test_marcar_leitura(cliente, banco):
    conn, cursor = banco
    autorizar(cursor, {"id_mensagem": 20})

    r = cliente.patch(CHAT + "/leitura?ate_id=20")

    assert r.status_code == 200
    assert r.json()["marcadas"] == 1
    assert cursor.execute.call_args.args[1] == (12, 5, 20)
    conn.commit.assert_called_once()


def test_empresa_bloqueada(cliente, banco):
    app.dependency_overrides[obter_usuario_autenticado] = lambda: {
        "sub": "10",
        "tipo_usuario": "empresa"
    }

    r = cliente.get(BASE + "/conversas")
    assert r.status_code == 403


def test_sem_autenticacao(cliente):
    app.dependency_overrides.pop(
        obter_usuario_autenticado, None
    )
    r = cliente.get(BASE + "/conversas")
    assert r.status_code in (401, 403)


def test_banco_indisponivel(cliente, banco):
    conn, cursor = banco
    cursor.execute.side_effect = Error(
        msg="Banco indisponivel",
        errno=2006
    )

    r = cliente.get(BASE + "/conversas")
    assert r.status_code == 503
    conn.rollback.assert_called_once()

def consultas_notificacao(cursor):
    return [
        chamada.args
        for chamada in cursor.execute.call_args_list
        if "INSERT INTO notificacoes_ws" in chamada.args[0]
    ]


def test_notificacao_integrada_destinatario(cliente, banco):
    _, cursor = banco

    autorizar(cursor, None, {
        "id_mensagem": 12,
        "conteudo": "Ola, tudo bem?"
    })

    r = cliente.post(MSG, json=payload())

    assert r.status_code == 200

    consultas = consultas_notificacao(cursor)
    assert len(consultas) == 1
    sql, parametros = consultas[0]

    assert "NOVA_MENSAGEM_SOCIAL" in sql
    assert "co.status = 'aceita'" in sql
    assert parametros == (12, 5, 12, 5, 5)


def test_notificacao_integrada_sem_duplicacao(cliente, banco):
    _, cursor = banco

    autorizar(cursor, {
        "id_mensagem": 20,
        "conteudo": "Ola, tudo bem?"
    })

    r = cliente.post(MSG, json=payload())

    assert r.status_code == 200
    assert not consultas_notificacao(cursor)


def test_notificacao_integrada_sem_permissao(cliente, banco):
    _, cursor = banco

    cursor.fetchone.side_effect = [
        {"id_candidato": 5},
        None
    ]

    r = cliente.post(MSG, json=payload())

    assert r.status_code == 404
    assert not consultas_notificacao(cursor)


def test_notificacao_integrada_preferencias(cliente, banco):
    _, cursor = banco

    autorizar(cursor, None, {
        "id_mensagem": 12,
        "conteudo": "Ola, tudo bem?"
    })

    r = cliente.post(MSG, json=payload())
    assert r.status_code == 200

    sql = consultas_notificacao(cursor)[0][0]

    assert "preferencias_notificacoes" in sql
    assert "COALESCE(p.mensagens, 1) = 1" in sql


def test_notificacao_integrada_leitura(cliente, banco):
    _, cursor = banco

    autorizar(cursor, {"id_mensagem": 20})

    r = cliente.patch(CHAT + "/leitura?ate_id=20")

    assert r.status_code == 200

    consultas = [
        chamada.args
        for chamada in cursor.execute.call_args_list
        if "UPDATE notificacoes_ws" in chamada.args[0]
    ]

    assert len(consultas) == 1
    sql, parametros = consultas[0]

    assert "NOVA_MENSAGEM_SOCIAL" in sql
    assert "n.id_usuario = %s" in sql
    assert parametros == (10, 12, 5, 20)


def test_contador_social_integrado(cliente, banco):
    _, cursor = banco

    cursor.fetchone.side_effect = [
        {"id_candidato": 5},
        {"total": 3}
    ]

    r = cliente.get(BASE + "/contador")

    assert r.status_code == 200
    assert r.json() == {"nao_lidas": 3}

    sql, parametros = cursor.execute.call_args.args

    assert "co.status = 'aceita'" in sql
    assert "m.lida_em IS NULL" in sql
    assert parametros == (5, 5, 5)
