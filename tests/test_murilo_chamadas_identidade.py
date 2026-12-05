from unittest.mock import Mock

import pytest
from fastapi import HTTPException

from chat.chamadas_routes import (
    nome_participante_chamada,
    outro_participante,
)


@pytest.mark.parametrize(
    "nome",
    ["Ana Beatriz Souza", "PixelFlow Studio"]
)
def test_nome_real(nome):
    cursor = Mock()

    cursor.fetchone.return_value = {
        "nome": nome
    }

    assert nome_participante_chamada(
        cursor, 10
    ) == nome

    assert cursor.execute.call_args.args[1] == (10,)


@pytest.mark.parametrize(
    "registro",
    [None, {"nome": None}, {"nome": ""}]
)
def test_nome_indisponivel(registro):
    cursor = Mock()
    cursor.fetchone.return_value = registro

    assert nome_participante_chamada(
        cursor, 10
    ) == "Participante"


@pytest.mark.parametrize(
    "usuario, esperado",
    [(10, 20), (20, 10)]
)
def test_outro_participante(usuario, esperado):
    chamada = {
        "id_usuario_origem": 10,
        "id_usuario_destino": 20
    }

    assert outro_participante(
        chamada, usuario
    ) == esperado


def test_terceiro_nao_autorizado():
    chamada = {
        "id_usuario_origem": 10,
        "id_usuario_destino": 20
    }

    with pytest.raises(HTTPException) as erro:
        outro_participante(chamada, 30)

    assert erro.value.status_code == 403
