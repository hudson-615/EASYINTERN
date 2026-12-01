from unittest.mock import MagicMock, patch
from social.notificacoes_routes import listar_notificacoes


def executar(evento, chat=None, candidato=None):
    conn = MagicMock()
    cursor = MagicMock()
    conn.cursor.return_value = cursor

    cursor.fetchone.side_effect = [
        {"total": 1},
        {"total": 1}
    ]

    cursor.fetchall.return_value = [{
        "id_notificacao": 15,
        "tipo_evento": evento,
        "referencia_id": 30,
        "destino_chat": chat,
        "destino_candidato": candidato,
        "lida": 0
    }]

    with patch(
        "social.notificacoes_routes.conectar",
        return_value=conn
    ):
        resultado = listar_notificacoes(
            pagina=1,
            limite=30,
            token={
                "sub": "10",
                "tipo_usuario": "candidato"
            }
        )

    return resultado, cursor


def test_destino_social():
    resultado, cursor = executar(
        "NOVA_MENSAGEM_SOCIAL", 12, 21
    )

    item = resultado["items"][0]

    assert item["destino_chat"] == 12
    assert item["destino_candidato"] == 21

    sql = cursor.execute.call_args_list[1].args[0]

    assert "AS destino_chat" in sql
    assert "AS destino_candidato" in sql
    assert "FROM mensagens_candidatos ms" in sql


def test_destino_recrutador():
    resultado, cursor = executar(
        "NOVA_MENSAGEM", 8
    )

    item = resultado["items"][0]

    assert item["destino_chat"] == 8
    assert item["destino_candidato"] is None

    sql = cursor.execute.call_args_list[1].args[0]

    assert "FROM mensagens mt" in sql


def test_restricao_por_usuario():
    _, cursor = executar(
        "NOVA_MENSAGEM_SOCIAL", 12, 21
    )

    sql, parametros = cursor.execute.call_args_list[1].args

    assert "n.id_usuario = %s" in sql
    assert parametros == (10, 30, 0)


def test_conexao_aceita_obrigatoria():
    _, cursor = executar("NOVA_MENSAGEM_SOCIAL")

    sql = cursor.execute.call_args_list[1].args[0]

    assert "co.status = 'aceita'" in sql
    assert "cs.id_usuario = n.id_usuario" in sql
    assert "cd.id_usuario = n.id_usuario" in sql
    assert "us.deletado_em IS NULL" in sql
    assert "ud.deletado_em IS NULL" in sql


def test_notificacao_sem_conversa():
    resultado, cursor = executar("CONEXAO_ACEITA")

    item = resultado["items"][0]

    assert item["tipo_evento"] == "CONEXAO_ACEITA"
    assert item["destino_chat"] is None
    assert item["destino_candidato"] is None
    assert cursor.execute.call_count == 3
