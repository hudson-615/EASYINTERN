"""Catalogo local de municipios oficiais do IBGE."""

import json
import unicodedata
from pathlib import Path
from functools import lru_cache


ARQUIVO = (
    Path(__file__).resolve().parent.parent
    / "static"
    / "data"
    / "municipios_ibge.json"
)


def normalizar_chave(valor):
    valor = " ".join(valor.split())
    valor = valor.replace("\u2019", "'")
    valor = unicodedata.normalize("NFD", valor.casefold())

    return "".join(
        c for c in valor
        if unicodedata.category(c) != "Mn"
    )


@lru_cache(maxsize=1)
def carregar_catalogo():
    dados = json.loads(ARQUIVO.read_text(encoding="utf-8"))

    return {
        uf: {
            normalizar_chave(cidade): cidade
            for cidade in cidades
        }
        for uf, cidades in dados.items()
    }


def validar_municipio(cidade, uf=None):
    if cidade is None:
        return None

    chave = normalizar_chave(cidade)

    if not chave:
        return None

    catalogo = carregar_catalogo()

    if uf:
        uf = uf.strip().upper()

        resultado = catalogo.get(uf, {}).get(chave)

        if resultado is None:
            raise ValueError(
                "Municipio nao encontrado na UF informada."
            )

        return resultado

    for municipios in catalogo.values():
        if chave in municipios:
            return municipios[chave]

    raise ValueError(
        "Municipio nao encontrado no catalogo do IBGE."
    )
