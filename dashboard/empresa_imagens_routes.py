import os
import tempfile
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import Response
from mysql.connector import Error

from usuarios.routes import obter_usuario_autenticado
from social.routes import banco_conexoes
from social.imagens_routes import (
    TipoImagem, MAX_BYTES, COLUNAS,
    diretorio_imagens, caminho_imagem,
    excluir_arquivo, processar_imagem
)

router = APIRouter(
    prefix="/dashboard/api/empresa",
    tags=["Imagens da empresa"]
)


def empresa_conexao(cursor, token):
    if str(token.get("tipo_usuario", "")).lower() != "empresa":
        raise HTTPException(403, "Acesso exclusivo para empresas.")

    try:
        id_usuario = int(token["sub"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(401, "Identificacao invalida.")

    cursor.execute(
        "SELECT e.id_empresa FROM empresas e "
        "JOIN usuarios u ON u.id_usuario = e.id_usuario "
        "WHERE e.id_usuario = %s "
        "AND u.tipo_usuario = 'Empresa' "
        "AND u.ativo = 1 AND u.deletado_em IS NULL",
        (id_usuario,)
    )

    registro = cursor.fetchone()

    if not registro:
        raise HTTPException(404, "Empresa indisponivel.")

    return registro["id_empresa"]


@router.get("/meu-perfil/imagens")
def consultar_imagens(
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            empresa = empresa_conexao(cursor, token)

            cursor.execute("""
                SELECT foto_perfil, foto_capa
                FROM empresas
                WHERE id_empresa = %s
            """, (empresa,))

            dados = cursor.fetchone()

            return {
                "id_empresa": empresa,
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
        if str(token.get("tipo_usuario", "")).lower() != "empresa":
            raise HTTPException(403, "Acesso exclusivo para empresas.")

        dados = arquivo.file.read(MAX_BYTES + 1)

        if len(dados) > MAX_BYTES:
            raise HTTPException(413, "A imagem deve ter ate 5 MB.")

        if not dados:
            raise HTTPException(422, "Arquivo vazio.")

        imagem = processar_imagem(dados, tipo)
        coluna = COLUNAS[tipo]

        with banco_conexoes() as cursor:
            empresa = empresa_conexao(cursor, token)

            cursor.execute(
                f"SELECT {coluna} FROM empresas "
                "WHERE id_empresa = %s FOR UPDATE",
                (empresa,)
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
                f"UPDATE empresas SET {coluna} = %s "
                "WHERE id_empresa = %s",
                (novo.name, empresa)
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
            empresa = empresa_conexao(cursor, token)

            cursor.execute(
                f"SELECT {coluna} FROM empresas "
                "WHERE id_empresa = %s FOR UPDATE",
                (empresa,)
            )

            antigo = cursor.fetchone()[coluna]

            cursor.execute(
                f"UPDATE empresas SET {coluna} = NULL "
                "WHERE id_empresa = %s",
                (empresa,)
            )

        excluir_arquivo(antigo)

        return {"mensagem": "Imagem removida com sucesso."}

    except (Error, RuntimeError):
        raise HTTPException(503, "Nao foi possivel remover a imagem.")




@router.get("/meu-perfil/imagens/{tipo}")
def visualizar_imagem(
    tipo: TipoImagem,
    token: dict = Depends(obter_usuario_autenticado)
):
    coluna = COLUNAS[tipo]

    try:
        with banco_conexoes() as cursor:
            empresa = empresa_conexao(cursor, token)

            cursor.execute(
                f"SELECT {coluna} AS imagem FROM empresas "
                "WHERE id_empresa = %s",
                (empresa,)
            )

            registro = cursor.fetchone()

            if not registro:
                raise HTTPException(404, "Imagem indisponivel.")

            caminho = caminho_imagem(registro["imagem"])

            if not caminho or caminho.is_symlink() or not caminho.is_file():
                raise HTTPException(404, "Imagem nao encontrada.")

            return Response(
                content=caminho.read_bytes(),
                media_type="image/webp",
                headers={
                    "Cache-Control": "private, no-store",
                    "X-Content-Type-Options": "nosniff"
                }
            )

    except (Error, RuntimeError, OSError):
        raise HTTPException(503, "Nao foi possivel consultar a imagem.")
