from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from usuarios import routes


def test_logout_revoga_sessao():

    conexao = MagicMock()
    cursor = conexao.cursor.return_value
    cursor.rowcount = 1

    with patch.object(
        routes, "conectar", return_value=conexao
    ):
        resposta = routes.encerrar_sessao({
            "sub": "10",
            "versao_sessao": 2
        })

    assert resposta["mensagem"]

    sql, parametros = cursor.execute.call_args.args

    assert "versao_sessao + 1" in sql
    assert parametros == (10, 2)

    conexao.commit.assert_called_once()
    conexao.close.assert_called_once()


def test_logout_sessao_desatualizada():

    conexao = MagicMock()
    cursor = conexao.cursor.return_value
    cursor.rowcount = 0

    with patch.object(
        routes, "conectar", return_value=conexao
    ):
        with pytest.raises(HTTPException) as erro:

            routes.encerrar_sessao({
                "sub": "10",
                "versao_sessao": 1
            })

    assert erro.value.status_code == 401

    conexao.commit.assert_not_called()
    conexao.rollback.assert_called_once()


def test_logout_banco_indisponivel():

    with patch.object(
        routes,
        "conectar",
        side_effect=RuntimeError("Banco indisponivel")
    ):
        with pytest.raises(HTTPException) as erro:

            routes.encerrar_sessao({
                "sub": "10",
                "versao_sessao": 1
            })

    assert erro.value.status_code == 503
