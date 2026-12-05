from seguranca.moderacao import validar_conteudo_profissional
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator
import re

from seguranca.cnpj import validar_cnpj
from seguranca.municipios import validar_municipio
from seguranca.validacoes import (
    normalizar_espacos,
    validar_cidade,
    validar_telefone,
    validar_link_plataforma,
)


class LoginRequest(BaseModel):
    email: EmailStr = Field(max_length=150)
    password: str = Field(min_length=1, max_length=128)


class CandidatoCadastro(BaseModel):
    nome_completo: str = Field(min_length=3, max_length=150)
    email: EmailStr = Field(max_length=150)
    nivel: Literal["estagiario", "junior"] = "estagiario"
    area_interesse: str | None = Field(default=None, max_length=150)
    id_formacao: int | None = Field(default=None, gt=0)
    password: str = Field(min_length=8, max_length=128)



    @field_validator("email")
    @classmethod
    def validar_dominio_digitado(cls, valor):
        dominio = str(valor).rsplit("@", 1)[-1].lower()

        erros_conhecidos = {
            "gmail.cok": "gmail.com",
            "gmail.con": "gmail.com",
            "gmail.comm": "gmail.com",
            "hotmail.cok": "hotmail.com",
            "outlook.cok": "outlook.com",
        }

        if dominio in erros_conhecidos:
            raise ValueError(
                "Confira o dominio do e-mail. Voce quis dizer "
                + erros_conhecidos[dominio] + "?"
            )

        return valor

    @field_validator("nome_completo")
    @classmethod
    def validar_nome(cls, valor: str) -> str:
        valor = normalizar_espacos(valor)

        if len(valor) < 3:
            raise ValueError("Informe seu nome completo.")

        return valor

    @field_validator("area_interesse", mode="before")
    @classmethod
    def tratar_area_vazia(cls, valor):
        if valor is None:
            return None

        if isinstance(valor, str):
            valor = valor.strip()
            return valor or None

        return valor

    @field_validator("password")
    @classmethod
    def validar_senha(cls, valor: str) -> str:
        if not re.search(r"[A-Z]", valor):
            raise ValueError("A senha deve conter pelo menos uma letra maiúscula.")

        if not re.search(r"\d", valor):
            raise ValueError("A senha deve conter pelo menos um número.")

        return valor


class EmpresaCadastro(BaseModel):
    razao_social: str = Field(min_length=2, max_length=150)
    nome_fantasia: str | None = Field(default=None, max_length=150)
    cnpj: str = Field(max_length=18)
    setor: Literal[
        "Tecnologia",
        "Saúde",
        "Educação",
        "Financeiro",
        "E-commerce",
        "Varejo",
        "Indústria",
        "Consultoria",
        "Marketing",
        "Outros",
    ] | None = None
    email: EmailStr = Field(max_length=150)
    password: str = Field(min_length=8, max_length=128)



    @field_validator("email")
    @classmethod
    def validar_dominio_digitado(cls, valor):
        dominio = str(valor).rsplit("@", 1)[-1].lower()

        erros_conhecidos = {
            "gmail.cok": "gmail.com",
            "gmail.con": "gmail.com",
            "gmail.comm": "gmail.com",
            "hotmail.cok": "hotmail.com",
            "outlook.cok": "outlook.com",
        }

        if dominio in erros_conhecidos:
            raise ValueError(
                "Confira o dominio do e-mail. Voce quis dizer "
                + erros_conhecidos[dominio] + "?"
            )

        return valor

    @field_validator("razao_social")
    @classmethod
    def validar_razao_social(cls, valor: str) -> str:
        valor = normalizar_espacos(valor)

        if len(valor) < 2:
            raise ValueError("Informe a razão social da empresa.")

        return valor

    @field_validator("nome_fantasia", mode="before")
    @classmethod
    def tratar_nome_fantasia(cls, valor):
        if isinstance(valor, str):
            valor = normalizar_espacos(valor)
            return valor or None

        return valor


    @field_validator("cnpj", mode="before")
    @classmethod
    def tratar_cnpj(cls, valor):
        if valor is None:
            raise ValueError("Informe o CNPJ.")

        if not isinstance(valor, str):
            raise ValueError("Informe um CNPJ válido.")

        valor = valor.strip().upper()

        if not valor:
            raise ValueError("Informe o CNPJ.")

        if not validar_cnpj(valor):
            raise ValueError(
                "CNPJ inválido. Verifique os caracteres e os dígitos verificadores."
            )

        caracteres = re.sub(r"[./-]", "", valor)

        return (
            f"{caracteres[:2]}.{caracteres[2:5]}."
            f"{caracteres[5:8]}/{caracteres[8:12]}-{caracteres[12:]}"
        )

    @field_validator("password")
    @classmethod
    def validar_senha(cls, valor: str) -> str:
        if not re.search(r"[A-Z]", valor):
            raise ValueError("A senha deve conter pelo menos uma letra maiúscula.")

        if not re.search(r"\d", valor):
            raise ValueError("A senha deve conter pelo menos um número.")

        return valor

