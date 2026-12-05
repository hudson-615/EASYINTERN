from social.notificacoes_service import registrar_notificacao

from fastapi import APIRouter, Depends, HTTPException, Query
from mysql.connector import Error
from pydantic import BaseModel, StrictBool, ConfigDict

from database.connection import conectar
from usuarios.routes import obter_usuario_autenticado

router = APIRouter(prefix="/api/social", tags=["Conexões"])


class Privacidade(BaseModel):
    model_config = ConfigDict(extra="forbid")
    perfil_publico: StrictBool


@router.get("/candidatos")
def buscar_candidatos(
    busca: str = Query("", max_length=80),
    token: dict = Depends(obter_usuario_autenticado)
):
    if str(token.get("tipo_usuario", "")).lower() != "candidato":
        raise HTTPException(403, "Acesso exclusivo para candidatos.")

    conexao = cursor = None
    try:
        conexao = conectar()
        cursor = conexao.cursor(dictionary=True)

        termo = busca.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        termo = f"%{termo}%"

        cursor.execute("""
            SELECT
                c.id_candidato,
                c.nome_completo AS nome,
                c.nivel_carreira,
                c.biografia,
                (c.foto_perfil IS NOT NULL) AS tem_foto_perfil,
                (c.foto_capa IS NOT NULL) AS tem_foto_capa,
                c.cidade,
                c.uf,
                (SELECT GROUP_CONCAT(DISTINCT f.nome_curso SEPARATOR ', ')
                 FROM candidato_formacao cf
                 JOIN catalogo_formacoes f ON f.id_formacao = cf.id_formacao
                 WHERE cf.id_candidato = c.id_candidato) AS formacao,
                (SELECT GROUP_CONCAT(DISTINCT t.nome SEPARATOR ', ')
                 FROM candidato_tags ct
                 JOIN tags_conhecimento t ON t.id_tag = ct.id_tag
                 WHERE ct.id_candidato = c.id_candidato) AS habilidades
            FROM candidatos c
            JOIN usuarios u ON u.id_usuario = c.id_usuario
            WHERE c.perfil_publico = 1
              AND u.ativo = 1
              AND u.deletado_em IS NULL
              AND c.id_usuario <> %s
              AND (
                  c.nome_completo LIKE %s
                  OR EXISTS (
                      SELECT 1 FROM candidato_tags ct
                      JOIN tags_conhecimento t ON t.id_tag = ct.id_tag
                      WHERE ct.id_candidato = c.id_candidato
                        AND t.nome LIKE %s
                  )
                  OR EXISTS (
                      SELECT 1 FROM candidato_formacao cf
                      JOIN catalogo_formacoes f ON f.id_formacao = cf.id_formacao
                      WHERE cf.id_candidato = c.id_candidato
                        AND f.nome_curso LIKE %s
                  )
              )
            ORDER BY c.nome_completo
            LIMIT 50
        """, (int(token["sub"]), termo, termo, termo))

        return {"items": cursor.fetchall()}

    except (Error, RuntimeError):
        raise HTTPException(503, "Banco indisponível ou migração pendente.")
    finally:
        if cursor:
            cursor.close()
        if conexao:
            conexao.close()


@router.patch("/meu-perfil/visibilidade")
def alterar_visibilidade(
    dados: Privacidade,
    token: dict = Depends(obter_usuario_autenticado)
):
    if str(token.get("tipo_usuario", "")).lower() != "candidato":
        raise HTTPException(403, "Acesso exclusivo para candidatos.")

    # V42.10A - PUBLIC PROFILE POLICY
    if not dados.perfil_publico:
        raise HTTPException(
            422,
            "Novos perfis privados não são permitidos."
        )

    conexao = cursor = None
    try:
        conexao = conectar()
        cursor = conexao.cursor()
        cursor.execute(
            "SELECT id_candidato FROM candidatos WHERE id_usuario = %s",
            (int(token["sub"]),)
        )
        if cursor.fetchone() is None:
            raise HTTPException(404, "Candidato não encontrado.")

        cursor.execute(
            "UPDATE candidatos SET perfil_publico = %s WHERE id_usuario = %s",
            (int(dados.perfil_publico), int(token["sub"]))
        )
        conexao.commit()
        return {"perfil_publico": dados.perfil_publico}

    except (Error, RuntimeError):
        if conexao:
            conexao.rollback()
        raise HTTPException(503, "Banco indisponível ou migração pendente.")
    finally:
        if cursor:
            cursor.close()
        if conexao:
            conexao.close()


