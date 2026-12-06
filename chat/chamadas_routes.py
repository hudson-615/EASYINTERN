from typing import Literal

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Path,
    Query,
    Response,
)

from pydantic import BaseModel

from usuarios.routes import obter_usuario_autenticado

from chat.service import (
    banco_chat,
    identificar_usuario,
    obter_chat_autorizado,
    verificar_chat_aberto,
)

from social.chat_routes import (
    candidato_conexao,
    autorizar_chat,
)

from chat.chamadas_service import (
    iniciar_chamada,
    obter_chamada,
    alterar_chamada,
    expirar_chamadas,
    validar_sessoes_chamada,
    limpar_chamadas_invalidas,
)

from chat.chamadas_sinais import (
    gravar_sinal,
    listar_sinais,
)


# V25.10 - CALL CONFIGURATION

from chat.chamadas_config import (
    exigir_chamadas_ativas,
    configuracao_ice,
)


router = APIRouter(
    prefix="/api/chat/chamadas",
    tags=["Chamadas"],
    dependencies=[
        Depends(exigir_chamadas_ativas)
    ]
)


@router.get("/configuracao")
def obter_configuracao_chamadas(
    response: Response,
    token: dict = Depends(obter_usuario_autenticado)
):
    response.headers["Cache-Control"] = "private, no-store"

    with banco_chat() as (conn, cursor):
        usuario = verificar_sessao(cursor, token)

        return {
            "iceServers": configuracao_ice(usuario)
        }



class NovaChamada(BaseModel):
    tipo: Literal["voz", "video"]


class AcaoChamada(BaseModel):
    acao: Literal[
        "aceitar",
        "recusar",
        "cancelar",
        "encerrar"
    ]


class SinalChamada(BaseModel):
    tipo: Literal["offer", "answer", "ice"]
    conteudo: dict


def verificar_sessao(cursor, token):
    usuario = identificar_usuario(token)

    cursor.execute("""
        SELECT versao_sessao
        FROM usuarios
        WHERE id_usuario = %s
          AND ativo = 1
          AND deletado_em IS NULL
    """, (usuario,))

    registro = cursor.fetchone()

    if (
        not registro
        or registro["versao_sessao"]
            != token.get("versao_sessao")
    ):
        raise HTTPException(
            401, "Sessao expirada ou revogada."
        )

    return usuario


def autorizar_conversa(
    cursor, modalidade, id_chat, token
):
    usuario = verificar_sessao(cursor, token)

    if modalidade == "empresa":
        chat = obter_chat_autorizado(
            cursor,
            id_chat,
            usuario,
            bloquear=True
        )

        verificar_chat_aberto(chat)

        destino = (
            chat["usuario_empresa"]
            if usuario == chat["usuario_candidato"]
            else chat["usuario_candidato"]
        )

        cursor.execute("""
            SELECT id_usuario
            FROM chat_participantes
            WHERE id_chat = %s
              AND id_usuario = %s
            FOR UPDATE
        """, (id_chat, destino))

        if not cursor.fetchone():
            raise HTTPException(
                404, "Participante indisponivel."
            )

        return usuario, destino

    if modalidade == "social":
        candidato = candidato_conexao(
            cursor, token
        )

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
            JOIN usuarios u
              ON u.id_usuario = c.id_usuario
            WHERE co.id_conexao = %s
              AND co.status = 'aceita'
              AND (
                co.id_solicitante = %s
                OR co.id_destinatario = %s
              )
              AND u.ativo = 1
              AND u.deletado_em IS NULL
            FOR UPDATE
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

        return usuario, participante["id_usuario"]

    raise HTTPException(
        400, "Modalidade invalida."
    )


