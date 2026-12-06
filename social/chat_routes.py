from seguranca.moderacao import validar_conteudo_profissional
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Path
from pydantic import BaseModel, Field, ConfigDict, field_validator
from mysql.connector import Error

from social.routes import banco_conexoes, candidato_conexao
from usuarios.routes import obter_usuario_autenticado


router = APIRouter(
    prefix="/api/social/chat",
    tags=["Chat entre candidatos"]
)

Id = Annotated[int, Path(gt=0)]


class NovaConversa(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id_candidato: int = Field(gt=0)


class NovaMensagem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    conteudo: str = Field(min_length=1, max_length=2000)
    uuid_cliente: UUID

    @field_validator("conteudo")
    @classmethod
    def validar_conteudo(cls, valor):
        valor = valor.strip()
        if not valor:
            raise ValueError("Mensagem vazia.")
        return validar_conteudo_profissional(valor)


def banco_indisponivel():
    return HTTPException(
        503, "Banco temporariamente indisponivel."
    )


BASE_CONEXOES = """
    FROM conexoes co
    JOIN candidatos c
      ON c.id_candidato = CASE
        WHEN co.id_solicitante = %s
        THEN co.id_destinatario
        ELSE co.id_solicitante
      END
    JOIN usuarios u
      ON u.id_usuario = c.id_usuario
    LEFT JOIN chat_presenca p
      ON p.id_usuario = u.id_usuario
     AND p.versao_sessao = u.versao_sessao
    WHERE (co.id_solicitante = %s
        OR co.id_destinatario = %s)
      AND co.status = 'aceita'
      AND u.ativo = 1
      AND u.deletado_em IS NULL
"""


def autorizar_chat(cursor, id_chat, candidato):
    cursor.execute("""
        SELECT ch.id_chat, co.id_conexao
        FROM chat_candidatos ch
        JOIN conexoes co
          ON co.id_conexao = ch.id_conexao
        JOIN candidatos c
          ON c.id_candidato = CASE
            WHEN co.id_solicitante = %s
            THEN co.id_destinatario
            ELSE co.id_solicitante
          END
        JOIN usuarios u
          ON u.id_usuario = c.id_usuario
        WHERE ch.id_chat = %s
          AND (co.id_solicitante = %s
            OR co.id_destinatario = %s)
          AND co.status = 'aceita'
          AND u.ativo = 1
          AND u.deletado_em IS NULL
        FOR UPDATE
    """, (candidato, id_chat, candidato, candidato))

    chat = cursor.fetchone()

    if not chat:
        raise HTTPException(
            404, "Conversa indisponivel."
        )

    return chat


@router.get("/disponiveis")
def listar_disponiveis(
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)

            cursor.execute("""
                SELECT
        CASE
            WHEN p.ultima_atividade IS NULL THEN 'offline'
            WHEN TIMESTAMPDIFF(
                SECOND, p.ultima_atividade, UTC_TIMESTAMP(3)
            ) <= 60 THEN 'online'
            WHEN TIMESTAMPDIFF(
                SECOND, p.ultima_atividade, UTC_TIMESTAMP(3)
            ) <= 300 THEN 'ausente'
            ELSE 'offline'
        END AS presenca,
     c.id_candidato,
                       c.nome_completo AS nome,
                       co.id_conexao
            """ + BASE_CONEXOES + """
                ORDER BY c.nome_completo
            """, (candidato, candidato, candidato))

            return {"items": cursor.fetchall()}

    except Error:
        raise banco_indisponivel()


@router.post("/conversas")
def criar_conversa(
    dados: NovaConversa,
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)

            if candidato == dados.id_candidato:
                raise HTTPException(
                    400, "Conversa consigo mesmo."
                )

            cursor.execute("""
                SELECT co.id_conexao
            """ + BASE_CONEXOES + """
                AND c.id_candidato = %s
                FOR UPDATE
            """, (
                candidato, candidato,
                candidato, dados.id_candidato
            ))

            conexao = cursor.fetchone()

            if not conexao:
                raise HTTPException(
                    403, "Conexao aceita necessaria."
                )

            cursor.execute("""
                SELECT id_chat
                FROM chat_candidatos
                WHERE id_conexao = %s
                FOR UPDATE
            """, (conexao["id_conexao"],))

            existente = cursor.fetchone()

            if existente:
                return {
                    **existente,
                    "criado": False
                }

            cursor.execute("""
                INSERT INTO chat_candidatos (id_conexao)
                VALUES (%s)
            """, (conexao["id_conexao"],))

            return {
                "id_chat": cursor.lastrowid,
                "criado": True
            }

    except Error:
        raise banco_indisponivel()


@router.get("/conversas")
def listar_conversas(
    token: dict = Depends(obter_usuario_autenticado),
    pagina: Annotated[int, Query(ge=1)] = 1,
    limite: Annotated[int, Query(ge=1, le=100)] = 50
):
    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)

            cursor.execute("""
                SELECT
                    ch.id_chat,
                    c.id_candidato,
                    c.nome_completo AS participante_nome,
                    ch.criado_em,
                    (
                        SELECT m.conteudo
                        FROM mensagens_candidatos m
                        WHERE m.id_chat = ch.id_chat
                        ORDER BY m.id_mensagem DESC
                        LIMIT 1
                    ) AS ultima_mensagem,
                    (
                        SELECT m.enviada_em
                        FROM mensagens_candidatos m
                        WHERE m.id_chat = ch.id_chat
                        ORDER BY m.id_mensagem DESC
                        LIMIT 1
                    ) AS ultima_mensagem_em,
                    COALESCE(atividade_chamada.encerrada_em, atividade_chamada.criada_em) AS ultima_chamada_em,
                    atividade_chamada.id_chamada AS ultima_chamada_id,
                    atividade_chamada.tipo AS ultima_chamada_tipo,
                    atividade_chamada.status AS ultima_chamada_status,
                    (atividade_chamada.id_usuario_origem = proprio.id_usuario) AS ultima_chamada_minha,
                    (
                        SELECT COUNT(*)
                        FROM mensagens_candidatos m
                        WHERE m.id_chat = ch.id_chat
                          AND m.id_remetente != %s
                          AND m.lida_em IS NULL
                    ) AS nao_lidas
                FROM chat_candidatos ch
                JOIN conexoes co
                  ON co.id_conexao = ch.id_conexao
                JOIN candidatos c
                  ON c.id_candidato = CASE
                    WHEN co.id_solicitante = %s
                    THEN co.id_destinatario
                    ELSE co.id_solicitante
                  END
                JOIN usuarios u
                  ON u.id_usuario = c.id_usuario
                JOIN candidatos proprio
                  ON proprio.id_candidato = CASE
                    WHEN co.id_solicitante = c.id_candidato THEN co.id_destinatario
                    ELSE co.id_solicitante END
                LEFT JOIN chat_chamadas atividade_chamada
                  ON atividade_chamada.id_chamada = (
                    SELECT ach.id_chamada FROM chat_chamadas ach
                    WHERE ach.modalidade = 'social' AND ach.id_chat = ch.id_chat
                      AND ach.status IN ('expirada', 'recusada', 'cancelada', 'encerrada')
                      AND ((ach.id_usuario_origem = proprio.id_usuario AND ach.id_usuario_destino = c.id_usuario)
                        OR (ach.id_usuario_destino = proprio.id_usuario AND ach.id_usuario_origem = c.id_usuario))
                    ORDER BY COALESCE(ach.encerrada_em, ach.criada_em) DESC, ach.id_chamada DESC LIMIT 1
                  )
                WHERE (co.id_solicitante = %s
                    OR co.id_destinatario = %s)
                  AND co.status = 'aceita'
                  AND u.ativo = 1
                  AND u.deletado_em IS NULL
                ORDER BY GREATEST(COALESCE(
                    (
                        SELECT MAX(m.enviada_em)
                        FROM mensagens_candidatos m
                        WHERE m.id_chat = ch.id_chat
                    ), ch.criado_em
                ), COALESCE(atividade_chamada.encerrada_em, atividade_chamada.criada_em, ch.criado_em)) DESC, ch.id_chat DESC
                LIMIT %s OFFSET %s
            """, (
                candidato, candidato,
                candidato, candidato,
                limite + 1, (pagina - 1) * limite
            ))

            items = cursor.fetchall()

            return {
                "items": items[:limite],
                "tem_proxima": len(items) > limite
            }

    except Error:
        raise banco_indisponivel()


