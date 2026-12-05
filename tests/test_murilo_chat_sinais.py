import json

import pytest

from fastapi import HTTPException

from chat.chamadas_sinais import (
    validar_sinal,
    validar_emissor,
)


@pytest.mark.parametrize(
    "tipo, conteudo",
    [
        ("offer", {"type": "offer", "sdp": "v=0"}),
        ("answer", {"type": "answer", "sdp": "v=0"}),
        ("ice", {"candidate": "candidate:teste"}),
    ]
)
def test_sinal_valido(tipo, conteudo):
    assert json.loads(
        validar_sinal(tipo, conteudo)
    ) == conteudo


@pytest.mark.parametrize(
    "tipo, conteudo, status",
    [
        ("invalido", {}, 400),
        ("offer", [], 400),
        ("offer", {}, 400),
        ("offer", {"type": "answer", "sdp": "v=0"}, 400),
        ("offer", {"type": "offer", "sdp": ""}, 400),
        ("ice", {}, 400),
        ("ice", {"candidate": 123}, 400),
        ("ice", {"candidate": "x" * 4097}, 400),
        (
            "offer",
            {"type": "offer", "sdp": "x" * 40000},
            413
        ),
    ]
)
def test_sinal_invalido(tipo, conteudo, status):
    with pytest.raises(HTTPException) as erro:
        validar_sinal(tipo, conteudo)

    assert erro.value.status_code == status


@pytest.mark.parametrize(
    "usuario, tipo",
    [
        (1, "offer"),
        (2, "answer"),
        (1, "ice"),
        (2, "ice"),
    ]
)
def test_emissor_autorizado(usuario, tipo):
    validar_emissor(
        {
            "id_usuario_origem": 1,
            "id_usuario_destino": 2,
            "status": "aceita"
        },
        usuario,
        tipo
    )


@pytest.mark.parametrize(
    "usuario, tipo, estado, status",
    [
        (2, "offer", "aceita", 403),
        (1, "answer", "aceita", 403),
        (3, "ice", "aceita", 404),
        (1, "offer", "chamando", 409),
        (2, "answer", "encerrada", 409),
        (1, "ice", "cancelada", 409),
    ]
)
def test_emissor_proibido(
    usuario, tipo, estado, status
):
    with pytest.raises(HTTPException) as erro:
        validar_emissor(
            {
                "id_usuario_origem": 1,
                "id_usuario_destino": 2,
                "status": estado
            },
            usuario,
            tipo
        )

    assert erro.value.status_code == status
