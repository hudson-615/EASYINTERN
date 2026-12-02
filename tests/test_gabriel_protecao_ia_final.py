
import pytest

from unittest.mock import MagicMock
from concurrent.futures import ThreadPoolExecutor

from ia.protecao_ia import (
    ControleIA,
    LimiteIA,
    minimizar_texto,
    minimizar_contexto,
)


def test_rate_limit():
    controle = ControleIA()

    for _ in range(5):
        controle.registrar("1")

    with pytest.raises(LimiteIA):
        controle.registrar("1")


def test_usuarios_independentes():
    controle = ControleIA()

    for _ in range(5):
        controle.registrar("1")

    controle.registrar("2")


def test_rate_limit_expira():
    agora = [100.0]

    controle = ControleIA(
        relogio=lambda: agora[0]
    )

    for _ in range(5):
        controle.registrar("1")

    agora[0] += 61

    controle.registrar("1")


def test_limite_de_registros():
    controle = ControleIA(max_usuarios=2)

    controle.registrar("1")
    controle.registrar("2")

    with pytest.raises(LimiteIA):
        controle.registrar("3")


def test_inferencia_simultanea_bloqueada():
    controle = ControleIA()

    def segunda():
        with pytest.raises(LimiteIA):
            with controle.reservar("2"):
                pytest.fail("Concorrencia nao bloqueada")

    with controle.reservar("1"):
        with ThreadPoolExecutor(max_workers=1) as executor:
            executor.submit(segunda).result(timeout=5)


def test_liberacao_apos_falha():
    controle = ControleIA()

    with pytest.raises(RuntimeError):
        with controle.reservar("1"):
            raise RuntimeError("Ollama indisponivel")

    with controle.reservar("2"):
        pass


def test_match_e_chat_compartilham_capacidade():
    controle = ControleIA()

    with controle.reservar():
        with pytest.raises(LimiteIA):
            with controle.reservar("1"):
                pytest.fail("IA sobrecarregada")


def test_rate_limit_nao_trava_semaforo():
    controle = ControleIA(max_requisicoes=1)

    with controle.reservar("1"):
        pass

    with pytest.raises(LimiteIA):
        with controle.reservar("1"):
            pass

    with controle.reservar("2"):
        pass


@pytest.mark.parametrize("dado", [
    "teste@example.com",
    "000.000.000-00",
    "(11) 99999-0000",
    "11999990000",
])
def test_redacao_dados_pessoais(dado):
    assert dado not in minimizar_texto(dado)


def test_preserva_dados_profissionais():
    texto = "Python, MySQL e Git"

    assert minimizar_texto(texto) == texto


def test_contexto_exclui_dados_desnecessarios():
    contexto = {
        "email": "teste@example.com",
        "nome": "Pessoa Teste",
        "cpf": "000.000.000-00",
        "telefone": "11999990000",
        "match_score": 90,
        "candidatura": {
            "id_vaga": 123,
            "status": "pendente",
            "feedback_recrutador": "Informacao privada",
        },
    }

    resultado = minimizar_contexto(contexto)

    assert resultado == {
        "match_score": 90,
        "candidatura": {
            "status": "pendente"
        },
    }


def test_contexto_preserva_requisitos():
    resultado = minimizar_contexto({
        "match_score": 100,
        "requisitos_atendidos": ["Python", "Git"],
        "requisitos_nao_identificados": [],
    })

    assert resultado["match_score"] == 100
    assert resultado["requisitos_atendidos"] == [
        "Python", "Git"
    ]


def test_formacoes_minimizadas():
    resultado = minimizar_contexto({
        "formacoes": [{
            "nome_curso": "Informatica",
            "status": "Cursando",
            "semestre_atual": 2,
            "ano_conclusao": 2026,
            "id_usuario": 123,
        }]
    })

    formacao = resultado["formacoes"][0]

    assert "id_usuario" not in formacao
    assert "ano_conclusao" not in formacao
    assert formacao["nome_curso"] == "Informatica"


def test_tamanho_texto_limitado():
    assert len(minimizar_texto("x" * 10000)) == 2000


def test_capacidade_recuperada_apos_sucesso():
    controle = ControleIA()

    with controle.reservar("1"):
        pass

    with controle.reservar("2"):
        pass