def autorizar_chamada(cursor, id_chamada, token):
    usuario = verificar_sessao(cursor, token)

    chamada = obter_chamada(
        cursor, id_chamada, usuario
    )

    origem, destino = autorizar_conversa(
        cursor,
        chamada["modalidade"],
        chamada["id_chat"],
        token
    )

    if {
        origem, destino
    } != {
        chamada["id_usuario_origem"],
        chamada["id_usuario_destino"]
    }:
        raise HTTPException(
            404, "Chamada indisponivel."
        )

    chamada = obter_chamada(
        cursor,
        id_chamada,
        usuario,
        bloquear=True
    )

    if not validar_sessoes_chamada(cursor, chamada):
        raise HTTPException(
            409, "Sessao da chamada expirada."
        )

    return usuario, chamada


# V26.2 - IDENTIDADE DO PARTICIPANTE

def nome_participante_chamada(cursor, id_usuario):
    cursor.execute("""
        SELECT
            CASE
                WHEN u.tipo_usuario = 'Candidato'
                    THEN c.nome_completo
                WHEN u.tipo_usuario = 'Empresa'
                    THEN COALESCE(
                        NULLIF(e.nome_fantasia, ''),
                        e.razao_social
                    )
            END AS nome
        FROM usuarios u
        LEFT JOIN candidatos c
            ON c.id_usuario = u.id_usuario
        LEFT JOIN empresas e
            ON e.id_usuario = u.id_usuario
        WHERE u.id_usuario = %s
          AND u.ativo = 1
          AND u.deletado_em IS NULL
    """, (id_usuario,))

    registro = cursor.fetchone()

    return (
        (registro or {}).get("nome")
        or "Participante"
    )


def outro_participante(chamada, usuario):
    origem = chamada["id_usuario_origem"]
    destino = chamada["id_usuario_destino"]

    if usuario == origem:
        return destino

    if usuario == destino:
        return origem

    raise HTTPException(403, "Chamada indisponivel.")


def serializar_chamada(chamada, usuario, cursor):
    return {
        "id_chamada": chamada["id_chamada"],
        "participante_nome": nome_participante_chamada(
            cursor,
            outro_participante(chamada, usuario)
        ),
        "modalidade": chamada["modalidade"],
        "id_chat": chamada["id_chat"],
        "tipo": chamada["tipo"],
        "status": chamada["status"],
        "minha": (
            chamada["id_usuario_origem"] == usuario
        ),
        "criada_em": chamada["criada_em"],
        "atendida_em": chamada["atendida_em"],
        "encerrada_em": chamada["encerrada_em"],
    }


@router.post(
    "/conversas/{modalidade}/{id_chat}",
    status_code=201
)
def criar_chamada(
    modalidade: Literal["empresa", "social"],
    dados: NovaChamada,
    id_chat: int = Path(gt=0, le=2147483647),
    token: dict = Depends(obter_usuario_autenticado)
):
    with banco_chat() as (conn, cursor):
        origem, destino = autorizar_conversa(
            cursor,
            modalidade,
            id_chat,
            token
        )

        cursor.execute("""
            SELECT id_usuario
            FROM usuarios
            WHERE id_usuario = %s
            FOR UPDATE
        """, (origem,))

        cursor.fetchone()

        cursor.execute("""
            SELECT COUNT(*) AS total
            FROM chat_chamadas
            WHERE id_usuario_origem = %s
              AND criada_em >
                  NOW(3) - INTERVAL 1 MINUTE
        """, (origem,))

        if cursor.fetchone()["total"] >= 5:
            raise HTTPException(
                429,
                "Limite de chamadas atingido."
            )

        resultado = iniciar_chamada(
            cursor,
            modalidade,
            id_chat,
            origem,
            destino,
            dados.tipo
        )

        resultado["participante_nome"] = (
            nome_participante_chamada(cursor, destino)
        )

        conn.commit()

        return resultado




# V44.05 - HISTORICO DE CHAMADAS

