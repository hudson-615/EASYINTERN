"""Armazenamento temporario de fluxos OAuth."""

import hashlib
import json
import secrets

from database.connection import conectar


def gerar_chave():
    return secrets.token_urlsafe(32)


def hash_chave(chave):
    return hashlib.sha256(
        chave.encode("ascii")
    ).hexdigest()


def salvar_fluxo(dados):
    chave = gerar_chave()

    conexao = conectar()
    cursor = conexao.cursor()

    try:
        cursor.execute("""
            DELETE FROM google_oauth_fluxos
            WHERE expira_em <= UTC_TIMESTAMP()
        """)

        cursor.execute("""
            INSERT INTO google_oauth_fluxos (
                chave,
                dados,
                expira_em
            )
            VALUES (
                %s,
                %s,
                DATE_ADD(
                    UTC_TIMESTAMP(),
                    INTERVAL 5 MINUTE
                )
            )
        """, (
            hash_chave(chave),
            json.dumps(dados)
        ))

        conexao.commit()

        return chave

    except Exception:
        conexao.rollback()
        raise

    finally:
        cursor.close()
        conexao.close()


def consumir_fluxo(chave):
    if (
        not isinstance(chave, str)
        or not chave.isascii()
        or len(chave) != 43
    ):
        return None

    resumo = hash_chave(chave)

    conexao = conectar()
    cursor = conexao.cursor()

    try:
        cursor.execute("""
            SELECT dados
            FROM google_oauth_fluxos
            WHERE chave = %s
              AND expira_em > UTC_TIMESTAMP()
            FOR UPDATE
        """, (resumo,))

        registro = cursor.fetchone()

        if not registro:
            conexao.rollback()
            return None

        cursor.execute("""
            DELETE FROM google_oauth_fluxos
            WHERE chave = %s
        """, (resumo,))

        conexao.commit()

        return json.loads(registro[0])

    except Exception:
        conexao.rollback()
        raise

    finally:
        cursor.close()
        conexao.close()
