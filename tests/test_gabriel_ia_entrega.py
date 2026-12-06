from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import app
from ia import ia_eazyintern as motor
from ia import servico_avaliacao as servico
from ia import assistente_routes as assistente
from ia import protecao_ia
from dashboard import empresa_routes as empresa


def test_worker_utiliza_motor_objetivo():
    assert servico.avaliar_candidatura is motor.avaliar_match_objetivo


def test_match_automatico_sem_ollama(monkeypatch):

    monkeypatch.setenv("IA_AUTOMATICA", "true")

    conexao = MagicMock()
    cursor = conexao.cursor.return_value

    cursor.rowcount = 1
    cursor.fetchone.side_effect = [
        {"adquirido": 1},
        None,
        {"liberado": 1},
    ]

    candidatura = {
        "id_candidatura": 1,
        "id_candidato": 2,
        "id_vaga": 3,
        "versao_avaliacao": 1,
        "versao_habilidades": 1,
    }

    requisitos = [
        {
            "id_tag": 10,
            "nome": "Python",
            "peso": 3,
            "obrigatorio": 1,
        },
        {
            "id_tag": 20,
            "nome": "MySQL",
            "peso": 1,
            "obrigatorio": 0,
        }
    ]

    with patch.object(
        servico, "conectar", return_value=conexao
    ), patch.object(
        motor, "obter_candidatura",
        return_value=candidatura
    ), patch.object(
        motor, "obter_habilidades_para_score",
        return_value=({10}, requisitos)
    ), patch.object(
        motor, "montar_perfil_candidato",
        return_value="Python"
    ), patch.object(
        motor, "analisar_com_llama",
        side_effect=RuntimeError("Ollama offline")
    ) as ollama, patch.object(
        servico, "salvar_avaliacao_no_banco"
    ) as salvar:

        assert servico.processar_avaliacao(1) is True

        assert salvar.call_args.args[1]["match_score"] == 75

        ollama.assert_not_called()


@pytest.mark.parametrize("metodo,rota", [
    (
        "POST",
        "/api/auth/logout"
    ),
    (
        "POST",
        "/dashboard/api/candidato/ia/match/1"
    ),
    (
        "POST",
        "/dashboard/api/empresa/candidaturas/1/match"
    ),
    (
        "POST",
        "/dashboard/api/empresa/candidaturas/1/analise-ia"
    ),
    (
        "GET",
        "/dashboard/api/candidato/candidaturas/1/historico"
    )
])
def test_novas_rotas_exigem_autenticacao(metodo, rota):

    cliente = TestClient(app)

    resposta = cliente.request(metodo, rota)

    assert resposta.status_code == 401


def test_candidato_nao_avalia_candidatura_alheia():

    conn = MagicMock()
    cur = conn.cursor.return_value
    cur.fetchone.return_value = None

    with patch.object(
        assistente, "conectar", return_value=conn
    ), patch.object(
        assistente, "_candidato_autorizado",
        return_value=10
    ), patch.object(
        motor, "avaliar_match_objetivo"
    ) as avaliar:

        with pytest.raises(HTTPException) as erro:

            assistente.solicitar_match_candidato(
                99, {"sub": "10"}
            )

        assert erro.value.status_code == 404

        avaliar.assert_not_called()


def test_candidato_salva_match():

    conn = MagicMock()
    cur = conn.cursor.return_value
    cur.fetchone.return_value = {"id_candidatura": 1}

    resultado = {
        "match_score": 75,
        "id_candidato": 10,
        "versao_avaliacao": 1
    }

    with patch.object(
        assistente, "conectar", return_value=conn
    ), patch.object(
        assistente, "_candidato_autorizado",
        return_value=10
    ), patch.object(
        motor, "avaliar_match_objetivo",
        return_value=resultado
    ), patch.object(
        motor, "salvar_avaliacao_no_banco"
    ) as salvar:

        resposta = assistente.solicitar_match_candidato(
            1, {"sub": "10"}
        )

        assert resposta["match_score"] == 75

        salvar.assert_called_once_with(1, resultado)


def match_empresa():
    return {
        "match": {
            "score": 75,
            "pontos_fortes": "Python",
            "pontos_atencao": "MySQL",
        }
    }


def test_ia_empresarial_modera_saida_preserva_score():
    with patch.object(
        empresa, "solicitar_match_empresa", return_value=match_empresa()
    ), patch.object(
        protecao_ia, "inferir",
        return_value={"message": {"content": "Voce e um imbecil"}}
    ):
        resposta = empresa.gerar_analise_ia_empresa(1, {"sub": "10"})
        assert resposta["match_score"] == 75
        assert "imbecil" not in resposta["resposta"].lower()
        assert "profissional" in resposta["resposta"]


def test_ia_empresarial_preserva_score():

    with patch.object(
        empresa, "solicitar_match_empresa",
        return_value=match_empresa()
    ), patch.object(
        protecao_ia, "inferir",
        return_value={
            "message": {
                "content": "Sugestao de pergunta tecnica."
            }
        }
    ):

        resposta = empresa.gerar_analise_ia_empresa(
            1, {"sub": "10"}
        )

        assert resposta["match_score"] == 75

        assert resposta["origem"] == "IA"


@pytest.mark.parametrize("falha,status", [
    (protecao_ia.LimiteIA("IA ocupada"), 429),
    (RuntimeError("Ollama indisponivel"), 503),
])
def test_ia_empresarial_trata_indisponibilidade(falha, status):

    with patch.object(
        empresa, "solicitar_match_empresa",
        return_value=match_empresa()
    ), patch.object(
        protecao_ia, "inferir", side_effect=falha
    ):

        with pytest.raises(HTTPException) as erro:

            empresa.gerar_analise_ia_empresa(
                1, {"sub": "10"}
            )

        assert erro.value.status_code == status


def test_ia_empresa_sem_autorizacao():

    with patch.object(
        empresa, "solicitar_match_empresa",
        side_effect=HTTPException(404, "Indisponivel")
    ), patch.object(
        protecao_ia, "inferir"
    ) as inferir:

        with pytest.raises(HTTPException) as erro:

            empresa.gerar_analise_ia_empresa(
                99, {"sub": "10"}
            )

        assert erro.value.status_code == 404

        inferir.assert_not_called()


def test_ia_empresarial_redacao_saida_v3():
    with patch.object(empresa, "solicitar_match_empresa", return_value=match_empresa()), patch.object(
        protecao_ia, "inferir", return_value={"message": {"content": "Contato qa@example.com. Estude Python."}}
    ):
        resposta = empresa.gerar_analise_ia_empresa(1, {"sub": "10"})
    assert resposta["match_score"] == 75
    assert "qa@example.com" not in resposta["resposta"]
    assert "[EMAIL OMITIDO]" in resposta["resposta"]
    assert "Estude Python." in resposta["resposta"]