@router.get("/conversas/{modalidade}/{id_chat}/historico")
def consultar_historico_chamadas(
    modalidade: Literal["empresa", "social"],
    response: Response,
    id_chat: int = Path(gt=0, le=2147483647),
    antes_de: int = Query(default=0, ge=0),
    limite: int = Query(default=50, ge=1, le=100),
    token: dict = Depends(obter_usuario_autenticado)
):
    response.headers["Cache-Control"] = "private, no-store"

    with banco_chat() as (conn, cursor):
        origem, destino = autorizar_conversa(
            cursor, modalidade, id_chat, token
        )

        expirar_chamadas(cursor, origem)
        limpar_chamadas_invalidas(cursor, origem)

        consulta = """
            SELECT
                id_chamada,
                tipo,
                status,
                id_usuario_origem,
                criada_em,
                atendida_em,
                encerrada_em
            FROM chat_chamadas
            WHERE modalidade = %s
              AND id_chat = %s
              AND (
                  (
                      id_usuario_origem = %s
                      AND id_usuario_destino = %s
                  )
                  OR (
                      id_usuario_origem = %s
                      AND id_usuario_destino = %s
                  )
              )
              AND status IN (
                  'expirada',
                  'recusada',
                  'cancelada',
                  'encerrada'
              )
        """

        parametros = [
            modalidade, id_chat,
            origem, destino,
            destino, origem
        ]

        if antes_de:
            consulta += " AND id_chamada < %s"
            parametros.append(antes_de)

        consulta += " ORDER BY id_chamada DESC LIMIT %s"
        parametros.append(limite + 1)

        cursor.execute(consulta, tuple(parametros))
        registros = cursor.fetchall()

        tem_mais = len(registros) > limite
        registros = registros[:limite]
        items = []

        for registro in registros:
            atendida = registro["atendida_em"]
            encerrada = registro["encerrada_em"]

            duracao = (
                min(7200, max(0, int(
                    (encerrada - atendida).total_seconds()
                )))
                if atendida and encerrada else None
            )

            items.append({
                "id_chamada": registro["id_chamada"],
                "modalidade": modalidade,
                "id_chat": id_chat,
                "tipo": registro["tipo"],
                "status": registro["status"],
                "minha": (
                    registro["id_usuario_origem"] == origem
                ),
                "criada_em": registro["criada_em"],
                "atendida_em": atendida,
                "encerrada_em": encerrada,
                "duracao_segundos": duracao
            })

        proximo = (
            registros[-1]["id_chamada"]
            if tem_mais and registros else None
        )

        conn.commit()

        return {
            "items": list(reversed(items)),
            "tem_mais": tem_mais,
            "proximo_antes_de": proximo
        }


@router.get("/ativas")
def consultar_chamadas_ativas(
    response: Response,
    token: dict = Depends(obter_usuario_autenticado)
):
    response.headers["Cache-Control"] = "private, no-store"

    with banco_chat() as (conn, cursor):
        usuario = verificar_sessao(cursor, token)

        expirar_chamadas(cursor, usuario)
        limpar_chamadas_invalidas(cursor, usuario)

        cursor.execute("""
            SELECT id_chamada
            FROM chat_chamadas
            WHERE status IN ('chamando', 'aceita')
              AND (
                id_usuario_origem = %s
                OR id_usuario_destino = %s
              )
            ORDER BY id_chamada DESC
            LIMIT 10
        """, (usuario, usuario))

        registros = cursor.fetchall()
        items = []

        for registro in registros:
            try:
                _, chamada = autorizar_chamada(
                    cursor,
                    registro["id_chamada"],
                    token
                )

                if chamada["status"] in (
                    "chamando", "aceita"
                ):
                    items.append(
                        serializar_chamada(chamada, usuario, cursor)
                    )

            except HTTPException as erro:
                if erro.status_code not in (403, 404, 409):
                    raise

        conn.commit()

        return {"items": items}


