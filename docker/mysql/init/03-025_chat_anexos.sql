CREATE TABLE IF NOT EXISTS chat_anexos (
    id_anexo BIGINT NOT NULL AUTO_INCREMENT,
    id_mensagem INT NOT NULL,
    nome_original VARCHAR(180) NOT NULL,
    mime_type VARCHAR(80) NOT NULL,
    tamanho_bytes INT UNSIGNED NOT NULL,
    chave_arquivo CHAR(36) NOT NULL,
    dados_arquivo MEDIUMBLOB NOT NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id_anexo),
    UNIQUE KEY uq_chat_anexo_mensagem (id_mensagem),
    UNIQUE KEY uq_chat_anexo_arquivo (chave_arquivo),

    CONSTRAINT fk_chat_anexo_mensagem
        FOREIGN KEY (id_mensagem)
        REFERENCES mensagens(id_mensagem)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS chat_social_anexos (
    id_anexo BIGINT NOT NULL AUTO_INCREMENT,
    id_mensagem BIGINT NOT NULL,
    nome_original VARCHAR(180) NOT NULL,
    mime_type VARCHAR(80) NOT NULL,
    tamanho_bytes INT UNSIGNED NOT NULL,
    chave_arquivo CHAR(36) NOT NULL,
    dados_arquivo MEDIUMBLOB NOT NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id_anexo),
    UNIQUE KEY uq_social_anexo_mensagem (id_mensagem),
    UNIQUE KEY uq_social_anexo_arquivo (chave_arquivo),

    CONSTRAINT fk_social_anexo_mensagem
        FOREIGN KEY (id_mensagem)
        REFERENCES mensagens_candidatos(id_mensagem)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
