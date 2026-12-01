import pytest

from pydantic import ValidationError
from usuarios.schemas import EmpresaCadastro
from fastapi.testclient import TestClient
from app import app


DADOS = {
    "razao_social": "Empresa Teste Ltda",
    "nome_fantasia": "Empresa Teste",
    "setor": "Tecnologia",
    "email": "teste@gmail.com",
    "password": "Teste1234"
}


@pytest.mark.parametrize("cnpj", [
    "11.222.333/0001-81",
    "45.892.310/0001-04",
])
def test_cnpj_valido(cnpj):
    empresa = EmpresaCadastro(**DADOS, cnpj=cnpj)
    assert empresa.cnpj == cnpj


@pytest.mark.parametrize("cnpj", [
    "",
    None,
    "   ",
    "11.222.333",
    "11.222.333/0001-82",
    "45.892.310/0001-84",
    "00.000.000/0000-00",
    "12.345.678/0001-99",
])
def test_cnpj_invalido(cnpj):
    with pytest.raises(ValidationError):
        EmpresaCadastro(**DADOS, cnpj=cnpj)


def test_cnpj_ausente():
    with pytest.raises(ValidationError):
        EmpresaCadastro(**DADOS)


def test_api_cnpj_obrigatorio():
    resposta = TestClient(app).post(
        "/api/auth/register/empresa",
        json=DADOS
    )
    assert resposta.status_code == 422
    assert "CNPJ" in resposta.text


def test_api_cnpj_invalido():
    resposta = TestClient(app).post(
        "/api/auth/register/empresa",
        json={**DADOS, "cnpj": "11.222.333/0001-82"}
    )
    assert resposta.status_code == 422
    assert "CNPJ" in resposta.text
