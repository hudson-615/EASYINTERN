from social.routes import router as social_router
from social.chat_routes import router as chat_social_router
from social.projetos_routes import router as projetos_router
from os import getenv
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.exceptions import RequestValidationError
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from database.connection import conectar
from seguranca.cabecalhos_http import CabecalhosSeguranca
from usuarios.routes import router as usuarios_router
from usuarios.google_routes import router as google_router
from usuarios.recuperacao_routes import router as recuperacao_router
from dados.routes import router as dados_router
from dashboard.routes import router as dashboard_router
from dashboard.empresa_routes import router as empresa_router

from dashboard.formacoes_routes import router as formacoes_router
from dashboard.curriculo_routes import router as curriculo_router
from dashboard.feedback_routes import router as feedback_router
from chat.routes import router as chat_router
from chat.websocket import router as chat_ws_router
from chat.chamadas_routes import router as chat_chamadas_router


BASE_DIR = Path(__file__).resolve().parent


DIAGNOSTICOS_ATIVOS = getenv("EASYINTERN_DIAGNOSTICOS", "false").strip().lower() == "true"

app = FastAPI(
    title="EasyIntern",
    description="Backend da plataforma EasyIntern",
    version="1.0.0",
    docs_url="/api/docs" if DIAGNOSTICOS_ATIVOS else None,
    openapi_url="/openapi.json" if DIAGNOSTICOS_ATIVOS else None,
    redoc_url=None
)

@app.exception_handler(RequestValidationError)
async def tratar_erro_validacao(
    request: Request,
    exc: RequestValidationError
):
    mensagens = {
        "missing": "Campo obrigat\u00f3rio.",
        "string_too_short": "Valor menor que o tamanho permitido.",
        "string_too_long": "Valor maior que o tamanho permitido.",
        "value_error": "Valor informado inv\u00e1lido.",
        "literal_error": "Op\u00e7\u00e3o inv\u00e1lida.",
        "json_invalid": "JSON inv\u00e1lido."
    }

    detalhe = []

    for erro in exc.errors():
        campo = erro.get("loc", ())[-1:]

        if (
            request.url.path == "/api/auth/register/empresa"
            and campo == ("cnpj",)
        ):
            if erro.get("type") == "missing" or erro.get("input") in (None, ""):
                mensagem = "Informe o CNPJ da empresa."
            else:
                mensagem = (
                    "CNPJ inv\u00e1lido. Verifique os caracteres "
                    "e os d\u00edgitos verificadores."
                )
        else:
            mensagem = mensagens.get(
                erro.get("type"),
                "Dados inv\u00e1lidos. Verifique os campos informados."
            )


        # MURILO - SAFE VALIDATION MESSAGES

        mensagens_seguras = {
            "Mensagem contem linguagem inadequada. Mantenha uma comunicacao profissional.":
                "Utilize uma linguagem profissional e respeitosa.",
            "Informe o link direto de um video demonstrativo.":
                "Informe o link direto de um v\u00eddeo demonstrativo.",
            "Informe um video valido.":
                "Informe um v\u00eddeo v\u00e1lido.",
            "Informe o link direto do repositorio.":
                "Informe o link direto do reposit\u00f3rio.",
            "Informe o link direto do projeto ou arquivo.":
                "Informe o link direto do projeto ou arquivo.",
            "Informe um link especifico relacionado ao projeto.":
                "Informe um link diretamente relacionado ao projeto.",
            "Protocolo de link invalido.":
                "Utilize um endere\u00e7o HTTP ou HTTPS.",
            "Endereco de projeto invalido.":
                "Informe um endere\u00e7o de projeto v\u00e1lido.",
            "Informe uma URL HTTP ou HTTPS valida.":
                "Informe um link HTTP ou HTTPS v\u00e1lido."
        }

        if erro.get("type") == "value_error":
            causa = erro.get("ctx", {}).get("error")
            mensagem = mensagens_seguras.get(str(causa), mensagem)

        if request.url.path.startswith("/api/social/meus-projetos"):
            campos_projeto = {
                "titulo": "Nome do projeto",
                "descricao": "Descri\u00e7\u00e3o",
                "categoria": "Categoria",
                "tecnologias": "Tecnologias",
                "url": "Link do projeto"
            }

            rotulo = campos_projeto.get(campo[0]) if campo else None

            if rotulo:
                mensagem = f"{rotulo}: {mensagem}"

        detalhe.append({"msg": mensagem})


    return JSONResponse(
        status_code=422,
        content={"detail": detalhe}
    )



