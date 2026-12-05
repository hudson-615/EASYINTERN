from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from ia import ia_eazyintern as motor
from dashboard import empresa_routes as empresa


@pytest.mark.parametrize("score", [0, 33, 67, 100])
def test_match_independente_ollama(score):

    candidatura = {
        "id_candidatura": 1,
        "id_candidato": 2,
        "id_vaga": 3,
        "versao_avaliacao": 1,
        "versao_habilidades": 1,
    }

    parecer = {
        "veredito": "Compatibilidade objetiva",
        "pontos_fortes": "Python",
        "pontos_atencao": "Git",
    }

    with patch.multiple(
        motor,
        obter_candidatura=MagicMock(return_value=candidatura),
        obter_habilidades_para_score=MagicMock(return_value=(set(), [])),
        calcular_score_ponderado=MagicMock(return_value=score),
        montar_perfil_candidato=MagicMock(return_value="Perfil teste"),
        _parecer_objetivo=MagicMock(return_value=parecer),
        analisar_com_llama=MagicMock(
            side_effect=RuntimeError("Ollama indisponivel")
        ),
    ):
        dados = motor.avaliar_match_objetivo(1)

        assert dados["match_score"] == score
        assert dados["versao_avaliacao"] == 1

        motor.analisar_com_llama.assert_not_called()


@pytest.mark.parametrize(
    "tipo,ativo,pertence,status",
    [
        ("Candidato", True, True, 403),
        ("Empresa", False, True, 401),
        ("Empresa", True, False, 404),
    ]
)
def test_bloqueio_match(tipo, ativo, pertence, status):

    conexao = MagicMock()

    cursor = conexao.cursor.return_value

    cursor.fetchone.side_effect = [
        {
            "tipo_usuario": tipo,
            "ativo": ativo,
            "deletado_em": None,
            "id_empresa": 10,
        },
        {"id_candidatura": 1} if pertence else None,
    ]

    with patch.object(
        empresa, "conectar", return_value=conexao
    ), patch.object(
        motor, "avaliar_match_objetivo"
    ) as avaliar:

        with pytest.raises(HTTPException) as erro:

            empresa.solicitar_match_empresa(
                1, {"sub": "1"}
            )

        assert erro.value.status_code == status
        avaliar.assert_not_called()


def test_match_empresa_autorizada():

    conexao = MagicMock()
    cursor = conexao.cursor.return_value

    cursor.fetchone.side_effect = [
        {
            "tipo_usuario": "Empresa",
            "ativo": True,
            "deletado_em": None,
            "id_empresa": 10,
        },
        {"id_candidatura": 1},
    ]

    dados = {
        "match_score": 67,
        "veredito": "Compatibilidade objetiva",
        "pontos_fortes": "Python",
        "pontos_atencao": "Git",
        "versao_avaliacao": 1,
        "modelo": "match-objetivo-v1",
    }

    with patch.object(
        empresa, "conectar", return_value=conexao
    ), patch.object(
        motor, "avaliar_match_objetivo", return_value=dados
    ), patch.object(
        motor, "salvar_avaliacao_no_banco"
    ) as salvar:

        resposta = empresa.solicitar_match_empresa(
            1, {"sub": "1"}
        )

        assert resposta["match"]["score"] == 67

        salvar.assert_called_once_with(1, dados)
