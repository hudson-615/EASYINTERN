from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from mysql.connector import Error, IntegrityError

from database.connection import conectar
from seguranca.rate_limit import limitar_login
from seguranca.token import criar_token_acesso, verificar_token
from .schemas import (
    LoginRequest,
    CandidatoCadastro,
    EmpresaCadastro,
)


router = APIRouter(
    prefix="/api/auth",
    tags=["Autenticação"]
)

password_hash = PasswordHash.recommended()
bearer_scheme = HTTPBearer(auto_error=False)


def obter_usuario_autenticado(
    credenciais: HTTPAuthorizationCredentials | None = Depends(bearer_scheme)
):
    if credenciais is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autenticação necessária.",
            headers={"WWW-Authenticate": "Bearer"}
        )

    dados = verificar_token(credenciais.credentials)
    versao = dados.get("versao_sessao")

    if type(versao) is not int or versao <= 0:
        raise HTTPException(
            status_code=401,
            detail="Sessao invalida. Faca login novamente.",
            headers={"WWW-Authenticate": "Bearer"}
        )

    conexao = cursor = None

    try:
        conexao = conectar()
        cursor = conexao.cursor()
        cursor.execute(
            """
            SELECT versao_sessao, ativo, deletado_em
            FROM usuarios
            WHERE id_usuario = %s
            """,
            (int(dados["sub"]),)
        )
        usuario = cursor.fetchone()

        if (
            not usuario
            or usuario[0] != versao
            or not usuario[1]
            or usuario[2] is not None
        ):
            raise HTTPException(
                status_code=401,
                detail="Sessao expirada ou revogada.",
                headers={"WWW-Authenticate": "Bearer"}
            )

        return dados

    except (Error, RuntimeError):
        raise HTTPException(
            status_code=503,
            detail="Servico temporariamente indisponivel."
        )

    finally:
        if cursor is not None:
            cursor.close()
        if conexao is not None:
            conexao.close()


def gerar_resposta_login(id_usuario: int, nome: str, tipo: str, versao_sessao: int = 1):
    tipo_frontend = tipo.lower()

    token = criar_token_acesso({
        "sub": str(id_usuario),
        "tipo_usuario": tipo_frontend,
        "versao_sessao": versao_sessao
    })

    return {
        "access_token": token,
        "token_type": "bearer",
        "nome": nome,
        "tipo_usuario": tipo_frontend
    }


@router.post("/register/candidato", status_code=status.HTTP_201_CREATED)
def cadastrar_candidato(dados: CandidatoCadastro):
    conexao = None
    cursor = None

    try:
        conexao = conectar()
        cursor = conexao.cursor()

        email = str(dados.email).lower()

        # Verifica se o e-mail já existe.
        cursor.execute(
            """
            SELECT id_usuario
            FROM usuarios
            WHERE email = %s
            """,
            (email,)
        )

        if cursor.fetchone():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Este e-mail já está cadastrado."
            )

        # Se uma formação foi informada, ela precisa existir no catálogo.
        id_formacao = None

        if dados.id_formacao is not None:
            # Preferir o identificador unico que veio do autocomplete.
            cursor.execute(
                "SELECT id_formacao FROM catalogo_formacoes WHERE id_formacao = %s",
                (dados.id_formacao,)
            )
            formacao = cursor.fetchone()
            if not formacao:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="A formação selecionada não está disponível no catálogo."
                )
            id_formacao = formacao[0]

        elif dados.area_interesse:
            # Compatibilidade com formulario antigo. Um nome pode existir em
            # mais de um tipo de formacao; nunca escolher arbitrariamente.
            cursor.execute(
                """
                SELECT id_formacao FROM catalogo_formacoes
                WHERE nome_curso = %s
                ORDER BY id_formacao LIMIT 2
                """,
                (dados.area_interesse,)
            )
            formacoes = cursor.fetchall()
            if len(formacoes) != 1:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Formação não encontrada ou ambígua. Selecione uma opção no catálogo."
                )
            id_formacao = formacoes[0][0]

        senha_criptografada = password_hash.hash(dados.password)

        # Cria a conta de usuário.
        cursor.execute(
            """
            INSERT INTO usuarios (email, senha_hash, tipo_usuario)
            VALUES (%s, %s, 'Candidato')
            """,
            (email, senha_criptografada)
        )

        id_usuario = cursor.lastrowid

        nivel_carreira = {
            "estagiario": "Estagiário",
            "junior": "Júnior"
        }[dados.nivel]

        # Cria o perfil do candidato.
        cursor.execute(
            """
            INSERT INTO candidatos (
                id_usuario,
                nome_completo,
                nivel_carreira
            )
            VALUES (%s, %s, %s)
            """,
            (
                id_usuario,
                dados.nome_completo,
                nivel_carreira
            )
        )

        id_candidato = cursor.lastrowid

        # Cria o vínculo com a formação selecionada.
        if id_formacao is not None:
            cursor.execute(
                """
                INSERT INTO candidato_formacao (
                    id_candidato,
                    id_formacao
                )
                VALUES (%s, %s)
                """,
                (id_candidato, id_formacao)
            )

        conexao.commit()

        return gerar_resposta_login(
            id_usuario,
            dados.nome_completo,
            "Candidato"
        )

    except HTTPException:
        if conexao:
            conexao.rollback()
        raise

    except IntegrityError:
        if conexao:
            conexao.rollback()

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Não foi possível cadastrar. Verifique se o e-mail ou outro dado já está em uso."
        )

    except Error:
        if conexao:
            conexao.rollback()

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erro ao cadastrar candidato no banco de dados."
        )

    finally:
        if cursor:
            cursor.close()

        if conexao:
            conexao.close()


