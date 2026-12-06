from contextlib import contextmanager
from datetime import datetime, timedelta
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

from chat import chamadas_routes as rotas
from social.chat_routes import NovaMensagem
from uuid import uuid4


@pytest.fixture
def ambiente(monkeypatch):
    conn = MagicMock()
    cursor = MagicMock()

    cursor.lastrowid = 100

    chamada = {
        "id_chamada": 10,
        "modalidade": "empresa",
        "id_chat": 20,
        "id_usuario_origem": 1,
        "id_usuario_destino": 2,
        "status": "chamando",
        "tipo": "voz"
    }

    @contextmanager
    def banco():
        try:
            yield conn, cursor
        except Exception:
            conn.rollback()
            raise

    monkeypatch.setattr(rotas, "banco_chat", banco)

    monkeypatch.setattr(
        rotas,
        "autorizar_chamada",
        lambda *a: (2, chamada)
    )

    alterar = MagicMock(return_value={
        "id_chamada": 10,
        "status": "recusada"
    })

    monkeypatch.setattr(
        rotas, "alterar_chamada", alterar
    )

    monkeypatch.setattr(
        rotas,
        "candidato_conexao",
        lambda *a: 30
    )

    monkeypatch.setattr(
        rotas,
        "autorizar_chat",
        MagicMock()
    )

    return conn, cursor, chamada, alterar


def dados_resposta(texto="Estou ocupado no momento."):
    return NovaMensagem(
        conteudo=texto,
        uuid_cliente=uuid4()
    )


@pytest.mark.parametrize("modalidade", ["empresa", "social"])
def test_resposta_rapida_registra_mensagem(
    ambiente, modalidade
):
    conn, cursor, chamada, alterar = ambiente
    chamada["modalidade"] = modalidade

    resultado = rotas.responder_chamada(
        dados=dados_resposta(),
        id_chamada=10,
        token={"sub": "2"}
    )

    assert resultado["mensagem_enviada"] is True
    assert resultado["status"] == "recusada"
    assert resultado["id_mensagem"] == 100

    alterar.assert_called_once_with(
        cursor, 10, 2, "recusar"
    )

    conn.commit.assert_called_once()

    tabela = (
        "INSERT INTO mensagens_candidatos"
        if modalidade == "social"
        else "INSERT INTO mensagens ("
    )

    assert any(
        tabela in chamada_sql.args[0]
        for chamada_sql in cursor.execute.call_args_list
    )


def test_remetente_nao_pode_responder(
    ambiente, monkeypatch
):
    conn, cursor, chamada, alterar = ambiente

    monkeypatch.setattr(
        rotas,
        "autorizar_chamada",
        lambda *a: (1, chamada)
    )

    with pytest.raises(HTTPException) as erro:
        rotas.responder_chamada(
            dados=dados_resposta(),
            id_chamada=10,
            token={"sub": "1"}
        )

    assert erro.value.status_code == 403
    alterar.assert_not_called()
    conn.commit.assert_not_called()


@pytest.mark.parametrize(
    "status",
    ["aceita", "recusada", "cancelada", "expirada", "encerrada"]
)
def test_resposta_exige_chamada_pendente(
    ambiente, status
):
    conn, cursor, chamada, alterar = ambiente
    chamada["status"] = status

    with pytest.raises(HTTPException) as erro:
        rotas.responder_chamada(
            dados=dados_resposta(),
            id_chamada=10,
            token={"sub": "2"}
        )

    assert erro.value.status_code == 409
    alterar.assert_not_called()
    conn.commit.assert_not_called()


def test_falha_no_envio_nao_confirma_transacao(
    ambiente
):
    conn, cursor, chamada, alterar = ambiente

    cursor.execute.side_effect = HTTPException(
        503, "Falha simulada."
    )

    with pytest.raises(HTTPException):
        rotas.responder_chamada(
            dados=dados_resposta(),
            id_chamada=10,
            token={"sub": "2"}
        )

    conn.commit.assert_not_called()
    conn.rollback.assert_called_once()


def test_terceiro_nao_autorizado(
    ambiente, monkeypatch
):
    conn, cursor, chamada, alterar = ambiente

    def negar(*args):
        raise HTTPException(404, "Chamada indisponivel.")

    monkeypatch.setattr(
        rotas, "autorizar_chamada", negar
    )

    with pytest.raises(HTTPException) as erro:
        rotas.responder_chamada(
            dados=dados_resposta(),
            id_chamada=10,
            token={"sub": "999"}
        )

    assert erro.value.status_code == 404
    alterar.assert_not_called()
    cursor.execute.assert_not_called()
    conn.commit.assert_not_called()


def test_historico_calcula_duracao(
    ambiente, monkeypatch
):
    conn, cursor, chamada, alterar = ambiente

    monkeypatch.setattr(
        rotas,
        "autorizar_conversa",
        lambda *a: (2, 1)
    )

    monkeypatch.setattr(
        rotas, "expirar_chamadas", MagicMock()
    )

    monkeypatch.setattr(
        rotas, "limpar_chamadas_invalidas", MagicMock()
    )

    inicio = datetime(2026, 12, 5, 20, 0)

    cursor.fetchall.return_value = [{
        "id_chamada": 10,
        "tipo": "video",
        "status": "encerrada",
        "id_usuario_origem": 1,
        "criada_em": inicio,
        "atendida_em": inicio,
        "encerrada_em": inicio + timedelta(seconds=125)
    }]

    from fastapi import Response

    response = Response()

    resultado = rotas.consultar_historico_chamadas(
        modalidade="empresa",
        response=response,
        id_chat=20,
        antes_de=0,
        limite=50,
        token={"sub": "2"}
    )

    assert len(resultado["items"]) == 1

    item = resultado["items"][0]

    assert item["duracao_segundos"] == 125
    assert item["minha"] is False
    assert resultado["tem_mais"] is False

    assert response.headers["Cache-Control"] == (
        "private, no-store"
    )


def test_historico_rejeita_conversa_nao_autorizada(
    ambiente, monkeypatch
):
    conn, cursor, chamada, alterar = ambiente

    def negar(*args):
        raise HTTPException(404, "Conversa indisponivel.")

    monkeypatch.setattr(
        rotas, "autorizar_conversa", negar
    )

    from fastapi import Response

    with pytest.raises(HTTPException) as erro:
        rotas.consultar_historico_chamadas(
            modalidade="social",
            response=Response(),
            id_chat=999,
            antes_de=0,
            limite=50,
            token={"sub": "2"}
        )

    assert erro.value.status_code == 404
    cursor.execute.assert_not_called()
    conn.commit.assert_not_called()
