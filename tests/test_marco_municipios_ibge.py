"""Regressao BUG-021: municipios oficiais do IBGE."""

from datetime import date, timedelta

import pytest
from pydantic import ValidationError

from seguranca.municipios import (
    carregar_catalogo,
    validar_municipio,
)
from usuarios.schemas import CandidatoPerfilAtualizacao
from dashboard.empresa_routes import (
    NovaVaga,
    EdicaoPerfilEmpresa,
)


def test_catalogo_completo():
    catalogo = carregar_catalogo()

    assert len(catalogo) == 27
    assert sum(map(len, catalogo.values())) >= 5500
    assert len(catalogo["SP"]) == 645


@pytest.mark.parametrize("cidade,uf,esperado", [
    ("Sao Paulo", "SP", "S\u00e3o Paulo"),
    ("Campinas", "SP", "Campinas"),
    ("Curitiba", "PR", "Curitiba"),
    ("Rio de Janeiro", "RJ", "Rio de Janeiro"),
    ("  sao   paulo  ", "SP", "S\u00e3o Paulo"),
])
def test_municipios_validos(cidade, uf, esperado):
    assert validar_municipio(cidade, uf) == esperado


@pytest.mark.parametrize("cidade,uf", [
    ("Caixa de som", "SP"),
    ("Curitiba", "SP"),
    ("Abcdefgh", "MG"),
    ("Sao Paulo123", "SP"),
    ("Cidade inventada", None),
])
def test_municipios_invalidos(cidade, uf):
    with pytest.raises(ValueError):
        validar_municipio(cidade, uf)


def criar_modelo(modelo, cidade, uf):
    if modelo == NovaVaga:
        return modelo(
            titulo="Estagio em tecnologia",
            descricao="Desenvolvimento de sistemas.",
            nivel="estagiario",
            modalidade="hibrido",
            prazo_encerramento=date.today() + timedelta(days=30),
            cidade=cidade,
            estado=uf,
        )

    if modelo == EdicaoPerfilEmpresa:
        return modelo(
            nome_fantasia="Empresa Teste",
            cidade=cidade,
            uf=uf,
        )

    return modelo(cidade=cidade, uf=uf)


MODELOS = [
    CandidatoPerfilAtualizacao,
    EdicaoPerfilEmpresa,
    NovaVaga,
]


@pytest.mark.parametrize("modelo", MODELOS)
def test_modelo_aceita_municipio_real(modelo):
    dados = criar_modelo(modelo, "Sao Paulo", "SP")
    assert dados.cidade == "S\u00e3o Paulo"


@pytest.mark.parametrize("modelo", MODELOS)
def test_modelo_rejeita_municipio_falso(modelo):
    with pytest.raises(ValidationError):
        criar_modelo(modelo, "Caixa de som", "SP")


@pytest.mark.parametrize("modelo", MODELOS)
def test_modelo_rejeita_uf_incompativel(modelo):
    with pytest.raises(ValidationError):
        criar_modelo(modelo, "Curitiba", "SP")



@pytest.mark.parametrize("alteracao", [
    {"uf": "RJ"},
    {"cidade": "Curitiba"},
])
def test_atualizacao_parcial_incompativel(
    monkeypatch, alteracao
):
    from unittest.mock import MagicMock
    from fastapi import HTTPException
    from dashboard import routes

    conexao = MagicMock()
    cursor = MagicMock()

    conexao.cursor.return_value = cursor

    cursor.fetchone.side_effect = [
        {
            "tipo_usuario": "Candidato",
            "ativo": 1,
            "deletado_em": None,
        },
        {
            "id_candidato": 10,
            "cidade": "S\u00e3o Paulo",
            "uf": "SP",
        },
    ]

    monkeypatch.setattr(
        routes,
        "conectar",
        lambda: conexao
    )

    dados = CandidatoPerfilAtualizacao(
        **alteracao
    )

    with pytest.raises(HTTPException) as erro:
        routes.atualizar_perfil_candidato(
            dados,
            {"sub": "10", "tipo_usuario": "candidato"}
        )

    assert erro.value.status_code == 422

    conexao.rollback.assert_called_once()
    conexao.commit.assert_not_called()

    comandos = [
        str(chamada.args[0]).upper()
        for chamada in cursor.execute.call_args_list
    ]

    assert not any(
        "UPDATE CANDIDATOS" in comando
        for comando in comandos
    )
