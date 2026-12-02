"""Integracao entre identidade Google e contas EasyIntern."""

from database.connection import conectar
from usuarios.routes import gerar_resposta_login


def login_google_vinculado(identidade):
    conexao = conectar()
    cursor = conexao.cursor(dictionary=True)

    try:
        cursor.execute("""
            SELECT
                u.id_usuario,
                u.tipo_usuario,
                u.ativo,
                u.deletado_em,
                u.versao_sessao,
                (
                    u.bloqueado_ate IS NOT NULL
                    AND u.bloqueado_ate > NOW()
                ) AS bloqueado
            FROM usuarios_google g
            INNER JOIN usuarios u
                ON u.id_usuario = g.id_usuario
            WHERE g.google_sub = %s
            FOR UPDATE
        """, (identidade["sub"],))

        usuario = cursor.fetchone()

        if not usuario:
            conexao.rollback()
            return None

        if (
            not usuario["ativo"]
            or usuario["deletado_em"] is not None
            or usuario["bloqueado"]
        ):
            raise ValueError("Conta indisponivel.")

        id_usuario = usuario["id_usuario"]
        tipo = usuario["tipo_usuario"]

        if tipo == "Candidato":
            cursor.execute("""
                SELECT nome_completo AS nome
                FROM candidatos
                WHERE id_usuario = %s
            """, (id_usuario,))

        elif tipo == "Empresa":
            cursor.execute("""
                SELECT
                    COALESCE(
                        nome_fantasia,
                        razao_social
                    ) AS nome
                FROM empresas
                WHERE id_usuario = %s
            """, (id_usuario,))

        else:
            raise ValueError("Tipo de usuario invalido.")

        perfil = cursor.fetchone()

        if not perfil:
            raise ValueError("Perfil indisponivel.")

        cursor.execute("""
            UPDATE usuarios
            SET ultimo_login_em = CURRENT_TIMESTAMP,
                tentativas_login = 0,
                bloqueado_ate = NULL
            WHERE id_usuario = %s
        """, (id_usuario,))

        resposta = gerar_resposta_login(
            id_usuario,
            perfil["nome"],
            tipo,
            usuario["versao_sessao"],
        )

        conexao.commit()

        return resposta

    except Exception:
        conexao.rollback()
        raise

    finally:
        cursor.close()
        conexao.close()



def vincular_conta_google(
    identidade,
    id_usuario,
    versao_sessao,
):
    conexao = conectar()
    cursor = conexao.cursor(dictionary=True)

    try:
        cursor.execute("""
            SELECT
                id_usuario,
                email,
                ativo,
                deletado_em,
                versao_sessao,
                (
                    bloqueado_ate IS NOT NULL
                    AND bloqueado_ate > NOW()
                ) AS bloqueado
            FROM usuarios
            WHERE id_usuario = %s
            FOR UPDATE
        """, (id_usuario,))

        usuario = cursor.fetchone()

        if (
            not usuario
            or not usuario["ativo"]
            or usuario["deletado_em"] is not None
            or usuario["bloqueado"]
            or usuario["versao_sessao"] != versao_sessao
        ):
            raise ValueError("Conta indisponivel.")

        email_conta = usuario["email"].strip().lower()
        email_google = identidade["email"].strip().lower()

        if email_conta != email_google:
            raise ValueError(
                "Os e-mails das contas devem corresponder."
            )

        cursor.execute("""
            SELECT google_sub
            FROM usuarios_google
            WHERE id_usuario = %s
            FOR UPDATE
        """, (id_usuario,))

        vinculo = cursor.fetchone()

        if vinculo:
            if vinculo["google_sub"] != identidade["sub"]:
                raise ValueError(
                    "Conta ja possui outro vinculo Google."
                )

            conexao.commit()
            return True

        cursor.execute("""
            INSERT INTO usuarios_google (
                id_usuario,
                google_sub,
                email_google
            )
            VALUES (%s, %s, %s)
        """, (
            id_usuario,
            identidade["sub"],
            identidade["email"],
        ))

        conexao.commit()

        return True

    except Exception:
        conexao.rollback()
        raise

    finally:
        cursor.close()
        conexao.close()
