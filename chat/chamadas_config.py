import os
import json

from fastapi import HTTPException


def chamadas_ativas():
    return os.getenv(
        "CHAT_CHAMADAS_ATIVAS",
        "false"
    ).strip().lower() == "true"


def exigir_chamadas_ativas():
    if not chamadas_ativas():
        raise HTTPException(
            503,
            "Chamadas temporariamente indisponiveis."
        )


def configuracao_ice():
    valor = os.getenv(
        "CHAT_ICE_SERVERS",
        "[]"
    )

    try:
        servidores = json.loads(valor)
    except (ValueError, TypeError):
        raise HTTPException(
            503, "Configuracao ICE invalida."
        )

    if not isinstance(servidores, list):
        raise HTTPException(
            503, "Configuracao ICE invalida."
        )

    if len(servidores) > 5:
        raise HTTPException(
            503, "Configuracao ICE invalida."
        )

    resultado = []

    for servidor in servidores:
        if not isinstance(servidor, dict):
            raise HTTPException(
                503, "Servidor ICE invalido."
            )

        urls = servidor.get("urls")

        if isinstance(urls, str):
            urls = [urls]

        if (
            not isinstance(urls, list)
            or not urls
            or len(urls) > 5
            or any(
                not isinstance(url, str)
                or len(url) > 512
                or not url.startswith(
                    ("stun:", "stuns:", "turn:", "turns:")
                )
                for url in urls
            )
        ):
            raise HTTPException(
                503, "Endereco ICE invalido."
            )

        item = {"urls": urls}

        if any(
            url.startswith(("turn:", "turns:"))
            for url in urls
        ):
            raise HTTPException(
                503,
                "TURN requer configuracao de credenciais temporarias."
            )

        resultado.append(item)

    return resultado
