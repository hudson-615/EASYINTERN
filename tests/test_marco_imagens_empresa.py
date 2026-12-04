import io
from unittest.mock import MagicMock

import pytest
from PIL import Image
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import app
from dashboard.empresa_imagens_routes import empresa_conexao
from social.imagens_routes import processar_imagem

BASE = "/dashboard/api/empresa/meu-perfil/imagens"


@pytest.mark.parametrize("metodo,rota", [
    ("GET", BASE),
    ("GET", BASE + "/perfil"),
    ("GET", BASE + "/capa"),
    ("DELETE", BASE + "/perfil"),
    ("DELETE", BASE + "/capa"),
])
def test_imagens_empresa_exigem_autenticacao(metodo, rota):
    cliente = TestClient(app)
    resposta = cliente.request(metodo, rota)
    assert resposta.status_code == 401


@pytest.mark.parametrize("tipo", ["perfil", "capa"])
def test_upload_empresa_exige_autenticacao(tipo):
    cliente = TestClient(app)
    resposta = cliente.post(
        BASE + "/" + tipo,
        files={"arquivo": ("teste.png", b"teste", "image/png")}
    )
    assert resposta.status_code == 401


def test_candidato_nao_acessa_imagens_empresa():
    cursor = MagicMock()

    with pytest.raises(HTTPException) as erro:
        empresa_conexao(cursor, {
            "sub": "1",
            "tipo_usuario": "Candidato"
        })

    assert erro.value.status_code == 403
    cursor.execute.assert_not_called()


def test_empresa_inexistente():
    cursor = MagicMock()
    cursor.fetchone.return_value = None

    with pytest.raises(HTTPException) as erro:
        empresa_conexao(cursor, {
            "sub": "1",
            "tipo_usuario": "Empresa"
        })

    assert erro.value.status_code == 404


def test_empresa_identificada_pelo_usuario_autenticado():
    cursor = MagicMock()
    cursor.fetchone.return_value = {"id_empresa": 10}

    resultado = empresa_conexao(cursor, {
        "sub": "7",
        "tipo_usuario": "Empresa"
    })

    assert resultado == 10
    assert cursor.execute.call_args.args[1] == (7,)


@pytest.mark.parametrize("tipo", ["perfil", "capa"])
@pytest.mark.parametrize("conteudo", [
    b"",
    b"MZ arquivo executavel",
    b"<script>alert(1)</script>",
    b"PK arquivo compactado",
])
def test_rejeitar_imagem_invalida(tipo, conteudo):
    with pytest.raises(HTTPException) as erro:
        processar_imagem(conteudo, tipo)

    assert erro.value.status_code == 422


@pytest.mark.parametrize("formato", ["PNG", "JPEG", "WEBP"])
@pytest.mark.parametrize("tipo,tamanho", [
    ("perfil", (512, 512)),
    ("capa", (1600, 600)),
])
def test_processamento_imagens_empresa(formato, tipo, tamanho):
    arquivo = io.BytesIO()

    Image.new("RGB", (800, 600), "purple").save(
        arquivo, format=formato
    )

    resultado = processar_imagem(arquivo.getvalue(), tipo)

    with Image.open(io.BytesIO(resultado)) as imagem:
        assert imagem.format == "WEBP"
        assert imagem.size == tamanho


from contextlib import contextmanager
from dashboard import empresa_imagens_routes as imagens_empresa


def test_upload_empresa_acima_do_limite():
    from starlette.datastructures import UploadFile

    arquivo = UploadFile(
        file=io.BytesIO(b"x" * (5 * 1024 * 1024 + 1)),
        filename="grande.png"
    )

    with pytest.raises(HTTPException) as erro:
        imagens_empresa.enviar_imagem(
            "perfil",
            arquivo,
            {"sub": "1", "tipo_usuario": "Empresa"}
        )

    assert erro.value.status_code == 413


@pytest.mark.parametrize("usuario,empresa", [
    (7, 10),
    (8, 20),
])
@pytest.mark.parametrize("tipo", ["perfil", "capa"])
def test_remocao_isolada_por_empresa(
    monkeypatch, usuario, empresa, tipo
):
    cursor = MagicMock()
    coluna = imagens_empresa.COLUNAS[tipo]

    cursor.fetchone.side_effect = [
        {"id_empresa": empresa},
        {coluna: None},
    ]

    @contextmanager
    def banco():
        yield cursor

    monkeypatch.setattr(
        imagens_empresa, "banco_conexoes", banco
    )

    imagens_empresa.remover_imagem(
        tipo,
        {"sub": str(usuario), "tipo_usuario": "Empresa"}
    )

    chamadas = cursor.execute.call_args_list

    assert chamadas[0].args[1] == (usuario,)
    assert chamadas[1].args[1] == (empresa,)
    assert chamadas[2].args[1] == (empresa,)
    assert "WHERE id_empresa = %s" in chamadas[2].args[0]


@pytest.mark.parametrize("tipo", ["perfil", "capa"])
def test_candidato_nao_pode_remover_imagem_empresarial(
    monkeypatch, tipo
):
    cursor = MagicMock()

    @contextmanager
    def banco():
        yield cursor

    monkeypatch.setattr(
        imagens_empresa, "banco_conexoes", banco
    )

    with pytest.raises(HTTPException) as erro:
        imagens_empresa.remover_imagem(
            tipo,
            {"sub": "1", "tipo_usuario": "Candidato"}
        )

    assert erro.value.status_code == 403
    cursor.execute.assert_not_called()
