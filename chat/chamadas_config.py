import os
import json
import time
import hmac
import hashlib
import base64
from threading import Lock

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


# V27.9 - TURN CREDENTIAL RATE LIMIT

_turn_lock = Lock()
_turn_emissoes = {}


def limitar_credenciais_turn(id_usuario):
    agora = time.monotonic()

    with _turn_lock:
        expirados = [
            usuario
            for usuario, dados in _turn_emissoes.items()
            if agora - dados[0] >= 60
        ]

        for usuario in expirados:
            del _turn_emissoes[usuario]

        inicio, quantidade = _turn_emissoes.get(
            id_usuario, (agora, 0)
        )

        if quantidade >= 20:
            raise HTTPException(
                429,
                "Limite de credenciais TURN atingido.",
                headers={
                    "Retry-After": str(
                        max(1, int(60 - (agora - inicio)))
                    )
                }
            )

        if (
            id_usuario not in _turn_emissoes
            and len(_turn_emissoes) >= 10000
        ):
            raise HTTPException(
                503,
                "Servidor temporariamente ocupado."
            )

        _turn_emissoes[id_usuario] = (
            inicio,
            quantidade + 1
        )


def credenciais_turn(id_usuario):
    segredo = os.getenv("CHAT_TURN_SECRET", "").strip()

    if len(segredo) < 32:
        raise HTTPException(
            503,
            "Servidor TURN indisponivel."
        )

    if (
        not isinstance(id_usuario, int)
        or isinstance(id_usuario, bool)
        or id_usuario <= 0
    ):
        raise HTTPException(
            401,
            "Sessao indisponivel."
        )

    limitar_credenciais_turn(id_usuario)

    expiracao = int(time.time()) + 10800

    username = f"{expiracao}:{id_usuario}"

    assinatura = hmac.new(
        segredo.encode("utf-8"),
        username.encode("utf-8"),
        hashlib.sha1
    ).digest()

    return {
        "username": username,
        "credential": base64.b64encode(
            assinatura
        ).decode("ascii")
    }


def configuracao_ice(id_usuario=None):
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
            item.update(
                credenciais_turn(id_usuario)
            )

        resultado.append(item)

    return resultado
