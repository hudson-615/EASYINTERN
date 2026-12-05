from fastapi import HTTPException


TEMPO_CHAMANDO = 60
TEMPO_MAXIMO_CHAMADA = 7200

ESTADOS_ATIVOS = ("chamando", "aceita")


def bloquear_usuarios(cursor, origem, destino):
    if origem == destino:
        raise HTTPException(
            400, "Participantes invalidos."
        )

    cursor.execute("""
        SELECT id_usuario, versao_sessao
        FROM usuarios
        WHERE id_usuario IN (%s, %s)
          AND ativo = 1
          AND deletado_em IS NULL
        ORDER BY id_usuario
        FOR UPDATE
    """, tuple(sorted((origem, destino))))

    registros = cursor.fetchall()

    if len(registros) != 2:
        raise HTTPException(
            404, "Participante indisponivel."
        )


    return {
        r["id_usuario"]: r["versao_sessao"]
        for r in registros
    }


def validar_sessoes_chamada(cursor, chamada):
    cursor.execute("""
        SELECT id_usuario, versao_sessao
        FROM usuarios
        WHERE id_usuario IN (%s, %s)
          AND ativo = 1
          AND deletado_em IS NULL
        ORDER BY id_usuario
        FOR UPDATE
    """, (
        chamada["id_usuario_origem"],
        chamada["id_usuario_destino"]
    ))

    sessoes = {
        r["id_usuario"]: r["versao_sessao"]
        for r in cursor.fetchall()
    }

    return (
        sessoes.get(chamada["id_usuario_origem"])
            == chamada["versao_sessao_origem"]
        and
        sessoes.get(chamada["id_usuario_destino"])
            == chamada["versao_sessao_destino"]
    )


def expirar_chamadas(cursor, usuario):
    cursor.execute("""
        UPDATE chat_chamadas
        SET status = CASE
                WHEN status = 'chamando'
                    THEN 'expirada'
                ELSE 'encerrada'
            END,
            encerrada_em = NOW(3)
        WHERE (
            id_usuario_origem = %s
            OR id_usuario_destino = %s
        )
        AND (
            (
                status = 'chamando'
                AND criada_em <=
                    NOW(3) - INTERVAL 60 SECOND
            )
            OR
            (
                status = 'aceita'
                AND atendida_em <=
                    NOW(3) - INTERVAL 2 HOUR
            )
        )
    """, (usuario, usuario))



# V25.9 - LIMPEZA DE CHAMADAS

def limpar_chamadas_invalidas(cursor, usuario):
    cursor.execute("""
        UPDATE chat_chamadas ch
        JOIN usuarios uo
          ON uo.id_usuario = ch.id_usuario_origem
        JOIN usuarios ud
          ON ud.id_usuario = ch.id_usuario_destino
        SET ch.status = CASE
                WHEN ch.status = 'chamando'
                    THEN 'cancelada'
                ELSE 'encerrada'
            END,
            ch.encerrada_em = NOW(3)
        WHERE ch.status IN ('chamando', 'aceita')
          AND (
              ch.id_usuario_origem = %s
              OR ch.id_usuario_destino = %s
          )
          AND (
              uo.ativo <> 1
              OR ud.ativo <> 1
              OR uo.deletado_em IS NOT NULL
              OR ud.deletado_em IS NOT NULL
              OR uo.versao_sessao <> ch.versao_sessao_origem
              OR ud.versao_sessao <> ch.versao_sessao_destino
          )
    """, (usuario, usuario))

    cursor.execute("""
        DELETE s
        FROM chat_chamadas_sinais s
        JOIN chat_chamadas ch
          ON ch.id_chamada = s.id_chamada
        WHERE ch.status NOT IN ('chamando', 'aceita')
          AND (
              ch.id_usuario_origem = %s
              OR ch.id_usuario_destino = %s
          )
    """, (usuario, usuario))


def verificar_disponibilidade(cursor, origem, destino):
    cursor.execute("""
        SELECT id_chamada
        FROM chat_chamadas
        WHERE status IN ('chamando', 'aceita')
          AND (
              id_usuario_origem IN (%s, %s)
              OR id_usuario_destino IN (%s, %s)
          )
        LIMIT 1
        FOR UPDATE
    """, (origem, destino, origem, destino))

    if cursor.fetchone():
        raise HTTPException(
            409, "Um participante esta em chamada."
        )


