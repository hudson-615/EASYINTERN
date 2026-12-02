
import io

import pytest

from fastapi import FastAPI, HTTPException, Request
from fastapi.testclient import TestClient
from pydantic import ValidationError
from PIL import Image

from seguranca.limites_http import LimiteCorpoHTTP
from social.imagens_routes import processar_imagem
from usuarios.schemas import (
    CandidatoCadastro,
    CandidatoPerfilAtualizacao,
    LoginRequest,
)
from dashboard.empresa_routes import (
    NovaVaga,
    HabilidadeVaga,
)
from social.projetos_routes import ProjetoDados


app_teste = FastAPI()
app_teste.add_middleware(LimiteCorpoHTTP)


@app_teste.post("/upload")
async def upload(request: Request):
    return {"bytes": len(await request.body())}


@pytest.mark.parametrize("tamanho", [
    262145,
    300000,
    500000,
    1048576,
])
def test_corpo_normal_excessivo(tamanho):
    with TestClient(app_teste) as client:
        resposta = client.post(
            "/upload",
            content=b"x" * tamanho,
        )

    assert resposta.status_code == 413


@pytest.mark.parametrize("tamanho", [
    0, 1, 100, 262144,
])
def test_corpo_normal_permitido(tamanho):
    with TestClient(app_teste) as client:
        resposta = client.post(
            "/upload",
            content=b"x" * tamanho,
        )

    assert resposta.status_code == 200
    assert resposta.json()["bytes"] == tamanho


@pytest.mark.parametrize("encoding", [
    "gzip", "deflate", "br", "zip",
])
def test_corpo_compactado_bloqueado(encoding):
    with TestClient(app_teste) as client:
        resposta = client.post(
            "/upload",
            content=b"teste",
            headers={"Content-Encoding": encoding},
        )

    assert resposta.status_code == 415


@pytest.mark.parametrize("tamanho", [
    6291457, 1000000000, 10000000000,
])
def test_upload_gigante_declarado(tamanho):
    with TestClient(app_teste) as client:
        resposta = client.post(
            "/upload",
            content=b"teste",
            headers={
                "Content-Type": "multipart/form-data",
                "Content-Length": str(tamanho),
            },
        )

    assert resposta.status_code == 413


@pytest.mark.parametrize("dados", [
    b"",
    b"MZ" + b"arquivo ficticio",
    b"PK" + b"arquivo ficticio",
    b"GIF89a",
    b"%PDF-1.7",
    b"<html>teste</html>",
    b"<svg></svg>",
    b"texto comum",
])
def test_imagem_invalida(dados):
    with pytest.raises(HTTPException) as erro:
        processar_imagem(dados, "perfil")

    assert erro.value.status_code == 422


@pytest.mark.parametrize("formato", [
    "JPEG", "PNG", "WEBP",
])
def test_imagem_valida(formato):
    entrada = io.BytesIO()

    Image.new(
        "RGB", (32, 32), "white"
    ).save(entrada, format=formato)

    dados = processar_imagem(
        entrada.getvalue(), "perfil"
    )

    with Image.open(io.BytesIO(dados)) as imagem:
        assert imagem.format == "WEBP"
        assert imagem.size == (512, 512)


@pytest.mark.parametrize("modelo,payload", [
    (
        LoginRequest,
        {"email":"teste@example.com","password":"x"*129},
    ),
    (
        CandidatoCadastro,
        {
            "nome_completo":"A"*151,
            "email":"teste@example.com",
            "password":"Teste12345",
        },
    ),
    (
        CandidatoPerfilAtualizacao,
        {"telefone":"1"*21},
    ),
    (
        CandidatoPerfilAtualizacao,
        {"biografia":"x"*2001},
    ),
    (
        CandidatoPerfilAtualizacao,
        {"linkedin_url":"x"*256},
    ),
    (
        CandidatoPerfilAtualizacao,
        {"github_url":"x"*256},
    ),
    (
        NovaVaga,
        {
            "titulo":"A"*151,
            "descricao":"Descricao valida",
            "nivel":"estagiario",
            "modalidade":"remoto",
        },
    ),
    (
        HabilidadeVaga,
        {"nome":"A"*51},
    ),
    (
        ProjetoDados,
        {
            "titulo":"A"*101,
            "categoria":"Web",
            "descricao":"Projeto",
        },
    ),
    (
        ProjetoDados,
        {
            "titulo":"Projeto",
            "categoria":"Web",
            "descricao":"x"*10001,
        },
    ),
])
def test_campos_excessivos(modelo, payload):
    with pytest.raises(ValidationError):
        modelo(**payload)
