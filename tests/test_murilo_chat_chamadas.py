import pytest

from fastapi import HTTPException

from chat.chamadas_service import validar_transicao


def chamada(estado):
    return {
        "id_usuario_origem": 1,
        "id_usuario_destino": 2,
        "status": estado
    }


@pytest.mark.parametrize(
    "estado, usuario, acao, esperado",
    [
        ("chamando", 2, "aceitar", "aceita"),
        ("chamando", 2, "recusar", "recusada"),
        ("chamando", 1, "cancelar", "cancelada"),
        ("aceita", 1, "encerrar", "encerrada"),
        ("aceita", 2, "encerrar", "encerrada"),
    ]
)
def test_transicoes_validas(
    estado, usuario, acao, esperado
):
    assert validar_transicao(
        chamada(estado), usuario, acao
    ) == esperado


@pytest.mark.parametrize(
    "estado, usuario, acao, status",
    [
        ("chamando", 1, "aceitar", 403),
        ("chamando", 1, "recusar", 403),
        ("chamando", 2, "cancelar", 403),
        ("chamando", 3, "aceitar", 404),
        ("aceita", 3, "encerrar", 404),
        ("encerrada", 2, "aceitar", 409),
        ("expirada", 2, "aceitar", 409),
        ("recusada", 2, "aceitar", 409),
        ("cancelada", 2, "aceitar", 409),
        ("aceita", 1, "cancelar", 409),
        ("chamando", 1, "encerrar", 409),
        ("encerrada", 1, "encerrar", 409),
        ("chamando", 1, "invalida", 400),
    ]
)
def test_transicoes_proibidas(
    estado, usuario, acao, status
):
    with pytest.raises(HTTPException) as erro:
        validar_transicao(
            chamada(estado), usuario, acao
        )

    assert erro.value.status_code == status
