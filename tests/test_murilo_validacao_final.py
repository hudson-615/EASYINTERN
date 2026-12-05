
import asyncio
import json

import pytest
from fastapi import Request
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError

from app import tratar_erro_validacao
from social.projetos_routes import ProjetoDados
from usuarios.schemas import CandidatoPerfilAtualizacao
from ia.assistente_routes import PerguntaIA


PROJETO = {
    "titulo": "Sistema de estoque",
    "categoria": "Academico",
    "descricao": "Sistema desenvolvido em Python.",
    "tecnologias": "Python, MySQL",
    "url": "https://github.com/exemplo/projeto"
}


@pytest.mark.parametrize("campo", [
    "titulo", "descricao", "tecnologias", "categoria"
])
def test_projeto_bloqueia_linguagem_inadequada(campo):
    dados = dict(PROJETO)
    dados[campo] = "imbecil"

    with pytest.raises(ValidationError):
        ProjetoDados(**dados)


@pytest.mark.parametrize("url", [
    "youtube.com.br",
    "https://youtube.com",
    "https://github.com",
    "javascript:alert(1)",
    "https://usuario:senha@exemplo.com"
])
def test_projeto_bloqueia_links_invalidos(url):
    with pytest.raises(ValidationError):
        ProjetoDados(**dict(PROJETO, url=url))


@pytest.mark.parametrize("url", [
    "github.com/exemplo/projeto",
    "https://github.com/exemplo/projeto",
    "https://exemplo.com/meu-projeto"
])
def test_projeto_aceita_links_validos(url):
    projeto = ProjetoDados(**dict(PROJETO, url=url))
    assert projeto.url.startswith("https://")


def test_biografia_inadequada():
    with pytest.raises(ValidationError):
        CandidatoPerfilAtualizacao(biografia="imbecil")


def test_biografia_profissional():
    texto = "Estudante de computacao em busca de estagio."
    assert CandidatoPerfilAtualizacao(
        biografia=texto
    ).biografia == texto


def test_eazy_bloqueia_ofensa():
    with pytest.raises(ValidationError):
        PerguntaIA(mensagem="imbecil")


def test_eazy_aceita_pergunta_profissional():
    assert PerguntaIA(
        mensagem="Como melhorar meu curriculo?"
    ).mensagem


def test_eazy_bloqueia_ofensa_no_historico():
    with pytest.raises(ValidationError):
        PerguntaIA(
            mensagem="Ola",
            historico=[{
                "papel": "user",
                "texto": "imbecil"
            }]
        )


def resposta_validacao(erro, campo):
    request = Request({
        "type": "http",
        "method": "POST",
        "path": "/api/social/meus-projetos",
        "headers": [],
        "scheme": "http",
        "server": ("localhost", 8000),
        "query_string": b""
    })

    exc = RequestValidationError([{
        "type": "value_error",
        "loc": ("body", campo),
        "ctx": {"error": ValueError(erro)},
        "input": "CONTEUDO_PRIVADO"
    }])

    resposta = asyncio.run(
        tratar_erro_validacao(request, exc)
    )

    assert resposta.status_code == 422

    return json.loads(resposta.body)["detail"][0]["msg"]


def test_mensagem_segura_especifica():
    mensagem = resposta_validacao(
        "Mensagem contem linguagem inadequada. "
        "Mantenha uma comunicacao profissional.",
        "titulo"
    )

    assert mensagem == (
        "Nome do projeto: Utilize uma linguagem "
        "profissional e respeitosa."
    )


def test_erro_interno_nao_exposto():
    mensagem = resposta_validacao(
        "SEGREDO_INTERNO",
        "descricao"
    )

    assert "SEGREDO_INTERNO" not in mensagem
    assert "CONTEUDO_PRIVADO" not in mensagem
