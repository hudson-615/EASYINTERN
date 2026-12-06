from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, Query

from usuarios.routes import obter_usuario_autenticado
from chat.schemas import CriarConversa, EnviarMensagem
from chat.service import (
    banco_chat,
    identificar_usuario,
    obter_candidatura_autorizada,
)

router = APIRouter(prefix="/api/chat", tags=["Chat"])


@router.post("/conversas")
def criar_conversa(
    dados: CriarConversa,
    token: dict = Depends(obter_usuario_autenticado)
):
    id_usuario = identificar_usuario(token)

    with banco_chat() as (conn, cursor):
        candidatura = obter_candidatura_autorizada(
            cursor, dados.id_candidatura, id_usuario
        )

        cursor.execute('''
            SELECT id_chat, status, expira_em
            FROM chats
            WHERE id_candidatura = %s
            FOR UPDATE
        ''', (dados.id_candidatura,))

        existente = cursor.fetchone()

        if existente:
            return {**existente, "criado": False}

        if candidatura["status"] == "Reprovado":
            raise HTTPException(409, "Candidatura encerrada.")

        cursor.execute('''
            INSERT INTO chats (
                id_candidatura, status, expira_em
            )
            VALUES (
                %s, 'Aberto',
                DATE_ADD(NOW(), INTERVAL 30 DAY)
            )
        ''', (dados.id_candidatura,))

        id_chat = cursor.lastrowid

        cursor.executemany('''
            INSERT INTO chat_participantes (
                id_chat, id_usuario
            )
            VALUES (%s, %s)
        ''', [
            (id_chat, candidatura["usuario_candidato"]),
            (id_chat, candidatura["usuario_empresa"]),
        ])

        cursor.execute('''
            SELECT id_chat, status, expira_em
            FROM chats
            WHERE id_chat = %s
        ''', (id_chat,))

        resultado = cursor.fetchone()
        conn.commit()

        return {**resultado, "criado": True}


