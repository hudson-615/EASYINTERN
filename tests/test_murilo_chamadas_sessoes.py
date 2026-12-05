from unittest.mock import MagicMock

import pytest

from chat.chamadas_service import (
    validar_sessoes_chamada,
    bloquear_usuarios,
)

from fastapi import HTTPException


def chamada():
    return {
        "id_usuario_origem": 1,
        "id_usuario_destino": 2,
        "versao_sessao_origem": 3,
        "versao_sessao_destino": 4,
    }


@pytest.mark.parametrize(
    "registros, esperado",
    [
        (
            [
                {"id_usuario": 1, "versao_sessao": 3},
                {"id_usuario": 2, "versao_sessao": 4},
            ],
            True
        ),
        (
            [
                {"id_usuario": 1, "versao_sessao": 5},
                {"id_usuario": 2, "versao_sessao": 4},
            ],
            False
        ),
        (
            [
                {"id_usuario": 1, "versao_sessao": 3},
                {"id_usuario": 2, "versao_sessao": 5},
            ],
            False
        ),
        (
            [{"id_usuario": 1, "versao_sessao": 3}],
            False
        ),
        (
            [{"id_usuario": 2, "versao_sessao": 4}],
            False
        ),
        ([], False),
    ]
)
def test_validar_sessoes(registros, esperado):
    cursor = MagicMock()
    cursor.fetchall.return_value = registros

    assert validar_sessoes_chamada(
        cursor, chamada()
    ) is esperado


def test_bloquear_usuarios_validos():
    cursor = MagicMock()

    cursor.fetchall.return_value = [
        {"id_usuario": 1, "versao_sessao": 3},
        {"id_usuario": 2, "versao_sessao": 4},
    ]

    assert bloquear_usuarios(
        cursor, 1, 2
    ) == {1: 3, 2: 4}


def test_bloquear_usuario_indisponivel():
    cursor = MagicMock()
    cursor.fetchall.return_value = []

    with pytest.raises(HTTPException) as erro:
        bloquear_usuarios(cursor, 1, 2)

    assert erro.value.status_code == 404


def test_impedir_chamada_para_si_mesmo():
    cursor = MagicMock()

    with pytest.raises(HTTPException) as erro:
        bloquear_usuarios(cursor, 1, 1)

    assert erro.value.status_code == 400

    cursor.execute.assert_not_called()
