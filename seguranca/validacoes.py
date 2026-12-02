"""Validacoes compartilhadas de dados do EasyIntern."""

import re
import unicodedata
from urllib.parse import urlsplit
from seguranca.municipios import validar_municipio


def normalizar_espacos(valor):
    if not isinstance(valor, str):
        return valor
    return " ".join(valor.split())


def validar_cidade(valor):
    if valor is None:
        return None

    if not isinstance(valor, str):
        raise ValueError("Informe uma cidade valida.")

    valor = unicodedata.normalize("NFC", normalizar_espacos(valor))

    if not valor:
        return None

    if len(valor) > 100:
        raise ValueError("A cidade deve ter no maximo 100 caracteres.")

    partes = re.split(r"[ '\u2019-]", valor)

    if not all(parte and parte.isalpha() for parte in partes):
        raise ValueError(
            "A cidade deve conter apenas letras, espacos, hifens e apostrofos."
        )

    return validar_municipio(valor)


def validar_telefone(valor):
    if valor is None:
        return None

    if not isinstance(valor, str):
        raise ValueError("Informe um telefone valido.")

    valor = normalizar_espacos(valor)

    if not valor:
        return None

    if not re.fullmatch(r"\+?[0-9() .-]+", valor):
        raise ValueError("O telefone nao pode conter letras.")

    digitos = re.sub(r"[^0-9]", "", valor)

    if not 8 <= len(digitos) <= 15:
        raise ValueError("Informe um telefone com 8 a 15 digitos.")

    return valor


def validar_link_plataforma(valor, plataforma):
    if valor is None:
        return None

    valor = valor.strip()

    if not valor:
        return None

    if any(c.isspace() or ord(c) < 32 for c in valor) or "\\" in valor:
        raise ValueError("URL invalida.")

    try:
        partes = urlsplit(valor)
        host = partes.hostname
        porta = partes.port
    except ValueError:
        raise ValueError("URL invalida.")

    dominios = {
        "github": {"github.com", "www.github.com"},
        "linkedin": {"linkedin.com", "www.linkedin.com"}
    }

    if (
        partes.scheme not in ("http", "https")
        or host not in dominios[plataforma]
        or partes.username is not None
        or partes.password is not None
        or porta is not None
    ):
        raise ValueError(
            f"Informe uma URL valida do {plataforma.title()}."
        )

    if not partes.path.strip("/"):
        raise ValueError("Informe o link do seu perfil.")

    return valor