@router.get("/conversas")
def listar_conversas(
    token: dict = Depends(obter_usuario_autenticado),
    pagina: Annotated[int, Query(ge=1)] = 1,
    limite: Annotated[int, Query(ge=1, le=100)] = 20
):
    id_usuario = identificar_usuario(token)

    with banco_chat() as (conn, cursor):
        base_sql = '''
            FROM chats ch
            JOIN chat_participantes p
                ON p.id_chat = ch.id_chat
            JOIN candidaturas ca
                ON ca.id_candidatura = ch.id_candidatura
            JOIN candidatos c
                ON c.id_candidato = ca.id_candidato
            JOIN vagas v
                ON v.id_vaga = ca.id_vaga
            JOIN empresas e
                ON e.id_empresa = v.id_empresa
            JOIN usuarios uc
                ON uc.id_usuario = c.id_usuario
                AND uc.ativo = 1
                AND uc.deletado_em IS NULL
            JOIN usuarios ue
                ON ue.id_usuario = e.id_usuario
                AND ue.ativo = 1
                AND ue.deletado_em IS NULL

            LEFT JOIN chat_chamadas atividade_chamada
              ON atividade_chamada.id_chamada = (
                SELECT ach.id_chamada FROM chat_chamadas ach
                WHERE ach.modalidade = 'empresa' AND ach.id_chat = ch.id_chat
                  AND ach.status IN ('expirada', 'recusada', 'cancelada', 'encerrada')
                  AND ((ach.id_usuario_origem = p.id_usuario AND ach.id_usuario_destino = CASE WHEN p.id_usuario = c.id_usuario THEN e.id_usuario ELSE c.id_usuario END)
                    OR (ach.id_usuario_destino = p.id_usuario AND ach.id_usuario_origem = CASE WHEN p.id_usuario = c.id_usuario THEN e.id_usuario ELSE c.id_usuario END))
                ORDER BY COALESCE(ach.encerrada_em, ach.criada_em) DESC, ach.id_chamada DESC LIMIT 1
              )
            LEFT JOIN chat_presenca cp
                ON cp.id_usuario = CASE
                    WHEN c.id_usuario = p.id_usuario
                    THEN e.id_usuario
                    ELSE c.id_usuario
                END
                AND cp.versao_sessao = CASE
                    WHEN c.id_usuario = p.id_usuario
                    THEN ue.versao_sessao
                    ELSE uc.versao_sessao
                END
            WHERE p.id_usuario = %s
              AND (
                  c.id_usuario = %s
                  OR e.id_usuario = %s
              )
        '''

        parametros = (
            id_usuario, id_usuario, id_usuario
        )

        cursor.execute(
            "SELECT COUNT(*) AS total " + base_sql,
            parametros
        )

        total = int(cursor.fetchone()["total"])

        cursor.execute('''
            SELECT
                ch.id_chat,
                ch.id_candidatura,
                ch.status,
                ch.expira_em,
                ch.expira_em <= NOW() AS expirado,
                ch.criado_em,
                ca.status AS status_candidatura,
                v.titulo AS vaga_titulo,
                v.id_vaga,
                v.modalidade AS vaga_modalidade,
                v.nivel AS vaga_nivel,
                (
                    SELECT LEFT(m.conteudo, 160)
                    FROM mensagens m
                    WHERE m.id_chat = ch.id_chat
                    ORDER BY m.id_mensagem DESC
                    LIMIT 1
                ) AS ultima_mensagem,
                (
                    SELECT m.enviada_em
                    FROM mensagens m
                    WHERE m.id_chat = ch.id_chat
                    ORDER BY m.id_mensagem DESC
                    LIMIT 1
                ) AS ultima_mensagem_em,
                COALESCE(atividade_chamada.encerrada_em, atividade_chamada.criada_em) AS ultima_chamada_em,
                atividade_chamada.id_chamada AS ultima_chamada_id,
                atividade_chamada.tipo AS ultima_chamada_tipo,
                atividade_chamada.status AS ultima_chamada_status,
                (atividade_chamada.id_usuario_origem = p.id_usuario) AS ultima_chamada_minha,
                (
                    SELECT COUNT(*)
                    FROM mensagens m
                    WHERE m.id_chat = ch.id_chat
                      AND m.id_remetente <> p.id_usuario
                      AND m.id_mensagem > p.ultima_mensagem_lida
                ) AS nao_lidas,
                CASE
                    WHEN c.id_usuario = p.id_usuario
                    THEN COALESCE(
                        NULLIF(e.nome_fantasia, ''),
                        e.razao_social
                    )
                    ELSE c.nome_completo
                END AS participante_nome,
                CASE
                    WHEN cp.ultima_atividade IS NULL
                        THEN 'offline'
                    WHEN TIMESTAMPDIFF(
                        SECOND,
                        cp.ultima_atividade,
                        UTC_TIMESTAMP(3)
                    ) <= 60 THEN 'online'
                    WHEN TIMESTAMPDIFF(
                        SECOND,
                        cp.ultima_atividade,
                        UTC_TIMESTAMP(3)
                    ) <= 300 THEN 'ausente'
                    ELSE 'offline'
                END AS presenca
        ''' + base_sql + '''
            ORDER BY GREATEST(COALESCE(
                (
                    SELECT MAX(m.enviada_em)
                    FROM mensagens m
                    WHERE m.id_chat = ch.id_chat
                ),
                ch.criado_em
            ), COALESCE(atividade_chamada.encerrada_em, atividade_chamada.criada_em, ch.criado_em)) DESC, ch.id_chat DESC
            LIMIT %s OFFSET %s
        ''', (
            *parametros,
            limite,
            (pagina - 1) * limite
        ))

        return {
            "items": cursor.fetchall(),
            "total": total,
            "pagina": pagina,
            "limite": limite,
            "total_paginas": (total + limite - 1) // limite,
            "tem_proxima": pagina * limite < total,
        }



from mysql.connector import IntegrityError
from chat.service import (
    obter_chat_autorizado,
    verificar_chat_aberto,
)