@router.post("/conversas/{id_chat}/mensagens")
def enviar_mensagem(
    id_chat: Id,
    dados: NovaMensagem,
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)
            autorizar_chat(cursor, id_chat, candidato)

            uuid = str(dados.uuid_cliente)

            cursor.execute("""
                SELECT id_mensagem, conteudo, enviada_em
                FROM mensagens_candidatos
                WHERE id_chat = %s
                  AND id_remetente = %s
                  AND uuid_cliente = %s
            """, (id_chat, candidato, uuid))

            existente = cursor.fetchone()

            if existente:
                if existente["conteudo"] != dados.conteudo:
                    raise HTTPException(
                        409, "UUID ja utilizado."
                    )

                return {
                    **existente,
                    "criado": False,
                    "minha": True
                }

            cursor.execute("""
                INSERT INTO mensagens_candidatos
                    (id_chat, id_remetente,
                     conteudo, uuid_cliente)
                VALUES (%s, %s, %s, %s)
            """, (
                id_chat, candidato,
                dados.conteudo, uuid
            ))

            id_mensagem = cursor.lastrowid

            cursor.execute("""
                SELECT id_mensagem, conteudo, enviada_em
                FROM mensagens_candidatos
                WHERE id_mensagem = %s
            """, (id_mensagem,))


            mensagem = cursor.fetchone()

            # EI2-SOCIAL-CHAT-NOTIFICATIONS

            cursor.execute("""
                INSERT INTO notificacoes_ws (
                    id_usuario,
                    tipo_evento,
                    referencia_id,
                    mensagem
                )
                SELECT
                    u.id_usuario,
                    'NOVA_MENSAGEM_SOCIAL',
                    %s,
                    'Voce recebeu uma nova mensagem de uma conexao.'
                FROM chat_candidatos ch
                JOIN conexoes co
                    ON co.id_conexao = ch.id_conexao
                JOIN candidatos c
                    ON c.id_candidato = CASE
                        WHEN co.id_solicitante = %s
                        THEN co.id_destinatario
                        ELSE co.id_solicitante
                    END
                JOIN usuarios u
                    ON u.id_usuario = c.id_usuario
                LEFT JOIN preferencias_notificacoes p
                    ON p.id_usuario = u.id_usuario
                WHERE ch.id_chat = %s
                  AND (
                    co.id_solicitante = %s
                    OR co.id_destinatario = %s
                  )
                  AND co.status = 'aceita'
                  AND u.ativo = 1
                  AND u.deletado_em IS NULL
                  AND COALESCE(p.mensagens, 1) = 1
            """, (
                id_mensagem,
                candidato,
                id_chat,
                candidato,
                candidato
            ))


            return {
                **mensagem,
                "criado": True,
                "minha": True
            }

    except Error:
        raise banco_indisponivel()


