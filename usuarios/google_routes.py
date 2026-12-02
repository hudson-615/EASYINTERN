"""Rotas de autenticacao Google OAuth."""

from urllib.parse import urlsplit

from fastapi import APIRouter, Request, Depends
from seguranca.rate_limit import limitar_google_oauth
from fastapi.responses import (
    JSONResponse,
    RedirectResponse,
)
from mysql.connector import Error

from seguranca.google_oauth import (
    configuracao_google,
    gerar_parametros,
    montar_url_google,
    conferir_state,
    trocar_codigo_google,
)

from seguranca.google_oauth_fluxos import (
    salvar_fluxo,
    consumir_fluxo,
)


router = APIRouter(
    prefix="/api/auth/google",
    tags=["Google OAuth"],
)

COOKIE_FLUXO = "easyintern_google_fluxo"


def cookie_seguro():
    _, _, redirect_uri = configuracao_google()

    return urlsplit(redirect_uri).scheme == "https"


def limpar_cookie(resposta):
    resposta.delete_cookie(
        COOKIE_FLUXO,
        path="/api/auth/google",
        httponly=True,
        samesite="lax",
        secure=cookie_seguro(),
    )

    return resposta


def resposta_callback(dados, status=200):
    resposta = JSONResponse(
        status_code=status,
        content=dados,
        headers={
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
        },
    )

    return limpar_cookie(resposta)


@router.get("/status")
def status_google():
    try:
        configuracao_google()

        return {"habilitado": True}

    except ValueError:
        return {"habilitado": False}


@router.get("/iniciar", dependencies=[Depends(limitar_google_oauth)])
def iniciar_google():
    try:
        configuracao_google()

        parametros = gerar_parametros()

        parametros["tipo_fluxo"] = "autorizacao"

        url = montar_url_google(parametros)

        chave = salvar_fluxo(parametros)

        resposta = RedirectResponse(
            url=url,
            status_code=303,
            headers={
                "Cache-Control": "no-store",
                "Referrer-Policy": "no-referrer",
            },
        )

        resposta.set_cookie(
            key=COOKIE_FLUXO,
            value=chave,
            max_age=300,
            httponly=True,
            secure=cookie_seguro(),
            samesite="lax",
            path="/api/auth/google",
        )

        resposta.delete_cookie(
            "easyintern_google_identidade",
            path="/api/auth/google",
            httponly=True,
            secure=cookie_seguro(),
            samesite="strict",
        )

        return resposta

    except ValueError:
        return JSONResponse(
            status_code=503,
            content={
                "detail": "Login Google indisponivel."
            },
        )

    except (Error, RuntimeError):
        return JSONResponse(
            status_code=503,
            content={
                "detail": "Servico temporariamente indisponivel."
            },
        )


@router.get("/callback", dependencies=[Depends(limitar_google_oauth)])
def callback_google(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
):
    try:
        configuracao_google()

    except ValueError:
        return JSONResponse(
            status_code=503,
            content={"detail": "Login Google indisponivel."},
        )

    try:
        chave = request.cookies.get(COOKIE_FLUXO)

        parametros = consumir_fluxo(chave)

        if (
            not parametros
            or parametros.get("tipo_fluxo") != "autorizacao"
            or not conferir_state(
                state, parametros.get("state")
            )
        ):
            return resposta_callback(
                {"detail": "Autorizacao invalida ou expirada."},
                400,
            )

        if error or not code:
            return resposta_callback(
                {"detail": "Autenticacao cancelada."},
                400,
            )

        identidade = trocar_codigo_google(
            code, parametros
        )

        chave_identidade = salvar_fluxo({
            "tipo_fluxo": "identidade",
            "identidade": identidade,
        })

        resposta = RedirectResponse(
            url="/auth?google=continuar",
            status_code=303,
            headers={
                "Cache-Control": "no-store",
                "Referrer-Policy": "no-referrer",
            },
        )

        resposta.set_cookie(
            key="easyintern_google_identidade",
            value=chave_identidade,
            max_age=300,
            httponly=True,
            secure=cookie_seguro(),
            samesite="strict",
            path="/api/auth/google",
        )

        return limpar_cookie(resposta)

    except ValueError:
        return resposta_callback(
            {"detail": "Falha na autenticacao Google."},
            401,
        )

    except (Error, RuntimeError):
        return resposta_callback(
            {"detail": "Servico temporariamente indisponivel."},
            503,
        )