@router.post("/conversas/{id_chat}/mensagens")
def enviar_mensagem(
    id_chat: int,
    dados: EnviarMensagem,
    token: dict = Depends(obter_usuario_autenticado)
):
    id_usuario = identificar_usuario(token)
    uuid = str(dados.uuid_cliente)

    with banco_chat() as (conn, cursor):
        chat = obter_chat_autorizado(
            cursor, id_chat, id_usuario, bloquear=True
        )

        cursor.execute('''
            SELECT id_mensagem, id_chat, id_remetente,
                   conteudo, tipo, enviada_em
            FROM mensagens
            WHERE uuid_cliente = %s
              AND id_chat = %s
              AND id_remetente = %s
        ''', (uuid, id_chat, id_usuario))

        existente = cursor.fetchone()

        if existente:
            if existente["conteudo"] != dados.conteudo:
                raise HTTPException(409, "UUID ja utilizado.")

            return {**existente, "criado": False}

        verificar_chat_aberto(chat)

        destinatario = (
            chat["usuario_empresa"]
            if id_usuario == chat["usuario_candidato"]
            else chat["usuario_candidato"]
        )

        cursor.execute('''
            SELECT u.id_usuario
            FROM usuarios u
            JOIN chat_participantes p
                ON p.id_usuario = u.id_usuario
            WHERE p.id_chat = %s
              AND u.id_usuario = %s
              AND u.ativo = 1
              AND u.deletado_em IS NULL
            FOR UPDATE
        ''', (id_chat, destinatario))

        if not cursor.fetchone():
            raise HTTPException(409, "Destinatario indisponivel.")

        try:
            cursor.execute('''
                INSERT INTO mensagens (
                    id_chat, id_remetente, conteudo,
                    tipo, uuid_cliente
                )
                VALUES (%s, %s, %s, 'texto', %s)
            ''', (
                id_chat,
                id_usuario,
                dados.conteudo,
                uuid
            ))

        except IntegrityError as erro:
            if erro.errno == 1062:
                raise HTTPException(409, "UUID ja utilizado.")
            raise

        id_mensagem = cursor.lastrowid

        cursor.execute('''
            INSERT INTO notificacoes_ws (
                id_usuario, tipo_evento,
                referencia_id, mensagem
            )
            VALUES (
                %s, 'NOVA_MENSAGEM',
                %s, 'Voce recebeu uma nova mensagem.'
            )
        ''', (destinatario, id_mensagem))

        cursor.execute('''
            SELECT id_mensagem, id_chat,
                   id_remetente, conteudo,
                   tipo, enviada_em
            FROM mensagens
            WHERE id_mensagem = %s
        ''', (id_mensagem,))

        resultado = cursor.fetchone()

        conn.commit()

        return {**resultado, "criado": True}


@router.get("/conversas/{id_chat}/mensagens")
def listar_mensagens(
    id_chat: int,
    token: dict = Depends(obter_usuario_autenticado),
    antes_de: Annotated[int | None, Query(gt=0)] = None,
    depois_de: Annotated[int | None, Query(ge=0)] = None,
    limite: Annotated[int, Query(ge=1, le=100)] = 50
):
    id_usuario = identificar_usuario(token)

    if antes_de is not None and depois_de is not None:
        raise HTTPException(422, "Cursores incompat?veis.")

    with banco_chat() as (conn, cursor):
        chat = obter_chat_autorizado(cursor, id_chat, id_usuario)

        sql = '''
            SELECT id_mensagem, id_chat,
                   id_remetente, conteudo,
                   tipo, enviada_em
            FROM mensagens
            WHERE id_chat = %s
        '''

        parametros = [id_chat]

        if antes_de is not None:
            sql += " AND id_mensagem < %s"
            parametros.append(antes_de)

        if depois_de is not None:
            sql += " AND id_mensagem > %s"
            parametros.append(depois_de)

        if depois_de is not None:
            sql += " ORDER BY id_mensagem ASC"
        else:
            sql += " ORDER BY id_mensagem DESC"

        sql += " LIMIT %s"
        parametros.append(limite + 1)

        cursor.execute(sql, tuple(parametros))
        registros = cursor.fetchall()

        tem_mais = len(registros) > limite
        registros = registros[:limite]

        if depois_de is None:
            registros.reverse()

        for registro in registros:
            registro["minha"] = (
                registro["id_remetente"] == id_usuario
            )

        destinatario = (
            chat["usuario_empresa"]
            if id_usuario == chat["usuario_candidato"]
            else chat["usuario_candidato"]
        )

        cursor.execute('''
            SELECT ultima_mensagem_lida
            FROM chat_participantes
            WHERE id_chat = %s
              AND id_usuario = %s
        ''', (id_chat, destinatario))

        leitura = cursor.fetchone() or {}

        ultimo_lido = int(
            leitura.get("ultima_mensagem_lida") or 0
        )

        for registro in registros:
            registro["lida"] = (
                registro["minha"] and
                registro["id_mensagem"] <= ultimo_lido
            )

        return {
            "ultimo_lido_destinatario": ultimo_lido,
            "items": registros,
            "tem_mais": tem_mais,
            "primeiro_id": (
                registros[0]["id_mensagem"]
                if registros else None
            ),
            "ultimo_id": (
                registros[-1]["id_mensagem"]
                if registros else None
            ),
        }


