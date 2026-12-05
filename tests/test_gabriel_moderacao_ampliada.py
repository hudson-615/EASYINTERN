import pytest

from seguranca.moderacao import validar_conteudo_profissional


@pytest.mark.parametrize("texto", [
    "Oi, tudo bem?",
    "vc pode me ajudar?",
    "blz, vou enviar meu curriculo",
    "pq essa vaga exige Python?",
    "tbm conheco MySQL",
    "Tenho experiencia com computacao.",
    "Trabalho com reputacao digital.",
    "Conheco classificacao de dados.",
    "Meu projeto usa Git e Java.",
    "Posso participar da entrevista?",
])
def test_linguagem_permitida(texto):
    assert validar_conteudo_profissional(texto) == texto


@pytest.mark.parametrize("texto", [
    "imbecil",
    "IDIOTA",
    "1d10t4",
    "1mb3c1l",
    "b.a.b.a.c.a",
    "f.d.p",
    "v s f",
    "seu lixo",
    "vou te matar",
    "vou te espancar",
    "voce nao serve para nada",
    "filho-da-puta",
    "vtnc",
])
def test_linguagem_bloqueada(texto):
    with pytest.raises(ValueError):
        validar_conteudo_profissional(texto)
