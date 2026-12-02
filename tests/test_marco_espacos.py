from datetime import date, timedelta
from uuid import uuid4

import pytest
from pydantic import ValidationError

from dashboard.empresa_routes import (
    NovaVaga,
    EdicaoPerfilEmpresa,
    HabilidadeVaga,
)
from social.projetos_routes import ProjetoDados
from social.chat_routes import NovaMensagem
from chat.schemas import EnviarMensagem
from dashboard.feedback_routes import FeedbackCadastro


def vaga(**alteracoes):
    dados = {
        "titulo": "Estagio em tecnologia",
        "descricao": "Desenvolvimento de sistemas.",
        "nivel": "estagiario",
        "modalidade": "remoto",
        "prazo_encerramento": date.today() + timedelta(days=30),
    }
    dados.update(alteracoes)
    return NovaVaga(**dados)


def test_titulo_vaga_normalizado():
    assert vaga(
        titulo="  Estagio   em   Python  "
    ).titulo == "Estagio em Python"


def test_titulo_vaga_vazio():
    with pytest.raises(ValidationError):
        vaga(titulo="     ")


def test_descricao_vaga_preserva_paragrafos():
    assert vaga(
        descricao="  Primeira linha.\nSegunda linha.  "
    ).descricao == "Primeira linha.\nSegunda linha."


def test_habilidade_normalizada():
    assert HabilidadeVaga(
        nome="  Machine   Learning  "
    ).nome == "Machine Learning"


def test_habilidade_vazia():
    with pytest.raises(ValidationError):
        HabilidadeVaga(nome="    ")


def test_endereco_normalizado():
    dados = EdicaoPerfilEmpresa(
        nome_fantasia="Empresa Teste",
        logradouro="  Avenida   Paulista ",
        bairro=" Bela   Vista ",
        complemento="   ",
        setor=" Tecnologia   Digital "
    )

    assert dados.logradouro == "Avenida Paulista"
    assert dados.bairro == "Bela Vista"
    assert dados.complemento is None
    assert dados.setor == "Tecnologia Digital"


def test_projeto_normalizado():
    dados = ProjetoDados(
        titulo="  Meu   Projeto  ",
        categoria=" Desenvolvimento   Web ",
        descricao=" Primeira linha.\nSegunda linha. ",
        tecnologias=" Python,   SQL "
    )

    assert dados.titulo == "Meu Projeto"
    assert dados.categoria == "Desenvolvimento Web"
    assert dados.descricao == "Primeira linha.\nSegunda linha."
    assert dados.tecnologias == "Python, SQL"


@pytest.mark.parametrize("campo", [
    "titulo", "categoria", "descricao"
])
def test_projeto_campo_obrigatorio_vazio(campo):
    dados = {
        "titulo": "Projeto Teste",
        "categoria": "Tecnologia",
        "descricao": "Descricao do projeto"
    }

    dados[campo] = "    "

    with pytest.raises(ValidationError):
        ProjetoDados(**dados)


@pytest.mark.parametrize("modelo", [
    NovaMensagem, EnviarMensagem
])
def test_chat_rejeita_espacos(modelo):
    with pytest.raises(ValidationError):
        modelo(conteudo="    ", uuid_cliente=uuid4())


@pytest.mark.parametrize("modelo", [
    NovaMensagem, EnviarMensagem
])
def test_chat_preserva_formatacao(modelo):
    mensagem = modelo(
        conteudo="  Ola!\nTudo bem?  ",
        uuid_cliente=uuid4()
    )

    assert mensagem.conteudo == "Ola!\nTudo bem?"


def test_feedback_vazio():
    with pytest.raises(ValidationError):
        FeedbackCadastro(mensagem="     ")


def test_feedback_normalizado():
    assert FeedbackCadastro(
        mensagem="  Otimo candidato.  "
    ).mensagem == "Otimo candidato."
