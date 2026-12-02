"""Seguranca da autenticacao Google OpenID Connect."""

import os
import base64
import hashlib
import secrets
from urllib.parse import urlencode, urlsplit

import requests
from dotenv import load_dotenv
from google.oauth2 import id_token
from google.auth.transport.requests import Request


load_dotenv()

GOOGLE_AUTH_URL = (
    "https://accounts.google.com/o/oauth2/v2/auth"
)

GOOGLE_TOKEN_URL = (
    "https://oauth2.googleapis.com/token"
)


def configuracao_google():
    if os.getenv("GOOGLE_OAUTH_ENABLED", "").lower() != "true":
        raise ValueError("Login Google indisponivel.")

    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    client_secret = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
    redirect_uri = os.getenv("GOOGLE_REDIRECT_URI", "").strip()

    if not all((client_id, client_secret, redirect_uri)):
        raise ValueError("Configuracao Google incompleta.")

    endereco = urlsplit(redirect_uri)

    local = (
        endereco.scheme == "http"
        and endereco.hostname in ("localhost", "127.0.0.1")
    )

    if not endereco.hostname or (
        endereco.scheme != "https" and not local
    ):
        raise ValueError("Redirect URI insegura.")

    if (
        endereco.username
        or endereco.password
        or endereco.query
        or endereco.fragment
        or endereco.path != "/api/auth/google/callback"
    ):
        raise ValueError("Redirect URI invalida.")

    return client_id, client_secret, redirect_uri


def gerar_parametros():
    return {
        "state": secrets.token_urlsafe(32),
        "nonce": secrets.token_urlsafe(32),
        "verifier": secrets.token_urlsafe(64),
    }


def gerar_challenge(verifier):
    resumo = hashlib.sha256(
        verifier.encode("ascii")
    ).digest()

    return base64.urlsafe_b64encode(
        resumo
    ).decode("ascii").rstrip("=")


def montar_url_google(parametros):
    client_id, _, redirect_uri = configuracao_google()

    query = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "openid email profile",
        "state": parametros["state"],
        "nonce": parametros["nonce"],
        "code_challenge": gerar_challenge(
            parametros["verifier"]
        ),
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }

    return GOOGLE_AUTH_URL + "?" + urlencode(query)


def conferir_state(recebido, esperado):
    return (
        isinstance(recebido, str)
        and isinstance(esperado, str)
        and recebido.isascii()
        and esperado.isascii()
        and bool(recebido)
        and secrets.compare_digest(recebido, esperado)
    )


def trocar_codigo_google(codigo, parametros):
    client_id, client_secret, redirect_uri = configuracao_google()

    try:
        resposta = requests.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": codigo,
                "client_id": client_id,
                "client_secret": client_secret,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
                "code_verifier": parametros["verifier"],
            },
            timeout=15,
            allow_redirects=False,
        )

        resposta.raise_for_status()

        token_google = resposta.json()["id_token"]

        transporte = Request()

        def requisicao_limitada(url, method="GET", **kwargs):
            kwargs["timeout"] = 10
            return transporte(url, method=method, **kwargs)

        identidade = id_token.verify_oauth2_token(
            token_google,
            requisicao_limitada,
            audience=client_id,
            clock_skew_in_seconds=10,
        )

        if not conferir_state(
            identidade.get("nonce"),
            parametros["nonce"]
        ):
            raise ValueError("Nonce invalido.")

        if identidade.get("email_verified") is not True:
            raise ValueError("E-mail Google nao verificado.")

        sub = identidade.get("sub")
        email = identidade.get("email")

        if (
            not isinstance(sub, str)
            or not sub
            or not sub.isascii()
            or len(sub) > 255
        ):
            raise ValueError("Identificador Google invalido.")

        if (
            not isinstance(email, str)
            or not email
            or len(email) > 254
        ):
            raise ValueError("E-mail Google invalido.")

        return {
            "sub": sub,
            "email": email,
        }

    except Exception:
        # Nao retornar tokens, segredos ou respostas do Google.
        raise ValueError(
            "Nao foi possivel autenticar com o Google."
        ) from None
