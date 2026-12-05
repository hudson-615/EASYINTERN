import re
from contextlib import contextmanager
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Path
from mysql.connector import Error
from pydantic import BaseModel, Field, ConfigDict, field_validator

from database.connection import conectar
from seguranca.validacoes import normalizar_espacos
from usuarios.routes import obter_usuario_autenticado


router = APIRouter(
    prefix="/api/social",
    tags=["Projetos"]
)



from pydantic import field_validator as validar_campo_murilo
from seguranca.moderacao import validar_conteudo_profissional
from urllib.parse import urlsplit as separar_url_murilo
from urllib.parse import parse_qs as parametros_url_murilo


class ProjetoDados(BaseModel):

    @field_validator('categoria', 'tecnologias')
    @classmethod
    def moderar_campos_projetodados(cls, valor):
        if isinstance(valor, str) and valor:
            validar_conteudo_profissional(valor)
        return valor


    # MURILO - PROJECT CONTENT VALIDATION

    @validar_campo_murilo("titulo", "descricao")
    @classmethod
    def moderar_conteudo_projeto(cls, valor):
        if valor:
            validar_conteudo_profissional(valor)
        return valor

    @validar_campo_murilo("url")
    @classmethod
    def validar_destino_projeto(cls, valor):
        if not valor:
            return valor

        endereco = str(valor).strip()

        if "://" not in endereco:
            endereco = "https://" + endereco

        partes = separar_url_murilo(endereco)
        dominio = (partes.hostname or "").lower().rstrip(".")
        dominio = dominio.removeprefix("www.")
        caminho = partes.path.strip("/")

        if partes.scheme not in ("http", "https"):
            raise ValueError("Protocolo de link invalido.")

        if not dominio or partes.username or partes.password:
            raise ValueError("Endereco de projeto invalido.")

        if dominio in (
            "youtube.com",
            "youtube.com.br",
            "m.youtube.com"
        ):
            video = parametros_url_murilo(partes.query).get("v", [""])[0]

            valido = (
                caminho == "watch"
                and re.fullmatch(r"[A-Za-z0-9_-]{11}", video)
            ) or re.fullmatch(
                r"(shorts|live)/[A-Za-z0-9_-]{11}",
                caminho
            )

            if not valido:
                raise ValueError(
                    "Informe o link direto de um video demonstrativo."
                )

        elif dominio == "youtu.be":
            if not re.fullmatch(r"[A-Za-z0-9_-]{11}", caminho):
                raise ValueError("Informe um video valido.")

        elif dominio in ("github.com", "gitlab.com", "bitbucket.org"):
            if len(caminho.split("/")) < 2:
                raise ValueError(
                    "Informe o link direto do repositorio."
                )

        elif dominio in ("figma.com", "drive.google.com"):
            if not caminho:
                raise ValueError(
                    "Informe o link direto do projeto ou arquivo."
                )

        elif dominio in (
            "google.com", "google.com.br",
            "facebook.com", "instagram.com",
            "tiktok.com", "linkedin.com",
            "x.com", "twitter.com"
        ):
            if not caminho:
                raise ValueError(
                    "Informe um link especifico relacionado ao projeto."
                )

        return valor

    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid"
    )

    titulo: str = Field(min_length=1, max_length=100)
    categoria: str = Field(min_length=1, max_length=80)
    descricao: str = Field(min_length=1, max_length=10000)
    tecnologias: str = Field(default="", max_length=500)
    url: str = Field(default="", max_length=2048)

    @field_validator("titulo", "categoria", "tecnologias", mode="before")
    @classmethod
    def normalizar_campos_curtos(cls, valor):
        return normalizar_espacos(valor)

    @field_validator("url")
    @classmethod
    def validar_url(cls, valor):
        if isinstance(valor, str):
            valor = valor.strip()

            if re.match(
                r"^(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?::[0-9]+)?(?:[/?#]|$)",
                valor
            ):
                valor = "https://" + valor

        if not valor:
            return valor

        try:
            endereco = urlsplit(valor)

            if (
                endereco.scheme.lower() not in ("http", "https")
                or not endereco.hostname
                or endereco.username is not None
                or endereco.password is not None
                or any(c.isspace() for c in valor)
                or "\\" in valor
            ):
                raise ValueError()

        except ValueError:
            raise ValueError("Informe uma URL HTTP ou HTTPS valida.")

        return valor


def exigir_candidato(
    token: dict = Depends(obter_usuario_autenticado)
):
    if str(token.get("tipo_usuario", "")).lower() != "candidato":
        raise HTTPException(
            403,
            "Acesso exclusivo para candidatos."
        )

    return token


@contextmanager
def banco():
    conexao = cursor = None

    try:
        conexao = conectar()
        cursor = conexao.cursor(dictionary=True)

        yield conexao, cursor

    except HTTPException:
        if conexao:
            conexao.rollback()
        raise

    except (Error, RuntimeError) as erro:
        if conexao:
            conexao.rollback()

        raise HTTPException(
            503,
            "Banco temporariamente indisponivel."
        ) from erro

    finally:
        if cursor:
            cursor.close()
        if conexao:
            conexao.close()