@router.get("/meu-perfil/visibilidade")
def consultar_visibilidade(
    token: dict = Depends(obter_usuario_autenticado)
):
    if str(token.get("tipo_usuario", "")).lower() != "candidato":
        raise HTTPException(403, "Acesso exclusivo para candidatos.")

    conexao = cursor = None
    try:
        conexao = conectar()
        cursor = conexao.cursor(dictionary=True)

        cursor.execute("""
            SELECT perfil_publico
            FROM candidatos
            WHERE id_usuario = %s
        """, (int(token["sub"]),))

        resultado = cursor.fetchone()

        if resultado is None:
            raise HTTPException(404, "Perfil não encontrado.")

        return {"perfil_publico": bool(resultado["perfil_publico"])}

    except (Error, RuntimeError):
        raise HTTPException(503, "Banco temporariamente indisponível.")
    finally:
        if cursor:
            cursor.close()
        if conexao:
            conexao.close()


@router.get("/candidatos/{id_candidato}")
def consultar_perfil_publico(
    id_candidato: int,
    token: dict = Depends(obter_usuario_autenticado)
):
    if str(token.get("tipo_usuario", "")).lower() != "candidato":
        raise HTTPException(403, "Acesso exclusivo para candidatos.")

    conexao = cursor = None
    try:
        conexao = conectar()
        cursor = conexao.cursor(dictionary=True)

        cursor.execute("""
            SELECT
                c.id_candidato,
                c.nome_completo AS nome,
                c.nivel_carreira,
                c.biografia,
                (c.foto_perfil IS NOT NULL) AS tem_foto_perfil,
                (c.foto_capa IS NOT NULL) AS tem_foto_capa,
                c.cidade,
                c.uf,
                (SELECT GROUP_CONCAT(DISTINCT f.nome_curso SEPARATOR ', ')
                 FROM candidato_formacao cf
                 JOIN catalogo_formacoes f ON f.id_formacao = cf.id_formacao
                 WHERE cf.id_candidato = c.id_candidato) AS formacao,
                (SELECT GROUP_CONCAT(DISTINCT t.nome SEPARATOR ', ')
                 FROM candidato_tags ct
                 JOIN tags_conhecimento t ON t.id_tag = ct.id_tag
                 WHERE ct.id_candidato = c.id_candidato) AS habilidades
            FROM candidatos c
            JOIN usuarios u ON u.id_usuario = c.id_usuario
            WHERE c.id_candidato = %s
              AND c.perfil_publico = 1
              AND u.ativo = 1
              AND u.deletado_em IS NULL
              AND c.id_usuario <> %s
        """, (id_candidato, int(token["sub"])))

        resultado = cursor.fetchone()

        if resultado is None:
            raise HTTPException(404, "Perfil público indisponível.")

        return resultado

    except (Error, RuntimeError):
        raise HTTPException(503, "Banco temporariamente indisponível.")
    finally:
        if cursor:
            cursor.close()
        if conexao:
            conexao.close()


# API CONEXOES 011
from contextlib import contextmanager
from typing import Literal
from pydantic import Field


class NovaConexao(BaseModel):
    id_candidato: int = Field(gt=0)


class RespostaConexao(BaseModel):
    status: Literal["aceita", "recusada"]


@contextmanager
def banco_conexoes():
    conexao = cursor = None
    try:
        conexao = conectar()
        cursor = conexao.cursor(dictionary=True)
        yield cursor
        conexao.commit()
    except Exception:
        if conexao:
            conexao.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        if conexao:
            conexao.close()


def candidato_conexao(cursor, token):
    if str(token.get("tipo_usuario", "")).lower() != "candidato":
        raise HTTPException(403, "Acesso exclusivo para candidatos.")

    cursor.execute("""
        SELECT c.id_candidato
        FROM candidatos c
        JOIN usuarios u ON u.id_usuario = c.id_usuario
        WHERE c.id_usuario = %s
          AND u.ativo = 1
          AND u.deletado_em IS NULL
    """, (int(token["sub"]),))

    candidato = cursor.fetchone()

    if not candidato:
        raise HTTPException(404, "Candidato nao encontrado.")

    return candidato["id_candidato"]


