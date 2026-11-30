from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, StrictBool, ConfigDict
from mysql.connector import Error

from database.connection import conectar
from usuarios.routes import obter_usuario_autenticado


router = APIRouter(
    prefix="/api/notificacoes",
    tags=["Notificacoes"]
)


class PreferenciasNotificacoes(BaseModel):
    model_config = ConfigDict(extra="forbid")

    solicitacoes_conexao: StrictBool
    conexoes_aceitas: StrictBool
    mensagens: StrictBool


@router.get("/preferencias")
def consultar_preferencias(
    token: dict = Depends(obter_usuario_autenticado)
):
    conn = cursor = None

    try:
        conn = conectar()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("""
            SELECT
                COALESCE(p.solicitacoes_conexao, 1)
                    AS solicitacoes_conexao,
                COALESCE(p.conexoes_aceitas, 1)
                    AS conexoes_aceitas,
                COALESCE(p.mensagens, 1) AS mensagens
            FROM usuarios u
            LEFT JOIN preferencias_notificacoes p
                ON p.id_usuario = u.id_usuario
            WHERE u.id_usuario = %s
              AND u.ativo = 1
              AND u.deletado_em IS NULL
        """, (int(token["sub"]),))

        registro = cursor.fetchone()

        if not registro:
            raise HTTPException(404, "Usuario indisponivel.")

        return {
            chave: bool(valor)
            for chave, valor in registro.items()
        }

    except Error:
        raise HTTPException(503, "Banco indisponivel.")

    finally:
        if cursor is not None:
            cursor.close()
        if conn is not None:
            conn.close()


@router.put("/preferencias")
def salvar_preferencias(
    dados: PreferenciasNotificacoes,
    token: dict = Depends(obter_usuario_autenticado)
):
    conn = cursor = None

    try:
        conn = conectar()
        cursor = conn.cursor(dictionary=True)

        id_usuario = int(token["sub"])

        cursor.execute("""
            SELECT id_usuario
            FROM usuarios
            WHERE id_usuario = %s
              AND ativo = 1
              AND deletado_em IS NULL
            FOR UPDATE
        """, (id_usuario,))

        if not cursor.fetchone():
            raise HTTPException(404, "Usuario indisponivel.")

        valores = (
            int(dados.solicitacoes_conexao),
            int(dados.conexoes_aceitas),
            int(dados.mensagens)
        )

        cursor.execute("""
            INSERT INTO preferencias_notificacoes (
                id_usuario,
                solicitacoes_conexao,
                conexoes_aceitas,
                mensagens
            )
            VALUES (%s, %s, %s, %s)
            ON DUPLICATE KEY UPDATE
                solicitacoes_conexao = %s,
                conexoes_aceitas = %s,
                mensagens = %s
        """, (id_usuario, *valores, *valores))

        conn.commit()

        return dados.model_dump()

    except HTTPException:
        if conn is not None:
            conn.rollback()
        raise

    except Error:
        if conn is not None:
            conn.rollback()
        raise HTTPException(503, "Banco indisponivel.")

    finally:
        if cursor is not None:
            cursor.close()
        if conn is not None:
            conn.close()

# Central de notificacoes sociais e de mensagens