from fastapi import HTTPException
from usuarios.schemas import LoginRequest
from usuarios.routes import login
from seguranca.rate_limit import limitar_login
from seguranca.token import verificar_token

from usuarios.google_service import (
    login_google_vinculado,
    vincular_conta_google,
)


COOKIE_IDENTIDADE = "easyintern_google_identidade"


def resposta_final(dados, status=200):
    resposta = JSONResponse(
        status_code=status,
        content=dados,
        headers={
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
        },
    )

    resposta.delete_cookie(
        COOKIE_IDENTIDADE,
        path="/api/auth/google",
        httponly=True,
        secure=cookie_seguro(),
        samesite="strict",
    )

    return resposta


@router.post(
    "/concluir",
    dependencies=[Depends(limitar_login)],
)
def concluir_google(
    request: Request,
    dados: LoginRequest | None = None,
):
    try:
        _, _, redirect_uri = configuracao_google()

    except ValueError:
        return JSONResponse(
            status_code=503,
            content={"detail": "Login Google indisponivel."},
        )

    endereco = urlsplit(redirect_uri)
    origem = endereco.scheme + "://" + endereco.netloc

    if request.headers.get("origin") != origem:
        return JSONResponse(
            status_code=403,
            content={"detail": "Origem nao autorizada."},
        )

    try:
        chave = request.cookies.get(COOKIE_IDENTIDADE)

        fluxo = consumir_fluxo(chave)

        if (
            not fluxo
            or fluxo.get("tipo_fluxo") not in ("identidade", "vinculo")
        ):
            return resposta_final(
                {"detail": "Autorizacao invalida ou expirada."},
                400,
            )

        identidade = fluxo["identidade"]

        if dados is not None and (
            str(dados.email).strip().lower()
            != identidade["email"].strip().lower()
        ):
            return resposta_final(
                {"detail": "Nao foi possivel vincular a conta."},
                403,
            )

        resultado = login_google_vinculado(identidade)

        if resultado is not None:
            return resposta_final(resultado)

        if dados is None:
            if fluxo["tipo_fluxo"] != "identidade":
                return resposta_final(
                    {"detail": "Reinicie a autenticacao Google."},
                    400,
                )

            fluxo["tipo_fluxo"] = "vinculo"
            nova_chave = salvar_fluxo(fluxo)

            resposta = JSONResponse(
                status_code=409,
                content={
                    "vinculo_necessario": True,
                    "detail": (
                        "Confirme sua conta EasyIntern "
                        "para vincular o Google."
                    ),
                },
                headers={"Cache-Control": "no-store"},
            )

            resposta.set_cookie(
                COOKIE_IDENTIDADE,
                nova_chave,
                max_age=300,
                httponly=True,
                secure=cookie_seguro(),
                samesite="strict",
                path="/api/auth/google",
            )

            return resposta

        if (
            str(dados.email).strip().lower()
            != identidade["email"].strip().lower()
        ):
            return resposta_final(
                {"detail": "Nao foi possivel vincular a conta."},
                403,
            )

        sessao = login(dados)

        token = verificar_token(
            sessao["access_token"]
        )

        vincular_conta_google(
            identidade,
            int(token["sub"]),
            token["versao_sessao"],
        )

        return resposta_final(sessao)

    except HTTPException as erro:
        return resposta_final(
            {"detail": erro.detail},
            erro.status_code,
        )

    except ValueError:
        return resposta_final(
            {"detail": "Nao foi possivel autenticar a conta."},
            403,
        )

    except (Error, RuntimeError):
        return resposta_final(
            {"detail": "Servico temporariamente indisponivel."},
            503,
        )
