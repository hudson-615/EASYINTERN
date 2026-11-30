CREATE TABLE IF NOT EXISTS chat_candidatos (
    id_chat INT NOT NULL AUTO_INCREMENT,
    id_conexao INT NOT NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id_chat),
    UNIQUE KEY uq_chat_candidato_conexao (id_conexao),

    CONSTRAINT fk_chat_candidato_conexao
        FOREIGN KEY (id_conexao)
        REFERENCES conexoes(id_conexao)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS mensagens_candidatos (
    id_mensagem BIGINT NOT NULL AUTO_INCREMENT,
    id_chat INT NOT NULL,
    id_remetente INT NOT NULL,
    conteudo VARCHAR(2000) NOT NULL,
    uuid_cliente CHAR(36) NOT NULL,
    enviada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    lida_em DATETIME NULL,

    PRIMARY KEY (id_mensagem),

    UNIQUE KEY uq_mensagem_candidato_uuid
        (id_chat, id_remetente, uuid_cliente),

    INDEX idx_mensagens_candidato_chat
        (id_chat, id_mensagem),

    CONSTRAINT fk_mensagem_candidato_chat
        FOREIGN KEY (id_chat)
        REFERENCES chat_candidatos(id_chat)
        ON DELETE CASCADE,

    CONSTRAINT fk_mensagem_candidato_remetente
        FOREIGN KEY (id_remetente)
        REFERENCES candidatos(id_candidato)
        ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
