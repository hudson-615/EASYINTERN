CREATE TABLE IF NOT EXISTS chat_presenca (
    id_usuario INT NOT NULL,
    versao_sessao INT UNSIGNED NOT NULL,
    ultima_atividade DATETIME(3) NOT NULL,

    PRIMARY KEY (id_usuario),

    CONSTRAINT fk_chat_presenca_usuario
        FOREIGN KEY (id_usuario)
        REFERENCES usuarios(id_usuario)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
