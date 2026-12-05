import io
import re
import os
import tempfile
from pathlib import Path
from typing import Literal
from uuid import uuid4

from PIL import Image, ImageOps, UnidentifiedImageError
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import Response
from mysql.connector import Error

from usuarios.routes import obter_usuario_autenticado
from social.routes import banco_conexoes, candidato_conexao

router = APIRouter(
    prefix="/api/social",
    tags=["Imagens de perfil"]
)

TipoImagem = Literal["perfil", "capa"]

MAX_BYTES = 5 * 1024 * 1024
MAX_PIXELS = 20_000_000

COLUNAS = {
    "perfil": "foto_perfil",
    "capa": "foto_capa"
}

TAMANHOS = {
    "perfil": (512, 512),
    "capa": (1600, 600)
}

NOME_VALIDO = re.compile(r"^[0-9a-f]{32}\.webp$")


def diretorio_imagens():
    raiz = Path(__file__).resolve().parent.parent

    return Path(
        os.getenv(
            "PERFIL_IMAGENS_DIR",
            str(raiz / "uploads_privados" / "imagens_perfil")
        )
    ).resolve()


def caminho_imagem(nome):
    if not nome or not NOME_VALIDO.fullmatch(nome):
        return None

    return diretorio_imagens() / nome


def excluir_arquivo(nome):
    caminho = caminho_imagem(nome)

    if caminho:
        try:
            caminho.unlink(missing_ok=True)
        except OSError:
            pass


def processar_imagem(dados, tipo):
    try:
        with Image.open(io.BytesIO(dados)) as imagem:
            if imagem.format not in {"JPEG", "PNG", "WEBP"}:
                raise HTTPException(422, "Formato de imagem invalido.")

            if imagem.width * imagem.height > MAX_PIXELS:
                raise HTTPException(422, "Resolucao muito elevada.")

            if getattr(imagem, "is_animated", False):
                raise HTTPException(422, "Imagens animadas nao sao aceitas.")

            imagem.load()
            imagem = ImageOps.exif_transpose(imagem)
            imagem = imagem.convert("RGB")

            imagem = ImageOps.fit(
                imagem,
                TAMANHOS[tipo],
                method=Image.Resampling.LANCZOS
            )

            resultado = io.BytesIO()

            imagem.save(
                resultado,
                format="WEBP",
                quality=88,
                method=4
            )

            return resultado.getvalue()

    except (
        UnidentifiedImageError,
        Image.DecompressionBombError,
        OSError,
        ValueError
    ):
        raise HTTPException(422, "Arquivo de imagem invalido.")


@router.get("/meu-perfil/imagens")
def consultar_imagens(
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)

            cursor.execute("""
                SELECT foto_perfil, foto_capa
                FROM candidatos
                WHERE id_candidato = %s
            """, (candidato,))

            dados = cursor.fetchone()

            return {
                "id_candidato": candidato,
                "foto_perfil": bool(dados["foto_perfil"]),
                "foto_capa": bool(dados["foto_capa"])
            }

    except (Error, RuntimeError):
        raise HTTPException(503, "Banco indisponivel.")