def obter_candidato(cursor, token):
    cursor.execute("""
        SELECT c.id_candidato
        FROM candidatos c
        JOIN usuarios u
            ON u.id_usuario = c.id_usuario
        WHERE c.id_usuario = %s
          AND u.ativo = 1
          AND u.deletado_em IS NULL
    """, (int(token["sub"]),))

    candidato = cursor.fetchone()

    if candidato is None:
        raise HTTPException(404, "Candidato nao encontrado.")

    return candidato["id_candidato"]


CAMPOS = """
    id_projeto AS id,
    titulo,
    categoria,
    descricao,
    tecnologias,
    url,
    criado_em,
    atualizado_em
"""


def buscar_projeto(cursor, id_candidato, id_projeto):
    cursor.execute(f"""
        SELECT {CAMPOS}
        FROM candidato_projetos
        WHERE id_projeto = %s
          AND id_candidato = %s
    """, (id_projeto, id_candidato))

    projeto = cursor.fetchone()

    if projeto is None:
        raise HTTPException(404, "Projeto nao encontrado.")

    return projeto


@router.get("/meus-projetos")
def listar_projetos(
    token: dict = Depends(exigir_candidato)
):
    with banco() as (_, cursor):
        id_candidato = obter_candidato(cursor, token)

        cursor.execute(f"""
            SELECT {CAMPOS}
            FROM candidato_projetos
            WHERE id_candidato = %s
            ORDER BY criado_em DESC, id_projeto DESC
        """, (id_candidato,))

        return {"items": cursor.fetchall()}


@router.post("/meus-projetos", status_code=201)
def cadastrar_projeto(
    dados: ProjetoDados,
    token: dict = Depends(exigir_candidato)
):
    with banco() as (conexao, cursor):
        id_candidato = obter_candidato(cursor, token)

        cursor.execute("""
            INSERT INTO candidato_projetos (
                id_candidato,
                titulo,
                categoria,
                descricao,
                tecnologias,
                url
            )
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (
            id_candidato,
            dados.titulo,
            dados.categoria,
            dados.descricao,
            dados.tecnologias,
            dados.url
        ))

        id_projeto = cursor.lastrowid

        projeto = buscar_projeto(
            cursor,
            id_candidato,
            id_projeto
        )

        conexao.commit()

        return projeto


@router.patch("/meus-projetos/{id_projeto}")
def editar_projeto(
    dados: ProjetoDados,
    id_projeto: int = Path(gt=0),
    token: dict = Depends(exigir_candidato)
):
    with banco() as (conexao, cursor):
        id_candidato = obter_candidato(cursor, token)

        buscar_projeto(
            cursor,
            id_candidato,
            id_projeto
        )

        cursor.execute("""
            UPDATE candidato_projetos
            SET titulo = %s,
                categoria = %s,
                descricao = %s,
                tecnologias = %s,
                url = %s
            WHERE id_projeto = %s
              AND id_candidato = %s
        """, (
            dados.titulo,
            dados.categoria,
            dados.descricao,
            dados.tecnologias,
            dados.url,
            id_projeto,
            id_candidato
        ))

        projeto = buscar_projeto(
            cursor,
            id_candidato,
            id_projeto
        )

        conexao.commit()

        return projeto


@router.delete("/meus-projetos/{id_projeto}")
def excluir_projeto(
    id_projeto: int = Path(gt=0),
    token: dict = Depends(exigir_candidato)
):
    with banco() as (conexao, cursor):
        id_candidato = obter_candidato(cursor, token)

        cursor.execute("""
            DELETE FROM candidato_projetos
            WHERE id_projeto = %s
              AND id_candidato = %s
        """, (id_projeto, id_candidato))

        if cursor.rowcount == 0:
            raise HTTPException(
                404,
                "Projeto nao encontrado."
            )

        conexao.commit()

        return {
            "mensagem": "Projeto excluido com sucesso."
        }


@router.get("/candidatos/{id_candidato}/projetos")
def consultar_projetos_publicos(
    id_candidato: int = Path(gt=0),
    token: dict = Depends(exigir_candidato)
):
    with banco() as (_, cursor):
        obter_candidato(cursor, token)

        cursor.execute("""
            SELECT c.id_candidato
            FROM candidatos c
            JOIN usuarios u
                ON u.id_usuario = c.id_usuario
            WHERE c.id_candidato = %s
              AND c.perfil_publico = 1
              AND u.ativo = 1
              AND u.deletado_em IS NULL
        """, (id_candidato,))

        if cursor.fetchone() is None:
            raise HTTPException(
                404,
                "Perfil publico indisponivel."
            )

        cursor.execute(f"""
            SELECT {CAMPOS}
            FROM candidato_projetos
            WHERE id_candidato = %s
            ORDER BY criado_em DESC, id_projeto DESC
        """, (id_candidato,))

        return {"items": cursor.fetchall()}
