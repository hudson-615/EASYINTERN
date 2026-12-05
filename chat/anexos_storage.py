from uuid import uuid4
from urllib.parse import quote

from fastapi import HTTPException
from fastapi.responses import Response

from chat.anexos_service import validar_anexo, LIMITE_ANEXO
from seguranca.moderacao import validar_conteudo_profissional


LIMITE_CONVERSA = 50 * 1024 * 1024

TABELAS = {
    "empresa": ("mensagens", "chat_anexos"),
    "social": ("mensagens_candidatos", "chat_social_anexos"),
}


def preparar_arquivo(arquivo):
    dados = arquivo.file.read(LIMITE_ANEXO + 1)

    resultado = validar_anexo(arquivo.filename, dados)

    try:
        validar_conteudo_profissional(resultado["nome"])
    except ValueError as erro:
        raise HTTPException(
            422, "Nome de arquivo inadequado."
        ) from erro

    return resultado



def verificar_cota(cursor, modalidade, id_chat, tamanho):
    mensagens, anexos = TABELAS[modalidade]

    cursor.execute(f"""
        SELECT a.tamanho_bytes,
               a.criado_em >= NOW() - INTERVAL 1 MINUTE
                   AS recente
        FROM {anexos} a
        JOIN {mensagens} m
          ON m.id_mensagem = a.id_mensagem
        WHERE m.id_chat = %s
        FOR UPDATE
    """, (id_chat,))

    registros = cursor.fetchall()

    total = sum(
        int(item["tamanho_bytes"])
        for item in registros
    )

    recentes = sum(
        int(item["recente"])
        for item in registros
    )

    if total + tamanho > LIMITE_CONVERSA:
        raise HTTPException(
            413, "Limite de arquivos da conversa atingido."
        )

    if len(registros) >= 500:
        raise HTTPException(
            413, "Quantidade maxima de arquivos atingida."
        )

    if recentes >= 10:
        raise HTTPException(
            429, "Aguarde antes de enviar novos arquivos."
        )


def gravar_anexo(cursor, modalidade, id_mensagem, arquivo):
    _, tabela = TABELAS[modalidade]

    cursor.execute(f"""
        INSERT INTO {tabela} (
            id_mensagem,
            nome_original,
            mime_type,
            tamanho_bytes,
            chave_arquivo,
            dados_arquivo
        )
        VALUES (%s, %s, %s, %s, %s, %s)
    """, (
        id_mensagem,
        arquivo["nome"],
        arquivo["mime_type"],
        arquivo["tamanho_bytes"],
        str(uuid4()),
        arquivo["dados"]
    ))

    return {
        "id_mensagem": id_mensagem,
        "nome_original": arquivo["nome"],
        "mime_type": arquivo["mime_type"],
        "tamanho_bytes": arquivo["tamanho_bytes"]
    }


def listar_anexos(cursor, modalidade, id_chat):
    mensagens, anexos = TABELAS[modalidade]

    cursor.execute(f"""
        SELECT
            a.id_mensagem,
            a.nome_original,
            a.mime_type,
            a.tamanho_bytes,
            a.criado_em
        FROM {anexos} a
        JOIN {mensagens} m
          ON m.id_mensagem = a.id_mensagem
        WHERE m.id_chat = %s
        ORDER BY a.id_mensagem DESC
        LIMIT 500
    """, (id_chat,))

    return {"items": cursor.fetchall()}


def baixar_anexo(cursor, modalidade, id_chat, id_mensagem):
    mensagens, anexos = TABELAS[modalidade]

    cursor.execute(f"""
        SELECT
            a.nome_original,
            a.mime_type,
            a.dados_arquivo
        FROM {anexos} a
        JOIN {mensagens} m
          ON m.id_mensagem = a.id_mensagem
        WHERE m.id_chat = %s
          AND m.id_mensagem = %s
    """, (id_chat, id_mensagem))

    arquivo = cursor.fetchone()

    if not arquivo:
        raise HTTPException(404, "Arquivo indisponivel.")

    nome = quote(arquivo["nome_original"], safe="")

    return Response(
        content=bytes(arquivo["dados_arquivo"]),
        media_type="application/octet-stream",
        headers={
            "Content-Disposition":
                "attachment; filename*=UTF-8''" + nome,
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy":
                "default-src 'none'; sandbox"
        }
    )