@router.post("/meu-perfil/imagens/{tipo}")
def enviar_imagem(
    tipo: TipoImagem,
    arquivo: UploadFile = File(...),
    token: dict = Depends(obter_usuario_autenticado)
):
    novo = None
    temporario = None
    antigo = None
    confirmado = False

    try:
        if str(token.get("tipo_usuario", "")).lower() != "candidato":
            raise HTTPException(403, "Acesso exclusivo para candidatos.")

        dados = arquivo.file.read(MAX_BYTES + 1)

        if len(dados) > MAX_BYTES:
            raise HTTPException(413, "A imagem deve ter ate 5 MB.")

        if not dados:
            raise HTTPException(422, "Arquivo vazio.")

        imagem = processar_imagem(dados, tipo)
        coluna = COLUNAS[tipo]

        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)

            cursor.execute(
                f"SELECT {coluna} FROM candidatos "
                "WHERE id_candidato = %s FOR UPDATE",
                (candidato,)
            )

            antigo = cursor.fetchone()[coluna]

            diretorio = diretorio_imagens()
            diretorio.mkdir(parents=True, exist_ok=True)

            novo = diretorio / (uuid4().hex + ".webp")

            with tempfile.NamedTemporaryFile(
                dir=diretorio,
                delete=False
            ) as temp:
                temporario = Path(temp.name)
                temp.write(imagem)

            os.replace(temporario, novo)

            cursor.execute(
                f"UPDATE candidatos SET {coluna} = %s "
                "WHERE id_candidato = %s",
                (novo.name, candidato)
            )

        confirmado = True

        excluir_arquivo(antigo)

        return {
            "mensagem": "Imagem atualizada com sucesso.",
            "tipo": tipo
        }

    except (Error, RuntimeError, OSError):
        raise HTTPException(503, "Nao foi possivel salvar a imagem.")

    finally:
        arquivo.file.close()

        if temporario:
            temporario.unlink(missing_ok=True)

        if novo and not confirmado:
            novo.unlink(missing_ok=True)


@router.delete("/meu-perfil/imagens/{tipo}")
def remover_imagem(
    tipo: TipoImagem,
    token: dict = Depends(obter_usuario_autenticado)
):
    coluna = COLUNAS[tipo]

    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)

            cursor.execute(
                f"SELECT {coluna} FROM candidatos "
                "WHERE id_candidato = %s FOR UPDATE",
                (candidato,)
            )

            antigo = cursor.fetchone()[coluna]

            cursor.execute(
                f"UPDATE candidatos SET {coluna} = NULL "
                "WHERE id_candidato = %s",
                (candidato,)
            )

        excluir_arquivo(antigo)

        return {"mensagem": "Imagem removida com sucesso."}

    except (Error, RuntimeError):
        raise HTTPException(503, "Nao foi possivel remover a imagem.")


@router.get("/candidatos/{id_candidato}/imagens/{tipo}")
def visualizar_imagem(
    id_candidato: int,
    tipo: TipoImagem,
    token: dict = Depends(obter_usuario_autenticado)
):
    coluna = COLUNAS[tipo]

    try:
        with banco_conexoes() as cursor:
            origem = candidato_conexao(cursor, token)

            cursor.execute(f"""
                SELECT c.{coluna} AS imagem
                FROM candidatos c
                JOIN usuarios u
                    ON u.id_usuario = c.id_usuario
                WHERE c.id_candidato = %s
                  AND u.ativo = 1
                  AND u.deletado_em IS NULL
                  AND (
                    c.perfil_publico = 1
                    OR c.id_candidato = %s
                    OR (
                        %s = 'perfil'
                        AND EXISTS (
                            SELECT 1
                            FROM conexoes co
                            WHERE co.status = 'aceita'
                              AND (
                                (
                                    co.id_solicitante = %s
                                    AND co.id_destinatario = c.id_candidato
                                )
                                OR (
                                    co.id_destinatario = %s
                                    AND co.id_solicitante = c.id_candidato
                                )
                              )
                        )
                    )
                  )
            """, (id_candidato, origem, tipo, origem, origem))

            registro = cursor.fetchone()

            if not registro:
                raise HTTPException(404, "Imagem indisponivel.")

            caminho = caminho_imagem(registro["imagem"])

            if not caminho or caminho.is_symlink() or not caminho.is_file():
                raise HTTPException(404, "Imagem nao encontrada.")

            dados = caminho.read_bytes()

            return Response(
                content=dados,
                media_type="image/webp",
                headers={
                    "Cache-Control": "private, no-store",
                    "X-Content-Type-Options": "nosniff"
                }
            )

    except (Error, RuntimeError, OSError):
        raise HTTPException(503, "Nao foi possivel consultar a imagem.")

# V42.8A - CONNECTED PROFILE PHOTO