@router.get("/conversas/{id_chat}/mensagens")
def listar_mensagens(
    id_chat: Id,
    token: dict = Depends(obter_usuario_autenticado),
    antes_de: Annotated[int | None, Query(gt=0)] = None,
    depois_de: Annotated[int | None, Query(ge=0)] = None,
    limite: Annotated[int, Query(ge=1, le=100)] = 50
):
    if antes_de is not None and depois_de is not None:
        raise HTTPException(
            422, "Cursores incompat?veis."
        )

    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)
            autorizar_chat(cursor, id_chat, candidato)

            sql = """
                SELECT id_mensagem, id_remetente,
                       conteudo, enviada_em, lida_em
                FROM mensagens_candidatos
                WHERE id_chat = %s
            """

            parametros = [id_chat]

            if antes_de is not None:
                sql += " AND id_mensagem < %s"
                parametros.append(antes_de)

            if depois_de is not None:
                sql += " AND id_mensagem > %s"
                parametros.append(depois_de)

            sql += (
                " ORDER BY id_mensagem ASC"
                if depois_de is not None
                else " ORDER BY id_mensagem DESC"
            )

            sql += " LIMIT %s"
            parametros.append(limite + 1)

            cursor.execute(sql, tuple(parametros))

            registros = cursor.fetchall()
            tem_mais = len(registros) > limite
            registros = registros[:limite]

            if depois_de is None:
                registros.reverse()

            for mensagem in registros:
                mensagem["minha"] = (
                    mensagem["id_remetente"] == candidato
                )
            cursor.execute("""
                SELECT COALESCE(MAX(id_mensagem), 0) AS ultimo
                FROM mensagens_candidatos
                WHERE id_chat = %s
                  AND id_remetente = %s
                  AND lida_em IS NOT NULL
            """, (id_chat, candidato))

            leitura = cursor.fetchone() or {}

            return {
                "ultimo_lido_destinatario": int(
                    leitura.get("ultimo") or 0
                ),
                "items": registros,
                "tem_mais": tem_mais,
                "primeiro_id": (
                    registros[0]["id_mensagem"]
                    if registros else None
                ),
                "ultimo_id": (
                    registros[-1]["id_mensagem"]
                    if registros else None
                )
            }

    except Error:
        raise banco_indisponivel()


