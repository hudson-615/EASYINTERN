import pytest
from pydantic import ValidationError

from usuarios.schemas import CandidatoCadastro, EmpresaCadastro


@pytest.mark.parametrize("modelo,dados", [
    (
        CandidatoCadastro,
        {
            "nome_completo": "Candidato QA",
            "password": "SenhaSegura123"
        }
    ),
    (
        EmpresaCadastro,
        {
            "razao_social": "Empresa QA",
            "cnpj": "11222333000181",
            "password": "SenhaSegura123"
        }
    ),
])
@pytest.mark.parametrize("dominio", [
    "gmail.cok",
    "gmail.con",
    "gmail.comm",
    "hotmail.cok",
    "outlook.cok"
])
def test_dominio_digitado_incorretamente(modelo, dados, dominio):

    with pytest.raises(ValidationError) as erro:
        modelo(**dados, email="qa@" + dominio)

    assert any(
        item["loc"] == ("email",)
        for item in erro.value.errors()
    )


@pytest.mark.parametrize("email", [
    "qa@gmail.com",
    "qa@hotmail.com",
    "qa@empresa.com.br",
    "qa@example.com"
])
def test_email_valido_preservado(email):

    dados = CandidatoCadastro(
        nome_completo="Candidato QA",
        email=email,
        password="SenhaSegura123"
    )

    assert dados.email == email