@router.post("/conexoes", status_code=201)
def enviar_conexao(
    dados: NovaConexao,
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            origem = candidato_conexao(cursor, token)
            destino = dados.id_candidato

            if origem == destino:
                raise HTTPException(400, "Voce nao pode conectar-se consigo mesmo.")

            cursor.execute("""
                INSERT INTO conexoes
                    (id_solicitante, id_destinatario)
                SELECT %s, c.id_candidato
                FROM candidatos c
                JOIN usuarios u ON u.id_usuario = c.id_usuario
                WHERE c.id_candidato = %s
                  AND c.perfil_publico = 1
                  AND u.ativo = 1
                  AND u.deletado_em IS NULL
            """, (origem, destino))

            if cursor.rowcount == 0:
                raise HTTPException(404, "Perfil publico indisponivel.")

            id_conexao = cursor.lastrowid

            cursor.execute("""
                SELECT id_usuario
                FROM candidatos
                WHERE id_candidato = %s
            """, (destino,))

            destinatario = cursor.fetchone()

            if destinatario:
                registrar_notificacao(
                    cursor,
                    destinatario["id_usuario"],
                    "SOLICITACAO_CONEXAO",
                    id_conexao,
                    "Voce recebeu uma solicitacao de conexao."
                )

            return {
                "id_conexao": id_conexao,
                "status": "pendente"
            }

    except Error as erro:
        if erro.errno == 1062:
            raise HTTPException(409, "Ja existe uma conexao entre os candidatos.")
        raise HTTPException(503, "Banco temporariamente indisponivel.")


@router.get("/conexoes")
def listar_conexoes(
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)

            cursor.execute("""
                SELECT
                    co.id_conexao,
                    co.id_solicitante,
                    co.id_destinatario,
                    co.status,
                    co.criado_em,
                    co.atualizado_em,
                    c.id_candidato,
                    CASE WHEN c.perfil_publico = 1
                        THEN c.nome_completo
                        ELSE NULL
                    END AS nome_completo,
                    CASE WHEN c.perfil_publico = 1
                        THEN (c.foto_perfil IS NOT NULL)
                        ELSE 0
                    END AS tem_foto_perfil,
                    CASE WHEN co.id_solicitante = %s
                        THEN 'enviada'
                        ELSE 'recebida'
                    END AS direcao
                FROM conexoes co
                JOIN candidatos c
                    ON c.id_candidato = CASE
                        WHEN co.id_solicitante = %s
                        THEN co.id_destinatario
                        ELSE co.id_solicitante
                    END
                JOIN usuarios u
                    ON u.id_usuario = c.id_usuario
                WHERE (
                    co.id_solicitante = %s
                    OR co.id_destinatario = %s
                )
                  AND u.ativo = 1
                  AND u.deletado_em IS NULL
                ORDER BY co.atualizado_em DESC
            """, (candidato, candidato, candidato, candidato))

            return {"items": cursor.fetchall()}

    except Error:
        raise HTTPException(503, "Banco temporariamente indisponivel.")


@router.patch("/conexoes/{id_conexao}")
def responder_conexao(
    id_conexao: int,
    dados: RespostaConexao,
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)

            cursor.execute("""
                UPDATE conexoes
                SET status = %s
                WHERE id_conexao = %s
                  AND id_destinatario = %s
                  AND status = 'pendente'
                  AND EXISTS (
                      SELECT 1
                      FROM candidatos c
                      JOIN usuarios u
                          ON u.id_usuario = c.id_usuario
                      WHERE c.id_candidato = conexoes.id_solicitante
                        AND u.ativo = 1
                        AND u.deletado_em IS NULL
                  )
            """, (dados.status, id_conexao, candidato))

            if cursor.rowcount == 0:
                raise HTTPException(404, "Solicitacao pendente indisponivel.")

            if dados.status == "aceita":
                cursor.execute("""
                    SELECT c.id_usuario
                    FROM conexoes co
                    JOIN candidatos c
                        ON c.id_candidato = co.id_solicitante
                    WHERE co.id_conexao = %s
                """, (id_conexao,))

                solicitante = cursor.fetchone()

                if solicitante:
                    registrar_notificacao(
                        cursor,
                        solicitante["id_usuario"],
                        "CONEXAO_ACEITA",
                        id_conexao,
                        "Sua solicitacao de conexao foi aceita."
                    )

            return {
                "id_conexao": id_conexao,
                "status": dados.status
            }

    except Error:
        raise HTTPException(503, "Banco temporariamente indisponivel.")


@router.delete("/conexoes/{id_conexao}")
def remover_conexao(
    id_conexao: int,
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)

            cursor.execute("""
                DELETE FROM conexoes
                WHERE id_conexao = %s
                  AND (
                      id_solicitante = %s
                      OR id_destinatario = %s
                  )
            """, (id_conexao, candidato, candidato))

            if cursor.rowcount == 0:
                raise HTTPException(404, "Conexao nao encontrada.")

            return {"mensagem": "Conexao removida com sucesso."}

    except Error:
        raise HTTPException(503, "Banco temporariamente indisponivel.")



# EI2-MURILO-PERFIS-SALVOS

@router.get("/perfis-salvos")
def listar_perfis_salvos(
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            origem = candidato_conexao(cursor, token)

            cursor.execute("""
                SELECT
                    c.id_candidato,
                    c.nome_completo AS nome,
                    c.nivel_carreira,
                    c.biografia,
                (c.foto_perfil IS NOT NULL) AS tem_foto_perfil,
                (c.foto_capa IS NOT NULL) AS tem_foto_capa,
                    c.cidade,
                    c.uf,
                    (SELECT GROUP_CONCAT(DISTINCT f.nome_curso SEPARATOR ', ')
                     FROM candidato_formacao cf
                     JOIN catalogo_formacoes f
                         ON f.id_formacao = cf.id_formacao
                     WHERE cf.id_candidato = c.id_candidato) AS formacao,
                    (SELECT GROUP_CONCAT(DISTINCT t.nome SEPARATOR ', ')
                     FROM candidato_tags ct
                     JOIN tags_conhecimento t
                         ON t.id_tag = ct.id_tag
                     WHERE ct.id_candidato = c.id_candidato) AS habilidades
                FROM candidato_perfis_salvos s
                JOIN candidatos c
                    ON c.id_candidato = s.id_perfil_salvo
                JOIN usuarios u
                    ON u.id_usuario = c.id_usuario
                WHERE s.id_candidato = %s
                  AND c.perfil_publico = 1
                  AND u.ativo = 1
                  AND u.deletado_em IS NULL
                ORDER BY s.criado_em DESC
            """, (origem,))

            return {"items": cursor.fetchall()}

    except (Error, RuntimeError):
        raise HTTPException(503, "Banco temporariamente indisponivel.")


@router.put("/perfis-salvos/{id_candidato}")
def salvar_perfil(
    id_candidato: int,
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            origem = candidato_conexao(cursor, token)

            if origem == id_candidato:
                raise HTTPException(400, "Nao e possivel salvar o proprio perfil.")

            cursor.execute("""
                SELECT c.id_candidato
                FROM candidatos c
                JOIN usuarios u ON u.id_usuario = c.id_usuario
                WHERE c.id_candidato = %s
                  AND c.perfil_publico = 1
                  AND u.ativo = 1
                  AND u.deletado_em IS NULL
            """, (id_candidato,))

            if not cursor.fetchone():
                raise HTTPException(404, "Perfil indisponivel.")

            cursor.execute("""
                INSERT INTO candidato_perfis_salvos
                    (id_candidato, id_perfil_salvo)
                VALUES (%s, %s)
                ON DUPLICATE KEY UPDATE
                    id_perfil_salvo = candidato_perfis_salvos.id_perfil_salvo
            """, (origem, id_candidato))

            return {"salvo": True}

    except (Error, RuntimeError):
        raise HTTPException(503, "Banco temporariamente indisponivel.")


@router.delete("/perfis-salvos/{id_candidato}")
def remover_perfil_salvo(
    id_candidato: int,
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            origem = candidato_conexao(cursor, token)

            cursor.execute("""
                DELETE FROM candidato_perfis_salvos
                WHERE id_candidato = %s
                  AND id_perfil_salvo = %s
            """, (origem, id_candidato))

            return {"salvo": False}

    except (Error, RuntimeError):
        raise HTTPException(503, "Banco temporariamente indisponivel.")