@router.patch("/conversas/{id_chat}/leitura")
def marcar_leitura(
    id_chat: Id,
    ate_id: Annotated[int, Query(gt=0)],
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)
            autorizar_chat(cursor, id_chat, candidato)

            cursor.execute("""
                SELECT id_mensagem
                FROM mensagens_candidatos
                WHERE id_chat = %s
                  AND id_mensagem = %s
            """, (id_chat, ate_id))

            if not cursor.fetchone():
                raise HTTPException(
                    404, "Mensagem nao encontrada."
                )


            # EI2-SYNC-SOCIAL-NOTIFICATION-READ

            cursor.execute("""
                UPDATE notificacoes_ws n
                JOIN mensagens_candidatos m
                    ON m.id_mensagem = n.referencia_id
                SET n.lida = 1,
                    n.lida_em = NOW()
                WHERE n.id_usuario = %s
                  AND n.tipo_evento = 'NOVA_MENSAGEM_SOCIAL'
                  AND n.lida = 0
                  AND m.id_chat = %s
                  AND m.id_remetente != %s
                  AND m.id_mensagem <= %s
            """, (
                int(token["sub"]),
                id_chat,
                candidato,
                ate_id
            ))

            cursor.execute("""
                UPDATE mensagens_candidatos
                SET lida_em = NOW()
                WHERE id_chat = %s
                  AND id_remetente != %s
                  AND id_mensagem <= %s
                  AND lida_em IS NULL
            """, (id_chat, candidato, ate_id))

            return {"marcadas": cursor.rowcount}

    except Error:
        raise banco_indisponivel()

@router.get("/contador")
def contar_mensagens_sociais(
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)

            cursor.execute("""
                SELECT COUNT(*) AS total
                FROM mensagens_candidatos m
                JOIN chat_candidatos ch
                    ON ch.id_chat = m.id_chat
                JOIN conexoes co
                    ON co.id_conexao = ch.id_conexao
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
                  AND co.status = 'aceita'
                  AND m.id_remetente = c.id_candidato
                  AND m.lida_em IS NULL
                  AND u.ativo = 1
                  AND u.deletado_em IS NULL
            """, (
                candidato,
                candidato,
                candidato
            ))

            return {
                "nao_lidas": int(cursor.fetchone()["total"])
            }

    except Error:
        raise banco_indisponivel()



# MURILO V23 - ANEXOS SOCIAIS

from chat.anexos_storage import (
    listar_anexos as listar_arquivos_chat,
    baixar_anexo as baixar_arquivo_chat,
)


@router.get("/conversas/{id_chat}/anexos")
def consultar_anexos_social(
    id_chat: Id,
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)

            autorizar_chat(
                cursor, id_chat, candidato
            )

            return listar_arquivos_chat(
                cursor, "social", id_chat
            )

    except Error:
        raise banco_indisponivel()


@router.get("/conversas/{id_chat}/anexos/{id_mensagem}")
def download_anexo_social(
    id_chat: Id,
    id_mensagem: Id,
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)

            autorizar_chat(
                cursor, id_chat, candidato
            )

            return baixar_arquivo_chat(
                cursor, "social", id_chat, id_mensagem
            )

    except Error:
        raise banco_indisponivel()



# MURILO V23 - UPLOAD SOCIAL

from fastapi import UploadFile, File, Form

from chat.anexos_storage import (
    preparar_arquivo,
    verificar_cota,
    gravar_anexo,
)