class CandidatoPerfilAtualizacao(BaseModel):
    @model_validator(mode="after")
    def validar_municipio_uf(self):
        if self.cidade and self.uf:
            self.cidade = validar_municipio(self.cidade, self.uf)
        return self

    nome_completo: str | None = Field(
        default=None, max_length=150
    )
    telefone: str | None = Field(
        default=None, max_length=20
    )
    cidade: str | None = Field(
        default=None, max_length=100
    )
    uf: str | None = Field(default=None)
    nivel_carreira: Literal[
        "Estagiário", "Júnior", "Pleno"
    ] | None = None
    linkedin_url: str | None = Field(
        default=None, max_length=255
    )
    github_url: str | None = Field(
        default=None, max_length=255
    )
    biografia: str | None = Field(
        default=None, max_length=2000
    )

    @field_validator("nome_completo")
    @classmethod
    def validar_nome(cls, valor):
        if valor is None:
            raise ValueError(
                "O nome completo não pode ser nulo."
            )

        valor = normalizar_espacos(valor)

        if len(valor) < 3:
            raise ValueError(
                "O nome deve ter pelo menos 3 caracteres."
            )

        return valor

    @field_validator("uf")
    @classmethod
    def validar_uf(cls, valor):
        if valor is None:
            return None

        valor = valor.strip().upper()

        estados = {
            "AC", "AL", "AP", "AM", "BA", "CE",
            "DF", "ES", "GO", "MA", "MT", "MS",
            "MG", "PA", "PB", "PR", "PE", "PI",
            "RJ", "RN", "RS", "RO", "RR", "SC",
            "SP", "SE", "TO"
        }

        if valor not in estados:
            raise ValueError("UF inválida.")

        return valor

    @field_validator("linkedin_url")
    @classmethod
    def validar_linkedin(cls, valor):
        return validar_link_plataforma(valor, "linkedin")

    @field_validator("github_url")
    @classmethod
    def validar_github(cls, valor):
        return validar_link_plataforma(valor, "github")

    @field_validator("cidade", mode="before")
    @classmethod
    def validar_cidade_perfil(cls, valor):
        return validar_cidade(valor)

    @field_validator("telefone", mode="before")
    @classmethod
    def validar_telefone_perfil(cls, valor):
        return validar_telefone(valor)

    @field_validator("biografia")
    @classmethod
    def normalizar_texto(cls, valor):
        if valor is None:
            return None

        valor = valor.strip()

        if valor:
            validar_conteudo_profissional(valor)

        return valor or None


class CandidatoHabilidadeCadastro(BaseModel):
    id_tag: int = Field(gt=0)

    nivel: Literal[
        "Básico",
        "Intermediário",
        "Avançado"
    ] = "Básico"

class CandidatoHabilidadeAtualizacao(BaseModel):
    nivel: Literal[
        "Básico",
        "Intermediário",
        "Avançado"
    ]