@router.get("/{id_chamada}")
def consultar_chamada(
    response: Response,
    id_chamada: int = Path(gt=0),
    token: dict = Depends(obter_usuario_autenticado)
):
    response.headers["Cache-Control"] = "private, no-store"

    with banco_chat() as (conn, cursor):
        usuario = verificar_sessao(cursor, token)

        expirar_chamadas(cursor, usuario)
        limpar_chamadas_invalidas(cursor, usuario)

        usuario, chamada = autorizar_chamada(
            cursor, id_chamada, token
        )

        resultado = serializar_chamada(chamada, usuario, cursor)

        conn.commit()

        return resultado



# V28.4 - AUTHORIZED PARTICIPANT PHOTO

def foto_participante_chamada(cursor, id_usuario):
    cursor.execute("""
        SELECT
            CASE
                WHEN u.tipo_usuario = 'Candidato'
                    THEN c.foto_perfil

                WHEN u.tipo_usuario = 'Empresa'
                    THEN e.foto_perfil

                ELSE NULL
            END AS imagem

        FROM usuarios u

        LEFT JOIN candidatos c
            ON c.id_usuario = u.id_usuario

        LEFT JOIN empresas e
            ON e.id_usuario = u.id_usuario

        WHERE u.id_usuario = %s
          AND u.ativo = 1
          AND u.deletado_em IS NULL
    """, (id_usuario,))

    registro = cursor.fetchone()

    return registro.get("imagem") if registro else None


@router.get("/{id_chamada}/foto-participante")
def consultar_foto_participante(
    id_chamada: int = Path(gt=0),
    token: dict = Depends(obter_usuario_autenticado)
):
    from social.imagens_routes import caminho_imagem

    with banco_chat() as (conn, cursor):
        usuario = verificar_sessao(cursor, token)

        expirar_chamadas(cursor, usuario)
        limpar_chamadas_invalidas(cursor, usuario)

        usuario, chamada = autorizar_chamada(
            cursor, id_chamada, token
        )

        if chamada["status"] not in (
            "chamando", "aceita"
        ):
            conn.commit()

            raise HTTPException(
                404, "Imagem indisponivel."
            )

        participante = (
            chamada["id_usuario_destino"]
            if usuario == chamada["id_usuario_origem"]
            else chamada["id_usuario_origem"]
        )

        imagem = foto_participante_chamada(
            cursor, participante
        )

        conn.commit()

    if not imagem:
        raise HTTPException(
            404, "Imagem indisponivel."
        )

    try:
        caminho = caminho_imagem(imagem)

        if (
            not caminho
            or caminho.is_symlink()
            or not caminho.is_file()
        ):
            raise HTTPException(
                404, "Imagem indisponivel."
            )

        conteudo = caminho.read_bytes()

    except OSError:
        raise HTTPException(
            404, "Imagem indisponivel."
        )

    return Response(
        content=conteudo,
        media_type="image/webp",
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff"
        }
    )




# V44.10B - QUICK REPLY API

from chat.schemas import EnviarMensagem
from social.chat_routes import NovaMensagem


