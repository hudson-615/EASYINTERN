CREATE TABLE IF NOT EXISTS conexoes (
    id_conexao INT NOT NULL AUTO_INCREMENT,
    id_solicitante INT NOT NULL,
    id_destinatario INT NOT NULL,
    status ENUM('pendente', 'aceita', 'recusada')
        NOT NULL DEFAULT 'pendente',
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    candidato_menor INT GENERATED ALWAYS AS
        (LEAST(id_solicitante, id_destinatario)) STORED,

    candidato_maior INT GENERATED ALWAYS AS
        (GREATEST(id_solicitante, id_destinatario)) STORED,

    PRIMARY KEY (id_conexao),

    UNIQUE KEY uq_conexao_par
        (candidato_menor, candidato_maior),

    INDEX idx_conexao_solicitante (id_solicitante),
    INDEX idx_conexao_destinatario (id_destinatario),

    CONSTRAINT fk_conexao_solicitante
        FOREIGN KEY (id_solicitante)
        REFERENCES candidatos(id_candidato)
        ON DELETE RESTRICT,

    CONSTRAINT fk_conexao_destinatario
        FOREIGN KEY (id_destinatario)
        REFERENCES candidatos(id_candidato)
        ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
