import json

from fastapi import HTTPException

from chat.chamadas_service import obter_chamada


LIMITE_SINAL_BYTES = 32768
LIMITE_SINAIS_CHAMADA = 300


def validar_sinal(tipo, conteudo):
    if tipo not in ("offer", "answer", "ice"):
        raise HTTPException(400, "Sinal invalido.")

    if not isinstance(conteudo, dict):
        raise HTTPException(400, "Conteudo invalido.")

    if tipo in ("offer", "answer"):
        if conteudo.get("type") != tipo:
            raise HTTPException(400, "Tipo incompat?vel.")

        sdp = conteudo.get("sdp")

        if not isinstance(sdp, str) or not sdp:
            raise HTTPException(400, "SDP invalido.")

    else:
        candidato = conteudo.get("candidate")

        if (
            not isinstance(candidato, str)
            or len(candidato) > 4096
        ):
            raise HTTPException(400, "ICE invalido.")

    try:
        serializado = json.dumps(
            conteudo,
            ensure_ascii=False,
            allow_nan=False
        )
    except (ValueError, TypeError):
        raise HTTPException(400, "JSON invalido.")

    if len(serializado.encode("utf-8")) > LIMITE_SINAL_BYTES:
        raise HTTPException(413, "Sinal muito grande.")

    return serializado


def validar_emissor(chamada, usuario, tipo):
    origem = chamada["id_usuario_origem"]
    destino = chamada["id_usuario_destino"]

    if usuario not in (origem, destino):
        raise HTTPException(404, "Chamada indisponivel.")

    if chamada["status"] != "aceita":
        raise HTTPException(409, "Chamada nao ativa.")

    if tipo == "offer" and usuario != origem:
        raise HTTPException(403, "Sinal nao autorizado.")

    if tipo == "answer" and usuario != destino:
        raise HTTPException(403, "Sinal nao autorizado.")


def gravar_sinal(
    cursor, id_chamada, usuario, tipo, conteudo
):
    serializado = validar_sinal(tipo, conteudo)

    chamada = obter_chamada(
        cursor,
        id_chamada,
        usuario,
        bloquear=True
    )

    validar_emissor(chamada, usuario, tipo)

    cursor.execute("""
        SELECT atendida_em >
            NOW(3) - INTERVAL 2 HOUR AS ativa
        FROM chat_chamadas
        WHERE id_chamada = %s
    """, (id_chamada,))

    registro = cursor.fetchone()

    if not registro or not registro["ativa"]:
        raise HTTPException(409, "Chamada expirada.")

    cursor.execute("""
        SELECT COUNT(*) AS total
        FROM chat_chamadas_sinais
        WHERE id_chamada = %s
    """, (id_chamada,))

    if cursor.fetchone()["total"] >= LIMITE_SINAIS_CHAMADA:
        raise HTTPException(429, "Limite de sinais atingido.")

    if tipo in ("offer", "answer"):
        cursor.execute("""
            SELECT id_sinal
            FROM chat_chamadas_sinais
            WHERE id_chamada = %s
              AND tipo = %s
            LIMIT 1
        """, (id_chamada, tipo))

        if cursor.fetchone():
            raise HTTPException(409, "Sinal ja registrado.")

    cursor.execute("""
        INSERT INTO chat_chamadas_sinais (
            id_chamada,
            id_usuario,
            tipo,
            conteudo
        )
        VALUES (%s, %s, %s, %s)
    """, (
        id_chamada,
        usuario,
        tipo,
        serializado
    ))

    return {
        "id_sinal": cursor.lastrowid,
        "tipo": tipo
    }


def listar_sinais(
    cursor, id_chamada, usuario, depois_de=0
):
    chamada = obter_chamada(
        cursor,
        id_chamada,
        usuario,
        bloquear=True
    )

    if chamada["status"] != "aceita":
        raise HTTPException(409, "Chamada nao ativa.")

    cursor.execute("""
        SELECT
            s.id_sinal,
            s.tipo,
            s.conteudo
        FROM chat_chamadas_sinais s
        JOIN chat_chamadas c
          ON c.id_chamada = s.id_chamada
        WHERE s.id_chamada = %s
          AND s.id_usuario <> %s
          AND s.id_sinal > %s
          AND c.status = 'aceita'
          AND c.atendida_em >
              NOW(3) - INTERVAL 2 HOUR
        ORDER BY s.id_sinal ASC
        LIMIT 100
    """, (
        id_chamada,
        usuario,
        depois_de
    ))

    items = []

    for sinal in cursor.fetchall():
        conteudo = sinal["conteudo"]

        if isinstance(conteudo, (str, bytes)):
            conteudo = json.loads(conteudo)

        items.append({
            "id_sinal": sinal["id_sinal"],
            "tipo": sinal["tipo"],
            "conteudo": conteudo
        })

    return {"items": items}