@router.patch("/conversas/{id_chat}/leitura")
def marcar_leitura(
    id_chat: int,
    ate_id: Annotated[int, Query(gt=0)],
    token: dict = Depends(obter_usuario_autenticado)
):
    id_usuario = identificar_usuario(token)

    with banco_chat() as (conn, cursor):
        obter_chat_autorizado(
            cursor, id_chat, id_usuario, bloquear=True
        )

        cursor.execute('''
            SELECT id_mensagem
            FROM mensagens
            WHERE id_chat = %s
              AND id_mensagem = %s
        ''', (id_chat, ate_id))

        if not cursor.fetchone():
            raise HTTPException(404, "Mensagem nao encontrada.")

        cursor.execute('''
            UPDATE notificacoes_ws n
            JOIN mensagens m
                ON m.id_mensagem = n.referencia_id
            SET n.lida = 1,
                n.lida_em = NOW()
            WHERE n.id_usuario = %s
              AND n.tipo_evento = 'NOVA_MENSAGEM'
              AND n.lida = 0
              AND m.id_chat = %s
              AND m.id_mensagem <= %s
        ''', (id_usuario, id_chat, ate_id))

        quantidade = cursor.rowcount

        cursor.execute('''
            UPDATE chat_participantes
            SET ultima_leitura_em = NOW(),
                ultima_mensagem_lida = GREATEST(
                    ultima_mensagem_lida, %s
                )
            WHERE id_chat = %s
              AND id_usuario = %s
        ''', (ate_id, id_chat, id_usuario))

        conn.commit()

        return {
            "mensagem": "Leitura registrada.",
            "notificacoes_lidas": quantidade
        }



# V43.03 - UNREAD MESSAGES

@router.get("/contador")
def contar_mensagens_empresariais(
    token: dict = Depends(obter_usuario_autenticado)
):
    id_usuario = identificar_usuario(token)

    with banco_chat() as (conn, cursor):
        cursor.execute("""
            SELECT COUNT(*) AS total
            FROM mensagens m
            JOIN chats ch
                ON ch.id_chat = m.id_chat
            JOIN chat_participantes p
                ON p.id_chat = ch.id_chat
            JOIN candidaturas ca
                ON ca.id_candidatura = ch.id_candidatura
            JOIN candidatos c
                ON c.id_candidato = ca.id_candidato
            JOIN vagas v ON v.id_vaga = ca.id_vaga
            JOIN empresas e
                ON e.id_empresa = v.id_empresa
            JOIN usuarios uc
                ON uc.id_usuario = c.id_usuario
            JOIN usuarios ue
                ON ue.id_usuario = e.id_usuario
            WHERE p.id_usuario = %s
              AND m.id_remetente <> p.id_usuario
              AND m.id_mensagem > p.ultima_mensagem_lida
              AND (
                  c.id_usuario = p.id_usuario
                  OR e.id_usuario = p.id_usuario
              )
              AND uc.ativo = 1
              AND uc.deletado_em IS NULL
              AND ue.ativo = 1
              AND ue.deletado_em IS NULL
        """, (id_usuario,))

        resultado = cursor.fetchone()

        return {
            "nao_lidas": int(resultado["total"])
        }