@router.post("/register/empresa", status_code=status.HTTP_201_CREATED)
def cadastrar_empresa(dados: EmpresaCadastro):
    conexao = None
    cursor = None

    try:
        conexao = conectar()
        cursor = conexao.cursor()

        email = str(dados.email).lower()

        cursor.execute(
            """
            SELECT id_usuario
            FROM usuarios
            WHERE email = %s
            """,
            (email,)
        )

        if cursor.fetchone():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Este e-mail já está cadastrado."
            )

        senha_criptografada = password_hash.hash(dados.password)

        cursor.execute(
            """
            INSERT INTO usuarios (email, senha_hash, tipo_usuario)
            VALUES (%s, %s, 'Empresa')
            """,
            (email, senha_criptografada)
        )

        id_usuario = cursor.lastrowid

        cursor.execute(
            """
            INSERT INTO empresas (
                id_usuario,
                razao_social,
                nome_fantasia,
                cnpj,
                setor
            )
            VALUES (%s, %s, %s, %s, %s)
            """,
            (
                id_usuario,
                dados.razao_social,
                dados.nome_fantasia,
                dados.cnpj,
                dados.setor
            )
        )

        conexao.commit()

        return gerar_resposta_login(
            id_usuario,
            dados.nome_fantasia or dados.razao_social,
            "Empresa"
        )

    except HTTPException:
        if conexao:
            conexao.rollback()
        raise

    except IntegrityError:
        if conexao:
            conexao.rollback()

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Não foi possível cadastrar. Verifique se o e-mail ou CNPJ já está em uso."
        )

    except Error:
        if conexao:
            conexao.rollback()

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erro ao cadastrar empresa no banco de dados."
        )

    finally:
        if cursor:
            cursor.close()

        if conexao:
            conexao.close()


# Bloqueio por CONTA: cinco falhas consecutivas => 15 minutos.
# O controle por IP (distribuido) sera implementado separadamente.
def registrar_tentativa_falha_login(cursor, conexao, id_usuario: int):
    # FOR UPDATE impede duas requisicoes simultaneas de perderem incrementos.
    cursor.execute(
        """
        SELECT CASE
          WHEN bloqueado_ate IS NOT NULL AND bloqueado_ate <= NOW() THEN 0
          ELSE tentativas_login
        END
        FROM usuarios WHERE id_usuario = %s FOR UPDATE
        """,
        (id_usuario,),
    )
    resultado = cursor.fetchone()
    if resultado is None:
        return
    tentativas = min(int(resultado[0] or 0) + 1, 5)
    cursor.execute(
        """
        UPDATE usuarios
        SET tentativas_login = %s,
            bloqueado_ate = CASE WHEN %s >= 5
                THEN DATE_ADD(NOW(), INTERVAL 15 MINUTE)
                ELSE NULL END
        WHERE id_usuario = %s
        """,
        (tentativas, tentativas, id_usuario),
    )
    conexao.commit()
    return tentativas


