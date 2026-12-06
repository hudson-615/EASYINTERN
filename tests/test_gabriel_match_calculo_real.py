import json
from unittest.mock import patch

import pytest

from ia import ia_eazyintern as motor


REQUISITOS = [
    {
        "id_tag": 1,
        "nome": "Python",
        "peso": 3,
        "obrigatorio": 1,
    },
    {
        "id_tag": 2,
        "nome": "MySQL",
        "peso": 1,
        "obrigatorio": 0,
    },
]


@pytest.mark.parametrize(
    "habilidades,esperado",
    [
        (set(), 0),
        ({1}, 75),
        ({2}, 25),
        ({1, 2}, 100),
        ({99}, 0),
        ({1, 99}, 75),
    ]
)
def test_formula_real(habilidades, esperado):

    resultado = motor.calcular_score_ponderado(
        habilidades,
        REQUISITOS
    )

    assert resultado == esperado


@pytest.mark.parametrize(
    "habilidades,esperado",
    [
        (set(), 0),
        ({1}, 75),
        ({2}, 25),
        ({1, 2}, 100),
    ]
)
def test_motor_real_sem_ollama(habilidades, esperado):

    candidatura = {
        "id_candidatura": 1,
        "id_candidato": 2,
        "id_vaga": 3,
        "versao_avaliacao": 1,
        "versao_habilidades": 1,
    }

    with patch.object(
        motor, "obter_candidatura",
        return_value=candidatura
    ), patch.object(
        motor, "obter_habilidades_para_score",
        return_value=(habilidades, REQUISITOS)
    ), patch.object(
        motor, "montar_perfil_candidato",
        return_value="Perfil profissional de teste"
    ), patch.object(
        motor, "analisar_com_llama",
        side_effect=RuntimeError("Ollama indisponivel")
    ) as ollama:

        dados = motor.avaliar_match_objetivo(1)

        assert dados["match_score"] == esperado

        campos = {
            campo: dados[campo]
            for campo in motor.CAMPOS_AVALIACAO
        }

        motor.validar_resposta_ia(
            json.dumps(campos, ensure_ascii=False)
        )

        ollama.assert_not_called()


def test_vaga_sem_requisitos():

    assert motor.calcular_score_ponderado(
        {1}, []
    ) is None


@pytest.mark.parametrize("habilidades", [set(), {1}, {1, 2}])
def test_match_evita_consulta_redundante_v4(habilidades):
    candidatura = {"id_candidatura": 1, "id_candidato": 2,
                   "id_vaga": 3, "versao_avaliacao": 1,
                   "versao_habilidades": 1}
    with patch.object(motor, "obter_candidatura", return_value=candidatura), \
         patch.object(motor, "obter_habilidades_para_score",
                      return_value=(habilidades, REQUISITOS)), \
         patch.object(motor, "montar_perfil_candidato") as perfil:
        resultado = motor.avaliar_match_objetivo(1)
        assert resultado["match_score"] == motor.calcular_score_ponderado(
            habilidades, REQUISITOS)
        perfil.assert_not_called()


def test_match_preserva_fallback_sem_nome_v4():
    candidatura = {"id_candidatura": 1, "id_candidato": 2,
                   "id_vaga": 3, "versao_avaliacao": 1,
                   "versao_habilidades": 1}
    requisitos = [{"id_tag": 1, "peso": 1}]
    with patch.object(motor, "obter_candidatura", return_value=candidatura), \
         patch.object(motor, "obter_habilidades_para_score",
                      return_value=({1}, requisitos)), \
         patch.object(motor, "montar_perfil_candidato",
                      return_value="Habilidades: Python") as perfil:
        resultado = motor.avaliar_match_objetivo(1)
        perfil.assert_called_once_with(2)
        assert resultado["match_score"] == 100
        assert "Python" in resultado["pontos_fortes"]