# Arquivos estáticos: CSS, JavaScript e imagens
class StaticFilesV48(StaticFiles):
    """Cache limitado aos recursos publicos JS/CSS do mount estatico."""

    async def get_response(self, path, scope):
        from starlette.datastructures import QueryParams

        response = await super().get_response(path, scope)
        if (
            scope.get("method") in ("GET", "HEAD")
            and response.status_code in (200, 304)
            and Path(path).suffix.lower() in (".js", ".css")
            and "cache-control" not in response.headers
        ):
            params = QueryParams(scope.get("query_string", b""))
            version = params.get("v", "").strip()
            response.headers["Cache-Control"] = (
                "public, max-age=3600, must-revalidate"
                if version else "no-cache"
            )
        return response


app.mount(
    "/static",
    StaticFilesV48(directory=str(BASE_DIR / "static")),
    name="static"
)


# Arquivos HTML localizados na raiz do projeto
templates = Jinja2Templates(
    directory=str(BASE_DIR)
)


# Rotas da API
app.include_router(usuarios_router)
app.include_router(google_router)
app.include_router(recuperacao_router)
app.include_router(dados_router)
app.include_router(dashboard_router)
app.include_router(empresa_router)

app.include_router(formacoes_router)
app.include_router(curriculo_router)
app.include_router(feedback_router)
app.include_router(chat_router)
app.include_router(chat_ws_router)
app.include_router(chat_chamadas_router)

app.include_router(social_router)
app.include_router(chat_social_router)
app.include_router(projetos_router)

@app.get("/", response_class=HTMLResponse)
def inicio(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="landing.html"
    )


@app.get("/api/health")
def verificar_backend():
    return {
        "mensagem": "EasyIntern - Backend funcionando!"
    }


@app.get("/auth", response_class=HTMLResponse)
def pagina_autenticacao(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="auth.html",
        context={"diagnosticos_ativos": DIAGNOSTICOS_ATIVOS}
    )


@app.get("/dashboard/candidato", response_class=HTMLResponse)
def pagina_dashboard_candidato(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="candidato_dashboard.html"
    )


@app.get("/dashboard/empresa", response_class=HTMLResponse)
def pagina_dashboard_empresa(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="recrutador_painel.html"
    )


def teste_banco():
    conexao = conectar()
    conexao.close()

    return {
        "mensagem": "Conexão com o banco realizada com sucesso!"
    }

if DIAGNOSTICOS_ATIVOS:
    app.add_api_route("/teste-banco", teste_banco, methods=["GET"])


@app.get("/conexoes", response_class=HTMLResponse)
def pagina_conexoes(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="conexoes.html"
    )


@app.get("/landing", response_class=HTMLResponse)
def pagina_landing(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="landing.html"
    )


# Notificacoes e preferencias
from social.notificacoes_routes import router as notificacoes_router
app.include_router(notificacoes_router)


from social.imagens_routes import router as imagens_router
app.include_router(imagens_router)
from dashboard.empresa_imagens_routes import router as empresa_imagens_router
app.include_router(empresa_imagens_router)

from ia.assistente_routes import router as assistente_router
app.include_router(assistente_router)

from seguranca.limites_http import LimiteCorpoHTTP
app.add_middleware(LimiteCorpoHTTP)
app.add_middleware(CabecalhosSeguranca)


from dashboard.acessibilidade_routes import router as acessibilidade_router
app.include_router(acessibilidade_router)
