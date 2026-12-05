from io import BytesIO

import pytest
from fastapi import HTTPException
from PIL import Image
from pypdf import PdfWriter

from chat.anexos_service import validar_anexo, LIMITE_ANEXO


@pytest.mark.parametrize(
    "extensao,formato,mime",
    [
        ("png", "PNG", "image/png"),
        ("jpg", "JPEG", "image/jpeg"),
        ("webp", "WEBP", "image/webp"),
    ]
)
def test_imagem_valida(extensao, formato, mime):
    buffer = BytesIO()
    Image.new("RGB", (32, 32)).save(buffer, formato)

    resultado = validar_anexo(
        "imagem." + extensao, buffer.getvalue()
    )

    assert resultado["mime_type"] == mime
    assert resultado["tamanho_bytes"] > 0


def test_pdf_valido():
    writer = PdfWriter()
    writer.add_blank_page(width=100, height=100)

    buffer = BytesIO()
    writer.write(buffer)

    resultado = validar_anexo(
        "portfolio.pdf", buffer.getvalue()
    )

    assert resultado["mime_type"] == "application/pdf"


@pytest.mark.parametrize(
    "nome",
    [
        "arquivo.exe",
        "arquivo.bat",
        "arquivo.zip",
        "arquivo.svg",
        "arquivo.html",
        "arquivo.js",
        "arquivo.php",
        "arquivo.pdf.exe",
    ]
)
def test_extensoes_proibidas(nome):
    with pytest.raises(HTTPException) as erro:
        validar_anexo(nome, b"teste")

    assert erro.value.status_code == 415


@pytest.mark.parametrize(
    "nome",
    ["arquivo.pdf", "imagem.png", "imagem.jpg", "imagem.webp"]
)
def test_conteudo_falso(nome):
    with pytest.raises(HTTPException) as erro:
        validar_anexo(nome, b"MZ executavel falso")

    assert erro.value.status_code == 422


def test_limite_tamanho():
    with pytest.raises(HTTPException) as erro:
        validar_anexo(
            "arquivo.pdf",
            b"x" * (LIMITE_ANEXO + 1)
        )

    assert erro.value.status_code == 413


def test_arquivo_vazio():
    with pytest.raises(HTTPException) as erro:
        validar_anexo("arquivo.pdf", b"")

    assert erro.value.status_code == 422