def iniciar_chamada(
    cursor,
    modalidade,
    id_chat,
    origem,
    destino,
    tipo
):
    if modalidade not in ("empresa", "social"):
        raise HTTPException(
            400, "Modalidade invalida."
        )

    if tipo not in ("voz", "video"):
        raise HTTPException(
            400, "Tipo de chamada invalido."
        )

    sessoes = bloquear_usuarios(cursor, origem, destino)

    expirar_chamadas(cursor, origem)
    expirar_chamadas(cursor, destino)

    limpar_chamadas_invalidas(cursor, origem)
    limpar_chamadas_invalidas(cursor, destino)

    verificar_disponibilidade(
        cursor, origem, destino
    )

    cursor.execute("""
        INSERT INTO chat_chamadas (
            modalidade,
            id_chat,
            id_usuario_origem,
            id_usuario_destino,
            versao_sessao_origem,
            versao_sessao_destino,
            tipo,
            status
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s, 'chamando')
    """, (
        modalidade,
        id_chat,
        origem,
        destino,
        sessoes[origem],
        sessoes[destino],
        tipo
    ))

    return {
        "id_chamada": cursor.lastrowid,
        "status": "chamando",
        "tipo": tipo,
        "modalidade": modalidade,
        "id_chat": id_chat
    }


def obter_chamada(
    cursor,
    id_chamada,
    usuario,
    bloquear=False
):
    consulta = """
        SELECT
            id_chamada,
            modalidade,
            id_chat,
            id_usuario_origem,
            id_usuario_destino,
            versao_sessao_origem,
            versao_sessao_destino,
            tipo,
            status,
            criada_em,
            atendida_em,
            encerrada_em
        FROM chat_chamadas
        WHERE id_chamada = %s
          AND (
              id_usuario_origem = %s
              OR id_usuario_destino = %s
          )
    """

    if bloquear:
        consulta += " FOR UPDATE"

    cursor.execute(
        consulta,
        (id_chamada, usuario, usuario)
    )

    chamada = cursor.fetchone()

    if not chamada:
        raise HTTPException(
            404, "Chamada indisponivel."
        )

    return chamada


def validar_transicao(chamada, usuario, acao):
    origem = chamada["id_usuario_origem"]
    destino = chamada["id_usuario_destino"]
    estado = chamada["status"]

    if usuario not in (origem, destino):
        raise HTTPException(
            404, "Chamada indisponivel."
        )

    if acao in ("aceitar", "recusar"):
        if usuario != destino:
            raise HTTPException(
                403, "Acao nao autorizada."
            )

        if estado != "chamando":
            raise HTTPException(
                409, "Chamada nao esta pendente."
            )

        return (
            "aceita" if acao == "aceitar"
            else "recusada"
        )

    if acao == "cancelar":
        if usuario != origem:
            raise HTTPException(
                403, "Acao nao autorizada."
            )

        if estado != "chamando":
            raise HTTPException(
                409, "Chamada nao esta pendente."
            )

        return "cancelada"

    if acao == "encerrar":
        if estado != "aceita":
            raise HTTPException(
                409, "Chamada nao esta ativa."
            )

        return "encerrada"

    raise HTTPException(
        400, "Acao invalida."
    )


def alterar_chamada(
    cursor, id_chamada, usuario, acao
):
    expirar_chamadas(cursor, usuario)

    chamada = obter_chamada(
        cursor,
        id_chamada,
        usuario,
        bloquear=True
    )

    novo_estado = validar_transicao(
        chamada, usuario, acao
    )

    if novo_estado == "aceita":
        cursor.execute("""
            UPDATE chat_chamadas
            SET status = %s,
                atendida_em = NOW(3)
            WHERE id_chamada = %s
        """, (novo_estado, id_chamada))

    else:
        cursor.execute("""
            UPDATE chat_chamadas
            SET status = %s,
                encerrada_em = NOW(3)
            WHERE id_chamada = %s
        """, (novo_estado, id_chamada))

        cursor.execute("""
            DELETE FROM chat_chamadas_sinais
            WHERE id_chamada = %s
        """, (id_chamada,))

    return {
        "id_chamada": id_chamada,
        "status": novo_estado
    }
