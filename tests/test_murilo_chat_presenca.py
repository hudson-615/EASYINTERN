from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from chat.presenca_service import (
    registrar_presenca,
    consultar_presenca,
    atualizar_presenca,
)


def test_registrar_sessao_valida():
    cursor = MagicMock()

    cursor.fetchone.return_value = {
        "versao_sessao": 3
    }

    registrar_presenca(cursor, 17, 3)

    assert cursor.execute.call_count == 2

    consulta, parametros = cursor.execute.call_args.args

    assert "INSERT INTO chat_presenca" in consulta
    assert parametros == (17, 3, 3)


def test_bloquear_sessao_revogada():
    cursor = MagicMock()

    cursor.fetchone.return_value = {
        "versao_sessao": 4
    }

    with pytest.raises(HTTPException) as erro:
        registrar_presenca(cursor, 17, 3)

    assert erro.value.status_code == 401
    assert cursor.execute.call_count == 1


def test_bloquear_usuario_indisponivel():
    cursor = MagicMock()
    cursor.fetchone.return_value = None

    with pytest.raises(HTTPException) as erro:
        registrar_presenca(cursor, 17, 1)

    assert erro.value.status_code == 401
    assert cursor.execute.call_count == 1


@pytest.mark.parametrize(
    "estado",
    ["online", "ausente", "offline"]
)
def test_consultar_estado(estado):
    cursor = MagicMock()

    cursor.fetchone.return_value = {
        "estado": estado
    }

    assert consultar_presenca(
        cursor, 17
    ) == {"estado": estado}


def test_usuario_sem_presenca():
    cursor = MagicMock()
    cursor.fetchone.return_value = None

    assert consultar_presenca(
        cursor, 17
    ) == {"estado": "offline"}


@pytest.mark.parametrize(
    "versao",
    [None, 0, -1, "1", True]
)
def test_versao_sessao_invalida(versao):
    with patch(
        "chat.presenca_service.banco_chat"
    ) as banco:
        with pytest.raises(HTTPException) as erro:
            atualizar_presenca({
                "sub": "17",
                "versao_sessao": versao
            })

        assert erro.value.status_code == 401
        banco.assert_not_called()


def test_consulta_respeita_versao_sessao():
    cursor = MagicMock()

    cursor.fetchone.return_value = {
        "estado": "offline"
    }

    consultar_presenca(cursor, 17)

    consulta, parametros = cursor.execute.call_args.args

    assert "p.versao_sessao = u.versao_sessao" in consulta
    assert "u.ativo = 1" in consulta
    assert "u.deletado_em IS NULL" in consulta
    assert parametros == (17,)
