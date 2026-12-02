from unittest.mock import MagicMock

import pytest

from usuarios import google_service as servico


@pytest.fixture
def banco(monkeypatch):
    conexao = MagicMock()
    cursor = MagicMock()

    conexao.cursor.return_value = cursor

    monkeypatch.setattr(
        servico,
        "conectar",
        lambda: conexao
    )

    return conexao, cursor


def usuario_valido():
    return {
        "id_usuario": 10,
        "email": "teste@example.com",
        "ativo": 1,
        "deletado_em": None,
        "versao_sessao": 2,
        "bloqueado": 0,
        "tipo_usuario": "Candidato",
    }


def identidade_google():
    return {
        "sub": "google-teste-123",
        "email": "teste@example.com",
    }


def test_vincular_conta_valida(banco):
    conexao, cursor = banco

    cursor.fetchone.side_effect = [
        usuario_valido(),
        None,
    ]

    assert servico.vincular_conta_google(
        identidade_google(), 10, 2
    ) is True

    conexao.commit.assert_called_once()


def test_rejeitar_email_diferente(banco):
    conexao, cursor = banco

    cursor.fetchone.return_value = usuario_valido()

    identidade = identidade_google()
    identidade["email"] = "outro@example.com"

    with pytest.raises(ValueError):
        servico.vincular_conta_google(
            identidade, 10, 2
        )

    conexao.rollback.assert_called_once()
    conexao.commit.assert_not_called()


@pytest.mark.parametrize(
    "campo,valor",
    [
        ("ativo", 0),
        ("deletado_em", "excluido"),
        ("bloqueado", 1),
        ("versao_sessao", 99),
    ]
)
def test_rejeitar_conta_indisponivel(
    banco, campo, valor
):
    conexao, cursor = banco

    usuario = usuario_valido()
    usuario[campo] = valor

    cursor.fetchone.return_value = usuario

    with pytest.raises(ValueError):
        servico.vincular_conta_google(
            identidade_google(), 10, 2
        )

    conexao.rollback.assert_called_once()
    conexao.commit.assert_not_called()


def test_rejeitar_vinculo_diferente(banco):
    conexao, cursor = banco

    cursor.fetchone.side_effect = [
        usuario_valido(),
        {"google_sub": "outra-conta-google"},
    ]

    with pytest.raises(ValueError):
        servico.vincular_conta_google(
            identidade_google(), 10, 2
        )

    conexao.rollback.assert_called_once()


def test_mesmo_vinculo_permitido(banco):
    conexao, cursor = banco

    cursor.fetchone.side_effect = [
        usuario_valido(),
        {"google_sub": "google-teste-123"},
    ]

    assert servico.vincular_conta_google(
        identidade_google(), 10, 2
    ) is True

    conexao.commit.assert_called_once()


def test_login_sem_vinculo(banco):
    conexao, cursor = banco

    cursor.fetchone.return_value = None

    assert servico.login_google_vinculado(
        identidade_google()
    ) is None

    conexao.commit.assert_not_called()


def test_login_google_valido(banco, monkeypatch):
    conexao, cursor = banco

    cursor.fetchone.side_effect = [
        usuario_valido(),
        {"nome": "Usuario Teste"},
    ]

    gerar_jwt = MagicMock(
        return_value={"access_token": "token-teste"}
    )

    monkeypatch.setattr(
        servico,
        "gerar_resposta_login",
        gerar_jwt
    )

    resultado = servico.login_google_vinculado(
        identidade_google()
    )

    assert resultado["access_token"] == "token-teste"

    gerar_jwt.assert_called_once_with(
        10, "Usuario Teste", "Candidato", 2
    )

    conexao.commit.assert_called_once()