@router.post("/{id_chamada}/responder")
def responder_chamada(
    dados: NovaMensagem,
    id_chamada: int = Path(gt=0),
    token: dict = Depends(obter_usuario_autenticado)
):
    with banco_chat() as (conn, cursor):

        usuario, chamada = autorizar_chamada(
            cursor, id_chamada, token
        )

        if usuario != chamada["id_usuario_destino"]:
            raise HTTPException(
                403, "Acao nao autorizada."
            )

        if chamada["status"] != "chamando":
            raise HTTPException(
                409, "Chamada nao esta pendente."
            )

        modalidade = chamada["modalidade"]
        id_chat = chamada["id_chat"]
        destinatario = chamada["id_usuario_origem"]

        uuid = str(dados.uuid_cliente)
        conteudo = dados.conteudo

        # A recusa e a mensagem pertencem
        # a mesma transacao do banco.

        alterar_chamada(
            cursor,
            id_chamada,
            usuario,
            "recusar"
        )

        if modalidade == "empresa":

            mensagem = EnviarMensagem(
                conteudo=conteudo,
                uuid_cliente=dados.uuid_cliente
            )

            cursor.execute("""
                INSERT INTO mensagens (
                    id_chat,
                    id_remetente,
                    conteudo,
                    tipo,
                    uuid_cliente
                )
                VALUES (%s, %s, %s, 'texto', %s)
            """, (
                id_chat,
                usuario,
                mensagem.conteudo,
                uuid
            ))

            id_mensagem = cursor.lastrowid

            cursor.execute("""
                INSERT INTO notificacoes_ws (
                    id_usuario,
                    tipo_evento,
                    referencia_id,
                    mensagem
                )
                VALUES (
                    %s,
                    'NOVA_MENSAGEM',
                    %s,
                    'Voce recebeu uma nova mensagem.'
                )
            """, (
                destinatario,
                id_mensagem
            ))

        elif modalidade == "social":

            candidato = candidato_conexao(
                cursor, token
            )

            autorizar_chat(
                cursor, id_chat, candidato
            )

            cursor.execute("""
                INSERT INTO mensagens_candidatos (
                    id_chat,
                    id_remetente,
                    conteudo,
                    uuid_cliente
                )
                VALUES (%s, %s, %s, %s)
            """, (
                id_chat,
                candidato,
                conteudo,
                uuid
            ))

            id_mensagem = cursor.lastrowid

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
                FROM usuarios u
                LEFT JOIN preferencias_notificacoes p
                    ON p.id_usuario = u.id_usuario
                WHERE u.id_usuario = %s
                  AND u.ativo = 1
                  AND u.deletado_em IS NULL
                  AND COALESCE(p.mensagens, 1) = 1
            """, (
                id_mensagem,
                destinatario
            ))

        else:
            raise HTTPException(
                400, "Modalidade invalida."
            )

        conn.commit()

        return {
            "id_chamada": id_chamada,
            "id_mensagem": id_mensagem,
            "status": "recusada",
            "mensagem_enviada": True
        }


@router.patch("/{id_chamada}")
def atualizar_chamada(
    dados: AcaoChamada,
    id_chamada: int = Path(gt=0),
    token: dict = Depends(obter_usuario_autenticado)
):
    with banco_chat() as (conn, cursor):
        usuario, chamada = autorizar_chamada(
            cursor, id_chamada, token
        )

        resultado = alterar_chamada(
            cursor,
            id_chamada,
            usuario,
            dados.acao
        )

        resultado["participante_nome"] = (
            nome_participante_chamada(
                cursor,
                outro_participante(chamada, usuario)
            )
        )

        conn.commit()

        return resultado


@router.post("/{id_chamada}/sinais")
def enviar_sinal(
    dados: SinalChamada,
    id_chamada: int = Path(gt=0),
    token: dict = Depends(obter_usuario_autenticado)
):
    with banco_chat() as (conn, cursor):
        usuario, chamada = autorizar_chamada(
            cursor, id_chamada, token
        )

        resultado = gravar_sinal(
            cursor,
            id_chamada,
            usuario,
            dados.tipo,
            dados.conteudo
        )

        conn.commit()

        return resultado


@router.get("/{id_chamada}/sinais")
def receber_sinais(
    response: Response,
    id_chamada: int = Path(gt=0),
    depois_de: int = Query(default=0, ge=0),
    token: dict = Depends(obter_usuario_autenticado)
):
    response.headers["Cache-Control"] = "private, no-store"

    with banco_chat() as (conn, cursor):
        usuario, chamada = autorizar_chamada(
            cursor, id_chamada, token
        )

        resultado = listar_sinais(
            cursor,
            id_chamada,
            usuario,
            depois_de
        )

        conn.commit()

        return resultado

# V42.8B - AUTHORIZED CALL PHOTO
