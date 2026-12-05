from io import BytesIO
from pathlib import PurePath
import warnings

from fastapi import HTTPException
from PIL import Image
from pypdf import PdfReader


LIMITE_ANEXO = 5 * 1024 * 1024
LIMITE_PIXELS = 16_000_000

FORMATOS = {
    ".png": ("PNG", "image/png"),
    ".jpg": ("JPEG", "image/jpeg"),
    ".jpeg": ("JPEG", "image/jpeg"),
    ".webp": ("WEBP", "image/webp"),
    ".pdf": ("PDF", "application/pdf"),
}


def validar_anexo(nome, dados):
    nome = PurePath(
        str(nome or "").replace("\\", "/")
    ).name

    if not nome or len(nome) > 180:
        raise HTTPException(422, "Nome de arquivo invalido.")

    if any(ord(c) < 32 or ord(c) == 127 for c in nome):
        raise HTTPException(422, "Nome de arquivo invalido.")

    extensao = PurePath(nome).suffix.lower()

    if extensao not in FORMATOS:
        raise HTTPException(
            415,
            "Envie somente imagens PNG, JPEG, WebP ou PDF."
        )

    if not dados:
        raise HTTPException(422, "Arquivo vazio.")

    if len(dados) > LIMITE_ANEXO:
        raise HTTPException(
            413, "O arquivo deve possuir ate 5 MiB."
        )

    formato, mime = FORMATOS[extensao]

    try:
        if formato == "PDF":
            if not dados.startswith(b"%PDF-"):
                raise ValueError("Assinatura PDF invalida.")

            documento = PdfReader(
                BytesIO(dados), strict=True
            )

            if documento.is_encrypted:
                raise ValueError("PDF criptografado.")

            if not 1 <= len(documento.pages) <= 100:
                raise ValueError("Quantidade de paginas invalida.")

        else:
            with warnings.catch_warnings():
                warnings.simplefilter(
                    "error",
                    Image.DecompressionBombWarning
                )

                with Image.open(BytesIO(dados)) as imagem:
                    if imagem.format != formato:
                        raise ValueError("Formato divergente.")

                    if imagem.width * imagem.height > LIMITE_PIXELS:
                        raise ValueError("Imagem muito grande.")

                    if getattr(imagem, "is_animated", False):
                        raise ValueError("Imagem animada.")

                    imagem.verify()

                with Image.open(BytesIO(dados)) as imagem:
                    imagem.load()

                    saida = BytesIO()

                    modo = "RGB" if formato == "JPEG" else "RGBA"
                    imagem.convert(modo).save(
                        saida, format=formato
                    )

                    dados = saida.getvalue()

    except Exception as erro:
        raise HTTPException(
            422,
            "Arquivo invalido, corrompido ou nao permitido."
        ) from erro

    if len(dados) > LIMITE_ANEXO:
        raise HTTPException(
            413, "Arquivo processado excede 5 MiB."
        )

    return {
        "nome": nome,
        "mime_type": mime,
        "tamanho_bytes": len(dados),
        "dados": dados,
    }