FILTRO_NOTIFICACOES = """
    FROM notificacoes_ws n
    WHERE n.id_usuario = %s
      AND (
        (
            n.tipo_evento IN (
                'SOLICITACAO_CONEXAO', 'CONEXAO_ACEITA'
            )
            AND EXISTS (
                SELECT 1
                FROM conexoes co
                JOIN candidatos cs
                    ON cs.id_candidato = co.id_solicitante
                JOIN candidatos cd
                    ON cd.id_candidato = co.id_destinatario
                JOIN usuarios us ON us.id_usuario = cs.id_usuario
                JOIN usuarios ud ON ud.id_usuario = cd.id_usuario
                WHERE co.id_conexao = n.referencia_id
                  AND us.ativo = 1
                  AND ud.ativo = 1
                  AND us.deletado_em IS NULL
                  AND ud.deletado_em IS NULL
                  AND (
                    (
                        n.tipo_evento = 'SOLICITACAO_CONEXAO'
                        AND cd.id_usuario = n.id_usuario
                        AND co.status = 'pendente'
                    )
                    OR (
                        n.tipo_evento = 'CONEXAO_ACEITA'
                        AND cs.id_usuario = n.id_usuario
                        AND co.status = 'aceita'
                    )
                  )
            )
        )
        OR (
            n.tipo_evento = 'NOVA_MENSAGEM'
            AND EXISTS (
                SELECT 1
                FROM mensagens m
                JOIN chats ch ON ch.id_chat = m.id_chat
                JOIN chat_participantes p
                    ON p.id_chat = ch.id_chat
                    AND p.id_usuario = n.id_usuario
                JOIN candidaturas ca
                    ON ca.id_candidatura = ch.id_candidatura
                JOIN candidatos c
                    ON c.id_candidato = ca.id_candidato
                JOIN vagas v ON v.id_vaga = ca.id_vaga
                JOIN empresas e ON e.id_empresa = v.id_empresa
                JOIN usuarios uc ON uc.id_usuario = c.id_usuario
                JOIN usuarios ue ON ue.id_usuario = e.id_usuario
                WHERE m.id_mensagem = n.referencia_id
                  AND uc.ativo = 1
                  AND ue.ativo = 1
                  AND uc.deletado_em IS NULL
                  AND ue.deletado_em IS NULL
                  AND (
                    c.id_usuario = n.id_usuario
                    OR e.id_usuario = n.id_usuario
                  )
            )
            AND COALESCE((
                SELECT mensagens
                FROM preferencias_notificacoes
                WHERE id_usuario = n.id_usuario
            ), 1) = 1
        )

        OR (
            n.tipo_evento = 'NOVA_MENSAGEM_SOCIAL'
            AND EXISTS (
                SELECT 1
                FROM mensagens_candidatos m
                JOIN chat_candidatos ch
                    ON ch.id_chat = m.id_chat
                JOIN conexoes co
                    ON co.id_conexao = ch.id_conexao
                JOIN candidatos cs
                    ON cs.id_candidato = co.id_solicitante
                JOIN candidatos cd
                    ON cd.id_candidato = co.id_destinatario
                JOIN usuarios us
                    ON us.id_usuario = cs.id_usuario
                JOIN usuarios ud
                    ON ud.id_usuario = cd.id_usuario
                WHERE m.id_mensagem = n.referencia_id
                  AND co.status = 'aceita'
                  AND us.ativo = 1
                  AND ud.ativo = 1
                  AND us.deletado_em IS NULL
                  AND ud.deletado_em IS NULL
                  AND (
                    (
                        cs.id_usuario = n.id_usuario
                        AND m.id_remetente = cd.id_candidato
                    )
                    OR (
                        cd.id_usuario = n.id_usuario
                        AND m.id_remetente = cs.id_candidato
                    )
                  )
            )
            AND COALESCE((
                SELECT mensagens
                FROM preferencias_notificacoes
                WHERE id_usuario = n.id_usuario
            ), 1) = 1
        )
)
"""


from contextlib import contextmanager
from typing import Annotated
from fastapi import Query


@contextmanager
def banco_notificacoes():
    conn = cursor = None

    try:
        conn = conectar()
        cursor = conn.cursor(dictionary=True)

        yield cursor

        conn.commit()

    except HTTPException:
        if conn is not None:
            conn.rollback()
        raise

    except Error:
        if conn is not None:
            conn.rollback()
        raise HTTPException(503, "Banco indisponivel.")

    finally:
        if cursor is not None:
            cursor.close()
        if conn is not None:
            conn.close()