@router.get("/notificacoes")
def listar_notificacoes(
    token: dict = Depends(obter_usuario_autenticado),
    apenas_nao_lidas: bool = True,
    limite: Annotated[int, Query(ge=1, le=100)] = 50
):
    id_usuario = identificar_usuario(token)

    with banco_chat() as (conn, cursor):
        sql = '''
            SELECT
                n.id_notificacao,
                n.referencia_id AS id_mensagem,
                m.id_chat,
                n.mensagem,
                n.lida,
                n.criado_em
            FROM notificacoes_ws n
            JOIN mensagens m
                ON m.id_mensagem = n.referencia_id
            JOIN chats ch
                ON ch.id_chat = m.id_chat
            JOIN chat_participantes p
                ON p.id_chat = ch.id_chat
                AND p.id_usuario = n.id_usuario
            JOIN candidaturas ca
                ON ca.id_candidatura = ch.id_candidatura
            JOIN candidatos c
                ON c.id_candidato = ca.id_candidato
            JOIN vagas v ON v.id_vaga = ca.id_vaga
            JOIN empresas e ON e.id_empresa = v.id_empresa
            JOIN usuarios uc
                ON uc.id_usuario = c.id_usuario
                AND uc.ativo = 1
                AND uc.deletado_em IS NULL
            JOIN usuarios ue
                ON ue.id_usuario = e.id_usuario
                AND ue.ativo = 1
                AND ue.deletado_em IS NULL
            WHERE n.id_usuario = %s
              AND n.tipo_evento = 'NOVA_MENSAGEM'
              AND (
                  c.id_usuario = n.id_usuario
                  OR e.id_usuario = n.id_usuario
              )
        '''

        if apenas_nao_lidas:
            sql += " AND n.lida = 0"

        sql += " ORDER BY n.id_notificacao DESC LIMIT %s"

        cursor.execute(sql, (id_usuario, limite))

        return cursor.fetchall()


from typing import Literal
from pydantic import BaseModel, ConfigDict


