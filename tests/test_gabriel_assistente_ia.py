
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException
from ia.assistente_routes import PerguntaIA, conversar

TOKEN = {"sub": "18"}
BASE = "ia.assistente_routes"


def test_chat_resposta_valida():
    conn = MagicMock()
    cur = conn.cursor.return_value
    cur.fetchall.return_value = []

    with (
        patch(BASE + ".conectar", return_value=conn),
        patch(BASE + "._candidato_autorizado", return_value=7),
        patch(BASE + ".montar_perfil_candidato", return_value="Python"),
        patch(BASE + ".ollama.Client") as cliente
    ):
        cliente.return_value.chat.return_value = {
            "message": {"content": "Estude Python."}
        }

        resultado = conversar(
            PerguntaIA(mensagem="Como melhorar meu perfil?"),
            TOKEN
        )

    assert resultado["resposta"] == "Estude Python."
    assert resultado["origem"] == "IA"


def test_chat_bloqueia_candidatura_alheia():
    conn = MagicMock()
    conn.cursor.return_value.fetchone.return_value = None

    with (
        patch(BASE + ".conectar", return_value=conn),
        patch(BASE + "._candidato_autorizado", return_value=7),
        patch(BASE + ".ollama.Client") as cliente
    ):
        with pytest.raises(HTTPException) as erro:
            conversar(
                PerguntaIA(
                    mensagem="Analise esta vaga",
                    id_candidatura=999
                ),
                TOKEN
            )

        cliente.assert_not_called()

    assert erro.value.status_code == 404


def test_chat_bloqueia_pergunta_vazia():
    with pytest.raises(HTTPException) as erro:
        conversar(PerguntaIA(mensagem="   "), TOKEN)

    assert erro.value.status_code == 422


def test_chat_ollama_indisponivel():
    conn = MagicMock()
    conn.cursor.return_value.fetchall.return_value = []

    with (
        patch(BASE + ".conectar", return_value=conn),
        patch(BASE + "._candidato_autorizado", return_value=7),
        patch(BASE + ".montar_perfil_candidato", return_value="Python"),
        patch(BASE + ".ollama.Client") as cliente
    ):
        cliente.return_value.chat.side_effect = RuntimeError("Offline")

        with pytest.raises(HTTPException) as erro:
            conversar(PerguntaIA(mensagem="Como melhorar meu curriculo?"), TOKEN)

    assert erro.value.status_code == 503