@router.get("")
def listar_notificacoes(
    apenas_nao_lidas: bool = False,
    pagina: Annotated[int, Query(ge=1)] = 1,
    limite: Annotated[int, Query(ge=1, le=100)] = 30,
    token: dict = Depends(obter_usuario_autenticado)
):
    usuario = int(token["sub"])

    filtro = FILTRO_NOTIFICACOES

    if apenas_nao_lidas:
        filtro += " AND n.lida = 0"

    with banco_notificacoes() as cursor:
        cursor.execute(
            "SELECT COUNT(*) AS total " + filtro,
            (usuario,)
        )

        total = int(cursor.fetchone()["total"])

        cursor.execute("""
            SELECT
                n.id_notificacao,
                n.tipo_evento,
                n.referencia_id,

                CASE
                    WHEN n.tipo_evento = 'NOVA_MENSAGEM_SOCIAL'
                    THEN (
                        SELECT ms.id_chat
                        FROM mensagens_candidatos ms
                        WHERE ms.id_mensagem = n.referencia_id
                    )
                    WHEN n.tipo_evento = 'NOVA_MENSAGEM'
                    THEN (
                        SELECT mt.id_chat
                        FROM mensagens mt
                        WHERE mt.id_mensagem = n.referencia_id
                    )
                    ELSE NULL
                END AS destino_chat,

                CASE
                    WHEN n.tipo_evento = 'NOVA_MENSAGEM_SOCIAL'
                    THEN (
                        SELECT ms.id_remetente
                        FROM mensagens_candidatos ms
                        WHERE ms.id_mensagem = n.referencia_id
                    )
                    ELSE NULL
                END AS destino_candidato,

                n.mensagem,
                n.lida,
                n.criado_em
        """ + filtro + """
            ORDER BY n.id_notificacao DESC
            LIMIT %s OFFSET %s
        """, (usuario, limite, (pagina - 1) * limite))

        items = cursor.fetchall()

        cursor.execute(
            "SELECT COUNT(*) AS total "
            + FILTRO_NOTIFICACOES
            + " AND n.lida = 0",
            (usuario,)
        )

        nao_lidas = int(cursor.fetchone()["total"])

        return {
            "items": items,
            "total": total,
            "nao_lidas": nao_lidas,
            "pagina": pagina,
            "tem_proxima": pagina * limite < total
        }


@router.get("/contador")
def contar_notificacoes(
    token: dict = Depends(obter_usuario_autenticado)
):
    with banco_notificacoes() as cursor:
        cursor.execute(
            "SELECT COUNT(*) AS total "
            + FILTRO_NOTIFICACOES
            + " AND n.lida = 0",
            (int(token["sub"]),)
        )

        return {
            "nao_lidas": int(cursor.fetchone()["total"])
        }


@router.patch("/ler-todas")
def ler_todas_notificacoes(
    token: dict = Depends(obter_usuario_autenticado)
):
    usuario = int(token["sub"])

    with banco_notificacoes() as cursor:
        cursor.execute(
            "SELECT n.id_notificacao "
            + FILTRO_NOTIFICACOES
            + " AND n.lida = 0 FOR UPDATE",
            (usuario,)
        )

        ids = [
            item["id_notificacao"]
            for item in cursor.fetchall()
        ]

        if ids:
            cursor.executemany("""
                UPDATE notificacoes_ws
                SET lida = 1, lida_em = NOW()
                WHERE id_notificacao = %s
                  AND id_usuario = %s
                  AND lida = 0
            """, [(item, usuario) for item in ids])

        return {"notificacoes_lidas": len(ids)}


@router.patch("/{id_notificacao}/leitura")
def ler_notificacao(
    id_notificacao: int,
    token: dict = Depends(obter_usuario_autenticado)
):
    usuario = int(token["sub"])

    with banco_notificacoes() as cursor:
        cursor.execute(
            "SELECT n.id_notificacao "
            + FILTRO_NOTIFICACOES
            + " AND n.id_notificacao = %s FOR UPDATE",
            (usuario, id_notificacao)
        )

        if not cursor.fetchone():
            raise HTTPException(404, "Notificacao indisponivel.")

        cursor.execute("""
            UPDATE notificacoes_ws
            SET lida = 1, lida_em = NOW()
            WHERE id_notificacao = %s
              AND id_usuario = %s
              AND lida = 0
        """, (id_notificacao, usuario))

        return {"lida": True}
