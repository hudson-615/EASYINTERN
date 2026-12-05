from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

from chat.anexos_storage import (
    verificar_cota,
    baixar_anexo,
    listar_anexos,
    gravar_anexo,
    LIMITE_CONVERSA,
)


@pytest.mark.parametrize("modalidade", ["empresa", "social"])
def test_cota_disponivel(modalidade):
    cursor = MagicMock()
    cursor.fetchall.return_value = []

    verificar_cota(cursor, modalidade, 1, 1024)


@pytest.mark.parametrize("modalidade", ["empresa", "social"])
def test_cota_excedida(modalidade):
    cursor = MagicMock()
    cursor.fetchall.return_value = [
        {
            "tamanho_bytes": LIMITE_CONVERSA,
            "recente": 0
        }
    ]

    with pytest.raises(HTTPException) as erro:
        verificar_cota(cursor, modalidade, 1, 1024)

    assert erro.value.status_code == 413


@pytest.mark.parametrize("modalidade", ["empresa", "social"])
def test_limite_por_minuto(modalidade):
    cursor = MagicMock()
    cursor.fetchall.return_value = [
        {"tamanho_bytes": 1024, "recente": 1}
        for _ in range(10)
    ]

    with pytest.raises(HTTPException) as erro:
        verificar_cota(cursor, modalidade, 1, 1024)

    assert erro.value.status_code == 429


@pytest.mark.parametrize("modalidade", ["empresa", "social"])
def test_limite_quantidade(modalidade):
    cursor = MagicMock()
    cursor.fetchall.return_value = [
        {"tamanho_bytes": 1024, "recente": 0}
        for _ in range(500)
    ]

    with pytest.raises(HTTPException) as erro:
        verificar_cota(cursor, modalidade, 1, 1024)

    assert erro.value.status_code == 413


@pytest.mark.parametrize("modalidade", ["empresa", "social"])
def test_download_inexistente(modalidade):
    cursor = MagicMock()
    cursor.fetchone.return_value = None

    with pytest.raises(HTTPException) as erro:
        baixar_anexo(cursor, modalidade, 1, 99)

    assert erro.value.status_code == 404


@pytest.mark.parametrize("modalidade", ["empresa", "social"])
def test_download_privado(modalidade):
    cursor = MagicMock()

    cursor.fetchone.return_value = {
        "nome_original": "portfolio.pdf",
        "mime_type": "application/pdf",
        "dados_arquivo": b"conteudo-teste",
    }

    resposta = baixar_anexo(cursor, modalidade, 1, 2)

    assert resposta.body == b"conteudo-teste"

    assert resposta.headers["cache-control"] == "private, no-store"

    assert resposta.headers["x-content-type-options"] == "nosniff"

    assert resposta.headers["content-disposition"].startswith(
        "attachment;"
    )

    assert resposta.media_type == "application/octet-stream"


@pytest.mark.parametrize("modalidade", ["empresa", "social"])
def test_download_restrito_a_conversa(modalidade):
    cursor = MagicMock()
    cursor.fetchone.return_value = None

    with pytest.raises(HTTPException):
        baixar_anexo(cursor, modalidade, 123, 456)

    consulta, parametros = cursor.execute.call_args.args

    assert "m.id_chat = %s" in consulta
    assert "m.id_mensagem = %s" in consulta
    assert parametros == (123, 456)


@pytest.mark.parametrize("modalidade", ["empresa", "social"])
def test_listagem_sem_conteudo_binario(modalidade):
    cursor = MagicMock()
    cursor.fetchall.return_value = []

    resultado = listar_anexos(cursor, modalidade, 1)

    consulta, parametros = cursor.execute.call_args.args

    assert "dados_arquivo" not in consulta
    assert parametros == (1,)
    assert resultado == {"items": []}


@pytest.mark.parametrize("modalidade", ["empresa", "social"])
def test_gravacao_sem_expor_binario(modalidade):
    cursor = MagicMock()

    resultado = gravar_anexo(
        cursor,
        modalidade,
        1,
        {
            "nome": "portfolio.pdf",
            "mime_type": "application/pdf",
            "tamanho_bytes": 4,
            "dados": b"teste"
        }
    )

    assert resultado["id_mensagem"] == 1
    assert resultado["nome_original"] == "portfolio.pdf"
    assert "dados" not in resultado
    assert "dados_arquivo" not in resultado


def test_modalidade_invalida():
    cursor = MagicMock()

    with pytest.raises(KeyError):
        listar_anexos(cursor, "invalido", 1)

    cursor.execute.assert_not_called()
