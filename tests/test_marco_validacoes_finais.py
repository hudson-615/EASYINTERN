"""Regressao dos bugs 021, 022, 023, 024 e 026."""

from datetime import date, timedelta

import pytest
from pydantic import ValidationError

from usuarios.schemas import (
    CandidatoPerfilAtualizacao,
    CandidatoCadastro,
    EmpresaCadastro,
)
from dashboard.empresa_routes import NovaVaga, EdicaoPerfilEmpresa


def criar_modelo(modelo, **dados):
    if modelo == NovaVaga:
        return modelo(
            titulo="Estagio em tecnologia",
            descricao="Desenvolvimento de sistemas.",
            nivel="estagiario",
            modalidade="remoto",
            prazo_encerramento=date.today() + timedelta(days=30),
            **dados
        )

    if modelo == EdicaoPerfilEmpresa:
        return modelo(nome_fantasia="Empresa Teste", **dados)

    return modelo(**dados)


MODELOS_CIDADE = [
    CandidatoPerfilAtualizacao,
    EdicaoPerfilEmpresa,
    NovaVaga,
]


# BUG-021: caracteres permitidos na cidade.

@pytest.mark.parametrize("modelo", MODELOS_CIDADE)
@pytest.mark.parametrize("cidade", [
    "S\u00e3o Paulo",
    "S\u00e3o Jos\u00e9 dos Campos",
    "Santa B\u00e1rbara d'Oeste",
    "Embu-Gua\u00e7u",
])
def test_cidade_valida(modelo, cidade):
    assert criar_modelo(modelo, cidade=cidade).cidade == cidade


@pytest.mark.parametrize("modelo", MODELOS_CIDADE)
@pytest.mark.parametrize("cidade", [
    "123456",
    "Cidade123",
    "@#$%",
    "Cidade<script>",
    "---",
])
def test_cidade_invalida(modelo, cidade):
    with pytest.raises(ValidationError):
        criar_modelo(modelo, cidade=cidade)


# BUG-024: comprimento maximo.

@pytest.mark.parametrize("modelo", MODELOS_CIDADE)
def test_cidade_limite(modelo, monkeypatch):
    from seguranca import validacoes

    # Isola o limite de caracteres da consulta ao IBGE.
    monkeypatch.setattr(
        validacoes, "validar_municipio", lambda cidade: cidade
    )

    assert len(criar_modelo(modelo, cidade="A" * 100).cidade) == 100

    with pytest.raises(ValidationError, match="100 caracteres"):
        criar_modelo(modelo, cidade="A" * 101)


# BUG-023: telefone sem letras.

@pytest.mark.parametrize("telefone", [
    "11987654321",
    "(11) 98765-4321",
    "+55 11 98765-4321",
])
def test_telefone_valido(telefone):
    perfil = CandidatoPerfilAtualizacao(telefone=telefone)
    assert perfil.telefone == telefone


@pytest.mark.parametrize("telefone", [
    "abc12345678",
    "1198765432A",
    "telefone",
    "123",
    "++++++++",
    "1234567890123456",
])
def test_telefone_invalido(telefone):
    with pytest.raises(ValidationError):
        CandidatoPerfilAtualizacao(telefone=telefone)


# BUG-022: dominio correspondente a plataforma.

@pytest.mark.parametrize("campo,url", [
    ("github_url", "https://github.com/usuario"),
    ("linkedin_url", "https://www.linkedin.com/in/usuario"),
])
def test_link_valido(campo, url):
    perfil = CandidatoPerfilAtualizacao(**{campo: url})
    assert getattr(perfil, campo) == url


@pytest.mark.parametrize("campo,url", [
    ("github_url", "https://youtube.com/usuario"),
    ("github_url", "https://github.com.exemplo.com/usuario"),
    ("github_url", "https://github.com@exemplo.com/usuario"),
    ("github_url", "javascript:alert(1)"),
    ("linkedin_url", "https://github.com/usuario"),
    ("linkedin_url", "https://linkedin.com.exemplo.com/usuario"),
    ("linkedin_url", "https://www.linkedin.com"),
])
def test_link_invalido(campo, url):
    with pytest.raises(ValidationError):
        CandidatoPerfilAtualizacao(**{campo: url})


# BUG-026: normalizacao de espacos.

@pytest.mark.parametrize("modelo", MODELOS_CIDADE)
def test_cidade_apenas_espacos(modelo):
    assert criar_modelo(modelo, cidade="   ").cidade is None


@pytest.mark.parametrize("modelo", MODELOS_CIDADE)
def test_normalizar_cidade(modelo):
    perfil = criar_modelo(modelo, cidade="  Sao   Paulo  ")
    assert perfil.cidade == "S\u00e3o Paulo"


def test_normalizar_nome_candidato():
    perfil = CandidatoPerfilAtualizacao(
        nome_completo="  Lucas   Henrique  "
    )
    assert perfil.nome_completo == "Lucas Henrique"


def test_normalizar_nome_empresa():
    perfil = EdicaoPerfilEmpresa(
        nome_fantasia="  Empresa   Teste  "
    )
    assert perfil.nome_fantasia == "Empresa Teste"


def test_campos_opcionais_vazios():
    perfil = CandidatoPerfilAtualizacao(
        telefone="   ",
        cidade="   ",
        biografia="   ",
        github_url="   ",
        linkedin_url="   ",
    )

    assert perfil.telefone is None
    assert perfil.cidade is None
    assert perfil.biografia is None
    assert perfil.github_url is None
    assert perfil.linkedin_url is None


@pytest.mark.parametrize("nome", ["   ", " a "])
def test_nome_candidato_invalido(nome):
    with pytest.raises(ValidationError):
        CandidatoPerfilAtualizacao(nome_completo=nome)


def test_nome_empresa_vazio():
    with pytest.raises(ValidationError):
        EdicaoPerfilEmpresa(nome_fantasia="   ")


def test_preservar_espacos_validos_biografia():
    perfil = CandidatoPerfilAtualizacao(
        biografia="  Primeira linha.\nSegunda linha.  "
    )
    assert perfil.biografia == "Primeira linha.\nSegunda linha."


def test_nao_alterar_senha():
    senha = "Senha  Teste123 "
    cadastro = CandidatoCadastro(
        nome_completo="Candidato Teste",
        email="candidato@example.com",
        password=senha,
    )
    assert cadastro.password == senha