class AlterarStatusChat(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["bloqueado", "encerrado"]


@router.patch("/conversas/{id_chat}/status")
def alterar_status_chat(
    id_chat: int,
    dados: AlterarStatusChat,
    token: dict = Depends(obter_usuario_autenticado)
):
    id_usuario = identificar_usuario(token)

    with banco_chat() as (conn, cursor):
        chat = obter_chat_autorizado(
            cursor, id_chat, id_usuario, bloquear=True
        )

        novo_status = {
            "bloqueado": "Bloqueado",
            "encerrado": "Encerrado"
        }[dados.status]

        atual = chat["status"]

        if atual == novo_status:
            return {
                "id_chat": id_chat,
                "status": atual,
                "alterado": False
            }

        if atual == "Encerrado":
            raise HTTPException(
                409, "Conversa ja encerrada."
            )

        if novo_status == "Bloqueado":
            cursor.execute('''
                UPDATE chats
                SET status = 'Bloqueado',
                    bloqueado_em = NOW(),
                    motivo_bloqueio = 'Bloqueado por participante'
                WHERE id_chat = %s
            ''', (id_chat,))

        else:
            cursor.execute('''
                UPDATE chats
                SET status = 'Encerrado'
                WHERE id_chat = %s
            ''', (id_chat,))

        conn.commit()

        return {
            "id_chat": id_chat,
            "status": novo_status,
            "alterado": True
        }

# MURILO - CHAT PARTICIPANT PROFILE V12

from chat.service import obter_chat_autorizado

@router.get("/conversas/{id_chat}/perfil-empresa")
def perfil_empresa_conversa(
    id_chat: int,
    token: dict = Depends(obter_usuario_autenticado)
):
    id_usuario = identificar_usuario(token)

    with banco_chat() as (conn, cursor):
        chat = obter_chat_autorizado(
            cursor, id_chat, id_usuario
        )

        if chat["usuario_candidato"] != id_usuario:
            raise HTTPException(403, "Acesso nao permitido.")

        cursor.execute("""
            SELECT
                e.id_empresa,
                COALESCE(
                    NULLIF(e.nome_fantasia, ''),
                    e.razao_social
                ) AS nome,
                e.descricao,
                e.setor,
                e.cidade,
                e.uf,
                (e.foto_perfil IS NOT NULL) AS tem_foto
            FROM empresas e
            JOIN usuarios u
                ON u.id_usuario = e.id_usuario
            WHERE e.id_usuario = %s
              AND u.ativo = 1
              AND u.deletado_em IS NULL
        """, (chat["usuario_empresa"],))

        perfil = cursor.fetchone()

        if not perfil:
            raise HTTPException(404, "Empresa indisponivel.")

        return perfil


@router.get("/conversas/{id_chat}/foto-empresa")
def foto_empresa_conversa(
    id_chat: int,
    token: dict = Depends(obter_usuario_autenticado)
):
    from fastapi.responses import Response
    from social.imagens_routes import caminho_imagem

    id_usuario = identificar_usuario(token)

    with banco_chat() as (conn, cursor):
        chat = obter_chat_autorizado(
            cursor, id_chat, id_usuario
        )

        if chat["usuario_candidato"] != id_usuario:
            raise HTTPException(403, "Acesso nao permitido.")

        cursor.execute("""
            SELECT e.foto_perfil
            FROM empresas e
            JOIN usuarios u
                ON u.id_usuario = e.id_usuario
            WHERE e.id_usuario = %s
              AND u.ativo = 1
              AND u.deletado_em IS NULL
        """, (chat["usuario_empresa"],))

        registro = cursor.fetchone()

        if not registro:
            raise HTTPException(404, "Imagem indisponivel.")

        caminho = caminho_imagem(registro["foto_perfil"])

        if not caminho or caminho.is_symlink() or not caminho.is_file():
            raise HTTPException(404, "Imagem indisponivel.")

        try:
            dados = caminho.read_bytes()
        except OSError:
            raise HTTPException(404, "Imagem indisponivel.")

        return Response(
            content=dados,
            media_type="image/webp",
            headers={
                "Cache-Control": "private, no-store",
                "X-Content-Type-Options": "nosniff"
            }
        )



# MURILO V23 - ANEXOS EMPRESARIAIS

from chat.anexos_storage import (
    listar_anexos as listar_arquivos_chat,
    baixar_anexo as baixar_arquivo_chat,
)


@router.get("/conversas/{id_chat}/anexos")
def consultar_anexos_empresa(
    id_chat: int,
    token: dict = Depends(obter_usuario_autenticado)
):
    usuario = identificar_usuario(token)

    with banco_chat() as (conn, cursor):
        obter_chat_autorizado(cursor, id_chat, usuario)

        return listar_arquivos_chat(
            cursor, "empresa", id_chat
        )


@router.get("/conversas/{id_chat}/anexos/{id_mensagem}")
def download_anexo_empresa(
    id_chat: int,
    id_mensagem: int,
    token: dict = Depends(obter_usuario_autenticado)
):
    usuario = identificar_usuario(token)

    with banco_chat() as (conn, cursor):
        obter_chat_autorizado(cursor, id_chat, usuario)

        return baixar_arquivo_chat(
            cursor, "empresa", id_chat, id_mensagem
        )



# MURILO V23 - UPLOAD EMPRESARIAL

from uuid import UUID
from fastapi import UploadFile, File, Form

from chat.anexos_storage import (
    preparar_arquivo,
    verificar_cota,
    gravar_anexo,
)


@router.post("/conversas/{id_chat}/anexos")
def enviar_anexo_empresa(
    id_chat: int,
    arquivo: UploadFile = File(...),
    uuid_cliente: UUID = Form(...),
    token: dict = Depends(obter_usuario_autenticado)
):
    usuario = identificar_usuario(token)
    uuid = str(uuid_cliente)

    with banco_chat() as (conn, cursor):
        obter_chat_autorizado(cursor, id_chat, usuario)

    dados = preparar_arquivo(arquivo)

    with banco_chat() as (conn, cursor):
        chat = obter_chat_autorizado(
            cursor, id_chat, usuario, bloquear=True
        )

        verificar_chat_aberto(chat)

        cursor.execute("""
            SELECT m.id_mensagem, a.nome_original,
                   a.mime_type, a.tamanho_bytes,
                   a.dados_arquivo
            FROM mensagens m
            LEFT JOIN chat_anexos a
                ON a.id_mensagem = m.id_mensagem
            WHERE m.id_chat = %s
              AND m.id_remetente = %s
              AND m.uuid_cliente = %s
        """, (id_chat, usuario, uuid))

        existente = cursor.fetchone()

        if existente:
            if (
                existente["dados_arquivo"] is None
                or existente["nome_original"] != dados["nome"]
                or bytes(existente["dados_arquivo"]) != dados["dados"]
            ):
                raise HTTPException(409, "UUID ja utilizado.")

            existente.pop("dados_arquivo")
            return {**existente, "criado": False}

        verificar_cota(
            cursor, "empresa", id_chat,
            dados["tamanho_bytes"]
        )

        destinatario = (
            chat["usuario_empresa"]
            if usuario == chat["usuario_candidato"]
            else chat["usuario_candidato"]
        )

        cursor.execute("""
            SELECT u.id_usuario
            FROM usuarios u
            JOIN chat_participantes p
                ON p.id_usuario = u.id_usuario
            WHERE p.id_chat = %s
              AND u.id_usuario = %s
              AND u.ativo = 1
              AND u.deletado_em IS NULL
            FOR UPDATE
        """, (id_chat, destinatario))

        if not cursor.fetchone():
            raise HTTPException(
                409, "Destinatario indisponivel."
            )

        tipo = (
            "imagem"
            if dados["mime_type"].startswith("image/")
            else "arquivo"
        )

        try:
            cursor.execute("""
                INSERT INTO mensagens (
                    id_chat, id_remetente,
                    conteudo, tipo, uuid_cliente
                )
                VALUES (%s, %s, %s, %s, %s)
            """, (
                id_chat, usuario, dados["nome"],
                tipo, uuid
            ))
        except IntegrityError as erro:
            if erro.errno == 1062:
                raise HTTPException(
                    409, "UUID ja utilizado."
                ) from erro
            raise

        id_mensagem = cursor.lastrowid

        resultado = gravar_anexo(
            cursor, "empresa", id_mensagem, dados
        )

        cursor.execute("""
            INSERT INTO notificacoes_ws (
                id_usuario, tipo_evento,
                referencia_id, mensagem
            )
            VALUES (
                %s, 'NOVA_MENSAGEM', %s,
                'Voce recebeu um arquivo.'
            )
        """, (destinatario, id_mensagem))

        conn.commit()

        return {**resultado, "criado": True}



# MURILO V24 - PRESENCA EMPRESARIAL

from chat.presenca_service import consultar_presenca


@router.get("/conversas/{id_chat}/presenca")
def consultar_presenca_empresa(
    id_chat: int,
    token: dict = Depends(obter_usuario_autenticado)
):
    usuario = identificar_usuario(token)

    with banco_chat() as (conn, cursor):
        chat = obter_chat_autorizado(
            cursor, id_chat, usuario
        )

        participante = (
            chat["usuario_empresa"]
            if usuario == chat["usuario_candidato"]
            else chat["usuario_candidato"]
        )

        return consultar_presenca(
            cursor, participante
        )


# V32.2 - CHAT PARTICIPANT PHOTO

@router.get("/conversas/{id_chat}/foto-participante")
def foto_participante_conversa(
    id_chat: int,
    token: dict = Depends(obter_usuario_autenticado)
):
    from fastapi.responses import Response
    from social.imagens_routes import caminho_imagem

    usuario = identificar_usuario(token)

    with banco_chat() as (conn, cursor):
        chat = obter_chat_autorizado(
            cursor, id_chat, usuario
        )

        if usuario == chat["usuario_candidato"]:
            cursor.execute("""
                SELECT e.foto_perfil
                FROM empresas e
                JOIN usuarios u
                    ON u.id_usuario = e.id_usuario
                WHERE e.id_usuario = %s
                  AND u.ativo = 1
                  AND u.deletado_em IS NULL
            """, (chat["usuario_empresa"],))

        elif usuario == chat["usuario_empresa"]:
            cursor.execute("""
                SELECT c.foto_perfil
                FROM candidatos c
                JOIN usuarios u
                    ON u.id_usuario = c.id_usuario
                WHERE c.id_usuario = %s
                  AND u.ativo = 1
                  AND u.deletado_em IS NULL
            """, (chat["usuario_candidato"],))

        else:
            raise HTTPException(
                403, "Acesso nao permitido."
            )

        registro = cursor.fetchone()

    if not registro or not registro.get("foto_perfil"):
        raise HTTPException(
            404, "Imagem indisponivel."
        )

    try:
        caminho = caminho_imagem(
            registro["foto_perfil"]
        )

        if (
            not caminho
            or caminho.is_symlink()
            or not caminho.is_file()
        ):
            raise HTTPException(
                404, "Imagem indisponivel."
            )

        dados = caminho.read_bytes()

    except OSError:
        raise HTTPException(
            404, "Imagem indisponivel."
        )

    return Response(
        content=dados,
        media_type="image/webp",
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff"
        }
    )

# V37.3 - INTEGRATED LIST PRESENCE

# V39.4 - REAL READ RECEIPTS

# V42.8B - AUTHORIZED CHAT PHOTO
