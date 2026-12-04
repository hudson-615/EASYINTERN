import pytest

from uuid import uuid4
from pydantic import ValidationError

from seguranca.moderacao import validar_conteudo_profissional
from chat.schemas import EnviarMensagem
from social.chat_routes import NovaMensagem


@pytest.mark.parametrize("texto", [
    "Bom dia! Podemos marcar uma entrevista?",
    "Trabalho com Python e MySQL.",
    "Preciso melhorar meu curriculo.",
    "Obrigado pela oportunidade.",
])
def test_mensagem_profissional(texto):

    assert validar_conteudo_profissional(texto) == texto


@pytest.mark.parametrize("texto", [
    "Vai se foder",
    "IMBECIL",
    "Arrombado",
    "filho-da-puta",
    "vai tomar no cu",
])
def test_mensagem_ofensiva(texto):

    with pytest.raises(ValueError):
        validar_conteudo_profissional(texto)


@pytest.mark.parametrize("modelo", [
    EnviarMensagem,
    NovaMensagem,
])
def test_bloqueio_nos_dois_chats(modelo):

    with pytest.raises(ValidationError):

        modelo(
            conteudo="imbecil",
            uuid_cliente=uuid4()
        )


@pytest.mark.parametrize("modelo", [
    EnviarMensagem,
    NovaMensagem,
])
def test_mensagem_valida_nos_dois_chats(modelo):

    dados = modelo(
        conteudo="Ola, podemos conversar?",
        uuid_cliente=uuid4()
    )

    assert dados.conteudo == "Ola, podemos conversar?"