@router.post("/conversas/{id_chat}/anexos")
def enviar_anexo_social(
    id_chat: Id,
    arquivo: UploadFile = File(...),
    uuid_cliente: UUID = Form(...),
    token: dict = Depends(obter_usuario_autenticado)
):
    uuid = str(uuid_cliente)

    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)
            autorizar_chat(cursor, id_chat, candidato)

        dados = preparar_arquivo(arquivo)

        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)
            autorizar_chat(cursor, id_chat, candidato)

            cursor.execute("""
                SELECT m.id_mensagem, a.nome_original,
                       a.mime_type, a.tamanho_bytes,
                       a.dados_arquivo
                FROM mensagens_candidatos m
                LEFT JOIN chat_social_anexos a
                    ON a.id_mensagem = m.id_mensagem
                WHERE m.id_chat = %s
                  AND m.id_remetente = %s
                  AND m.uuid_cliente = %s
                FOR UPDATE
            """, (id_chat, candidato, uuid))

            existente = cursor.fetchone()

            if existente:
                if (
                    existente["dados_arquivo"] is None
                    or existente["nome_original"] != dados["nome"]
                    or bytes(existente["dados_arquivo"]) != dados["dados"]
                ):
                    raise HTTPException(
                        409, "UUID ja utilizado."
                    )

                existente.pop("dados_arquivo")
                return {**existente, "criado": False}

            verificar_cota(
                cursor, "social", id_chat,
                dados["tamanho_bytes"]
            )

            cursor.execute("""
                INSERT INTO mensagens_candidatos (
                    id_chat, id_remetente,
                    conteudo, uuid_cliente
                )
                VALUES (%s, %s, %s, %s)
            """, (
                id_chat, candidato,
                dados["nome"], uuid
            ))

            id_mensagem = cursor.lastrowid

            resultado = gravar_anexo(
                cursor, "social", id_mensagem, dados
            )

            cursor.execute("""
                INSERT INTO notificacoes_ws (
                    id_usuario,
                    tipo_evento,
                    referencia_id,
                    mensagem
                )
                SELECT
                    u.id_usuario,
                    'NOVA_MENSAGEM_SOCIAL',
                    %s,
                    'Voce recebeu um arquivo.'
                FROM chat_candidatos ch
                JOIN conexoes co
                    ON co.id_conexao = ch.id_conexao
                JOIN candidatos c
                    ON c.id_candidato = CASE
                        WHEN co.id_solicitante = %s
                        THEN co.id_destinatario
                        ELSE co.id_solicitante
                    END
                JOIN usuarios u
                    ON u.id_usuario = c.id_usuario
                LEFT JOIN preferencias_notificacoes p
                    ON p.id_usuario = u.id_usuario
                WHERE ch.id_chat = %s
                  AND (
                    co.id_solicitante = %s
                    OR co.id_destinatario = %s
                  )
                  AND co.status = 'aceita'
                  AND u.ativo = 1
                  AND u.deletado_em IS NULL
                  AND COALESCE(p.mensagens, 1) = 1
            """, (
                id_mensagem, candidato, id_chat,
                candidato, candidato
            ))

            return {**resultado, "criado": True}

    except Error:
        raise banco_indisponivel()



# MURILO V24 - PRESENCA SOCIAL

from chat.presenca_service import consultar_presenca


@router.get("/conversas/{id_chat}/presenca")
def consultar_presenca_social(
    id_chat: Id,
    token: dict = Depends(obter_usuario_autenticado)
):
    try:
        with banco_conexoes() as cursor:
            candidato = candidato_conexao(cursor, token)

            chat = autorizar_chat(
                cursor, id_chat, candidato
            )

            cursor.execute("""
                SELECT c.id_usuario
                FROM conexoes co
                JOIN candidatos c
                  ON c.id_candidato = CASE
                    WHEN co.id_solicitante = %s
                    THEN co.id_destinatario
                    ELSE co.id_solicitante
                  END
                WHERE co.id_conexao = %s
                  AND co.status = 'aceita'
                  AND (
                    co.id_solicitante = %s
                    OR co.id_destinatario = %s
                  )
            """, (
                candidato,
                chat["id_conexao"],
                candidato,
                candidato
            ))

            participante = cursor.fetchone()

            if not participante:
                raise HTTPException(
                    404, "Participante indisponivel."
                )

            return consultar_presenca(
                cursor, participante["id_usuario"]
            )

    except Error:
        raise banco_indisponivel()

# V37.1 - SOCIAL LIST PRESENCE

# V39.7 - SOCIAL READ RECEIPTS
