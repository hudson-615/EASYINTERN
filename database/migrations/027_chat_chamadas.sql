CREATE TABLE IF NOT EXISTS chat_chamadas (
    id_chamada BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    modalidade ENUM('empresa', 'social') NOT NULL,

    id_chat INT NOT NULL,

    id_usuario_origem INT NOT NULL,
    id_usuario_destino INT NOT NULL,

    versao_sessao_origem INT UNSIGNED NOT NULL,
    versao_sessao_destino INT UNSIGNED NOT NULL,

    tipo ENUM('voz', 'video') NOT NULL,

    status ENUM(
        'chamando',
        'aceita',
        'recusada',
        'cancelada',
        'encerrada',
        'expirada'
    ) NOT NULL DEFAULT 'chamando',

    criada_em DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    atendida_em DATETIME(3) NULL,
    encerrada_em DATETIME(3) NULL,

    PRIMARY KEY (id_chamada),

    KEY idx_chamadas_conversa (
        modalidade, id_chat, status
    ),

    KEY idx_chamadas_origem (
        id_usuario_origem, status
    ),

    KEY idx_chamadas_destino (
        id_usuario_destino, status
    ),

    CONSTRAINT fk_chamada_origem
        FOREIGN KEY (id_usuario_origem)
        REFERENCES usuarios(id_usuario)
        ON DELETE CASCADE,

    CONSTRAINT fk_chamada_destino
        FOREIGN KEY (id_usuario_destino)
        REFERENCES usuarios(id_usuario)
        ON DELETE CASCADE,

    CONSTRAINT ck_chamada_participantes
        CHECK (
            id_usuario_origem <> id_usuario_destino
        )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


CREATE TABLE IF NOT EXISTS chat_chamadas_sinais (
    id_sinal BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    id_chamada BIGINT UNSIGNED NOT NULL,

    id_usuario INT NOT NULL,

    tipo ENUM(
        'offer',
        'answer',
        'ice'
    ) NOT NULL,

    conteudo JSON NOT NULL,

    criado_em DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (id_sinal),

    KEY idx_sinais_chamada (
        id_chamada, id_sinal
    ),

    CONSTRAINT fk_sinal_chamada
        FOREIGN KEY (id_chamada)
        REFERENCES chat_chamadas(id_chamada)
        ON DELETE CASCADE,

    CONSTRAINT fk_sinal_usuario
        FOREIGN KEY (id_usuario)
        REFERENCES usuarios(id_usuario)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
