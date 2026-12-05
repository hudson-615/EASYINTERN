
import pytest

from seguranca.moderacao import validar_conteudo_profissional
from chat.schemas import EnviarMensagem
from social.chat_routes import NovaMensagem
from pydantic import ValidationError
from uuid import uuid4


@pytest.mark.parametrize("texto", [
    "idiota",
    "1d10t4",
    "b a b a c a",
    "f.d.p",
    "p0rr4",
    "ARROMBADO",
    "imb\u00e9cil",
    "vai-se-foder",
    "ot\u00e1rio",
    "i\u200bdiota",
])
def test_bloqueia_variacoes(texto):
    with pytest.raises(ValueError):
        validar_conteudo_profissional(texto)


@pytest.mark.parametrize("texto", [
    "Bom dia, podemos marcar uma entrevista?",
    "Tenho experiencia com Python e MySQL.",
    "Trabalho com computacao.",
    "Tenho conhecimento em JavaScript.",
    "Preciso atualizar meu curriculo.",
    "O projeto utiliza uma biblioteca.",
    "Tenho disponibilidade das 8h as 17h.",
    "Estou estudando fundamentos de programacao.",
    "Obrigado pela oportunidade.",
    "Trabalho com suporte tecnico.",
])
def test_preserva_mensagens_profissionais(texto):
    assert validar_conteudo_profissional(texto) == texto


@pytest.mark.parametrize("modelo", [
    EnviarMensagem,
    NovaMensagem,
])
def test_variacoes_bloqueadas_nos_dois_chats(modelo):
    with pytest.raises(ValidationError):
        modelo(
            conteudo="1d10t4",
            uuid_cliente=uuid4()
        )