@router.post("/login", dependencies=[Depends(limitar_login)])
def login(dados: LoginRequest):
    conexao = None
    cursor = None

    try:
        conexao = conectar()
        cursor = conexao.cursor()

        email = str(dados.email).lower()

        cursor.execute(
            """
            SELECT
                id_usuario,
                senha_hash,
                tipo_usuario,
                ativo,
                deletado_em,
                (bloqueado_ate IS NOT NULL AND bloqueado_ate > NOW()) AS bloqueado,
                versao_sessao
            FROM usuarios
            WHERE email = %s FOR UPDATE
            """,
            (email,)
        )

        usuario = cursor.fetchone()

        # A mesma mensagem evita revelar se um e-mail existe.
        mensagem_erro = "E-mail ou senha incorretos."

        if not usuario:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=mensagem_erro
            )

        (
            id_usuario,
            senha_armazenada,
            tipo_usuario,
            ativo,
            deletado_em,
            bloqueado,
            versao_sessao
        ) = usuario

        if not ativo or deletado_em is not None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=mensagem_erro
            )

        try:
            senha_correta = password_hash.verify(
                dados.password,
                senha_armazenada
            )
        except Exception:
            senha_correta = False

        if not senha_correta:
            # Senha incorreta nunca revela data de bloqueio.
            if bloqueado:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail=mensagem_erro
                )
            tentativas = registrar_tentativa_falha_login(cursor, conexao, id_usuario)
            if tentativas >= 5:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Muitas tentativas de login. Por segurança, aguarde 15 minutos antes de tentar novamente."
                )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=mensagem_erro
            )

        if bloqueado:
            # Data só aparece quando a senha fornecida está correta.
            cursor.execute(
                "SELECT DATE_FORMAT(bloqueado_ate, '%d/%m/%Y às %H:%i') FROM usuarios WHERE id_usuario = %s",
                (id_usuario,)
            )
            horario_row = cursor.fetchone()
            horario = horario_row[0] if horario_row else None
            detalhe = "Sua conta está temporariamente bloqueada."
            if horario:
                detalhe += f" Você poderá entrar novamente em {horario} (horário do servidor)."
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=detalhe
            )

        if tipo_usuario == "Candidato":
            cursor.execute(
                """
                SELECT nome_completo
                FROM candidatos
                WHERE id_usuario = %s
                """,
                (id_usuario,)
            )
        else:
            cursor.execute(
                """
                SELECT COALESCE(nome_fantasia, razao_social)
                FROM empresas
                WHERE id_usuario = %s
                """,
                (id_usuario,)
            )

        perfil = cursor.fetchone()

        if not perfil:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="O perfil deste usuário não foi encontrado."
            )

        nome = perfil[0]

        cursor.execute(
            """
            UPDATE usuarios
            SET ultimo_login_em = CURRENT_TIMESTAMP,
                tentativas_login = 0,
                bloqueado_ate = NULL
            WHERE id_usuario = %s
            """,
            (id_usuario,)
        )

        conexao.commit()

        return gerar_resposta_login(
            id_usuario,
            nome,
            tipo_usuario,
            versao_sessao
        )

    except HTTPException:
        if conexao:
            conexao.rollback()
        raise

    except (Error, RuntimeError):
        if conexao:
            conexao.rollback()

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erro ao realizar login."
        )

    finally:
        if cursor:
            cursor.close()

        if conexao:
            conexao.close()


@router.get("/me")
def usuario_atual(
    token: dict = Depends(obter_usuario_autenticado)
):
    conexao = None
    cursor = None

    try:
        id_usuario = int(token["sub"])

        conexao = conectar()
        cursor = conexao.cursor()

        cursor.execute(
            """
            SELECT tipo_usuario, ativo, deletado_em,
                   (criado_em >= CURRENT_TIMESTAMP - INTERVAL 1 DAY) AS conta_recente
            FROM usuarios
            WHERE id_usuario = %s
            """,
            (id_usuario,)
        )

        usuario = cursor.fetchone()

        if not usuario:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Usuário não encontrado."
            )

        tipo_usuario, ativo, deletado_em, conta_recente = usuario

        if not ativo or deletado_em is not None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Esta conta não está disponível."
            )

        if tipo_usuario == "Candidato":
            cursor.execute(
                """
                SELECT nome_completo
                FROM candidatos
                WHERE id_usuario = %s
                """,
                (id_usuario,)
            )
        else:
            cursor.execute(
                """
                SELECT COALESCE(nome_fantasia, razao_social)
                FROM empresas
                WHERE id_usuario = %s
                """,
                (id_usuario,)
            )

        perfil = cursor.fetchone()

        if not perfil:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Perfil não encontrado."
            )

        return {
            "id_usuario": id_usuario,
            "nome": perfil[0],
            "tipo": tipo_usuario.lower(),
            "conta_recente": bool(conta_recente)
        }

    except HTTPException:
        raise

    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Identificação de usuário inválida."
        )

    except Error:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erro ao consultar usuário."
        )

    finally:
        if cursor:
            cursor.close()

        if conexao:
            conexao.close()


