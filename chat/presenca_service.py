from fastapi import HTTPException
from chat.service import banco_chat


def registrar_presenca(cursor, id_usuario, versao_sessao):
    cursor.execute("""
        SELECT versao_sessao
        FROM usuarios
        WHERE id_usuario = %s
          AND ativo = 1
          AND deletado_em IS NULL
        FOR UPDATE
    """, (id_usuario,))

    usuario = cursor.fetchone()

    if (
        not usuario
        or usuario["versao_sessao"] != versao_sessao
    ):
        raise HTTPException(
            401, "Sessao expirada ou revogada."
        )

    cursor.execute("""
        INSERT INTO chat_presenca (
            id_usuario,
            versao_sessao,
            ultima_atividade
        )
        VALUES (%s, %s, UTC_TIMESTAMP(3))
        ON DUPLICATE KEY UPDATE
            versao_sessao = %s,
            ultima_atividade = UTC_TIMESTAMP(3)
    """, (
        id_usuario,
        versao_sessao,
        versao_sessao
    ))


def atualizar_presenca(token):
    usuario = int(token["sub"])
    versao = token.get("versao_sessao")

    if type(versao) is not int or versao <= 0:
        raise HTTPException(401, "Sessao invalida.")

    with banco_chat() as (conn, cursor):
        registrar_presenca(cursor, usuario, versao)
        conn.commit()


def consultar_presenca(cursor, id_usuario):
    cursor.execute("""
        SELECT
            CASE
                WHEN p.ultima_atividade IS NULL
                    THEN 'offline'

                WHEN TIMESTAMPDIFF(
                    SECOND,
                    p.ultima_atividade,
                    UTC_TIMESTAMP(3)
                ) <= 60
                    THEN 'online'

                WHEN TIMESTAMPDIFF(
                    SECOND,
                    p.ultima_atividade,
                    UTC_TIMESTAMP(3)
                ) <= 300
                    THEN 'ausente'

                ELSE 'offline'
            END AS estado

        FROM usuarios u

        LEFT JOIN chat_presenca p
          ON p.id_usuario = u.id_usuario
         AND p.versao_sessao = u.versao_sessao

        WHERE u.id_usuario = %s
          AND u.ativo = 1
          AND u.deletado_em IS NULL
    """, (id_usuario,))

    registro = cursor.fetchone()

    return {
        "estado": registro["estado"]
        if registro else "offline"
    }
