TIPOS_PREFERENCIAS = {

    "SOLICITACAO_CONEXAO": "solicitacoes_conexao",

    "CONEXAO_ACEITA": "conexoes_aceitas",

    "NOVA_MENSAGEM": "mensagens",
    "NOVA_MENSAGEM_SOCIAL": "mensagens",

}





def registrar_notificacao(

    cursor,

    id_usuario,

    tipo_evento,

    referencia_id,

    mensagem

):

    preferencia = TIPOS_PREFERENCIAS.get(tipo_evento)



    if preferencia is None:

        raise ValueError("Tipo de notificacao invalido.")



    cursor.execute(f"""

        INSERT INTO notificacoes_ws (

            id_usuario,

            tipo_evento,

            referencia_id,

            mensagem

        )

        SELECT

            u.id_usuario, %s, %s, %s

        FROM usuarios u

        LEFT JOIN preferencias_notificacoes p

            ON p.id_usuario = u.id_usuario

        WHERE u.id_usuario = %s

          AND u.ativo = 1

          AND u.deletado_em IS NULL

          AND COALESCE(p.{preferencia}, 1) = 1

    """, (

        tipo_evento,

        referencia_id,

        mensagem,

        id_usuario

    ))



    return cursor.rowcount == 1