@router.post("/logout")
def encerrar_sessao(
    token: dict = Depends(obter_usuario_autenticado)
):
    conexao = cursor = None

    try:
        id_usuario = int(token["sub"])
        versao = int(token["versao_sessao"])

        conexao = conectar()
        cursor = conexao.cursor()

        cursor.execute(
            """
            UPDATE usuarios
            SET versao_sessao = versao_sessao + 1
            WHERE id_usuario = %s
              AND versao_sessao = %s
              AND ativo = 1
              AND deletado_em IS NULL
            """,
            (id_usuario, versao)
        )

        if cursor.rowcount != 1:
            raise HTTPException(
                401, "Sessao indisponivel."
            )

        conexao.commit()

        return {
            "mensagem": "Sessao encerrada com sucesso."
        }

    except HTTPException:
        if conexao is not None:
            conexao.rollback()
        raise

    except (Error, RuntimeError) as erro:
        if conexao is not None:
            conexao.rollback()

        raise HTTPException(
            503, "Nao foi possivel revogar a sessao."
        ) from erro

    finally:
        if cursor is not None:
            cursor.close()
        if conexao is not None:
            conexao.close()


# GAB-V9: alteracao autenticada; nao substitui a recuperacao por e-mail.
from pydantic import BaseModel, SecretStr
from seguranca.rate_limit import Limitador
import re as _re_senha

_limitador_senha_conta = Limitador(5, 900)


class AlteracaoSenhaConta(BaseModel):
    senha_atual: SecretStr
    nova_senha: SecretStr


@router.post("/alterar-senha", dependencies=[Depends(limitar_login)])
def alterar_senha_conta(dados: AlteracaoSenhaConta,
                        token: dict = Depends(obter_usuario_autenticado)):
    usuario = int(token["sub"])
    versao = int(token["versao_sessao"])
    _limitador_senha_conta.verificar(str(usuario))
    atual = dados.senha_atual.get_secret_value()
    nova = dados.nova_senha.get_secret_value()
    if not 1 <= len(atual) <= 128 or not 8 <= len(nova) <= 128:
        raise HTTPException(422, "Informe uma senha atual e uma nova senha de 8 a 128 caracteres.")
    if not _re_senha.search(r"[A-Z]", nova) or not _re_senha.search(r"\d", nova):
        raise HTTPException(422, "A nova senha deve conter uma maiuscula e um numero.")
    if atual == nova:
        raise HTTPException(422, "Escolha uma senha diferente da atual.")
    conexao = cursor = None
    try:
        conexao = conectar()
        cursor = conexao.cursor()
        cursor.execute("""SELECT senha_hash FROM usuarios WHERE id_usuario=%s
                          AND versao_sessao=%s AND ativo=1 AND deletado_em IS NULL""",
                       (usuario, versao))
        registro = cursor.fetchone()
        if not registro:
            raise HTTPException(401, "Sessao indisponivel.")
        try:
            correta = bool(registro[0]) and password_hash.verify(atual, registro[0])
        except Exception:
            # Hash ausente, invalido ou nao suportado nunca autoriza a troca.
            correta = False
        if not correta:
            raise HTTPException(403, "Senha atual incorreta. Se usa Google, utilize a recuperacao de senha quando disponivel.")
        hash_novo = password_hash.hash(nova)
        cursor.execute("""UPDATE usuarios SET senha_hash=%s, versao_sessao=versao_sessao+1,
                          token_recuperacao=NULL, token_recuperacao_expira=NULL
                          WHERE id_usuario=%s AND versao_sessao=%s
                          AND ativo=1 AND deletado_em IS NULL""", (hash_novo, usuario, versao))
        if cursor.rowcount != 1:
            raise HTTPException(409, "A sessao mudou. Entre novamente.")
        conexao.commit()
        return {"mensagem": "Senha alterada. Todas as sessoes foram encerradas."}
    except HTTPException:
        if conexao is not None: conexao.rollback()
        raise
    except (Error, RuntimeError):
        if conexao is not None: conexao.rollback()
        raise HTTPException(503, "Nao foi possivel alterar a senha.")
    finally:
        if cursor is not None: cursor.close()
        if conexao is not None: conexao.close()
