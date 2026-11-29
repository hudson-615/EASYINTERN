
CREATE TABLE IF NOT EXISTS candidato_projetos (
    id_projeto INT NOT NULL AUTO_INCREMENT,
    id_candidato INT NOT NULL,
    titulo VARCHAR(100) NOT NULL,
    categoria VARCHAR(80) NOT NULL,
    descricao TEXT NOT NULL,
    tecnologias VARCHAR(500) NOT NULL DEFAULT '',
    url VARCHAR(2048) NOT NULL DEFAULT '',
    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id_projeto),

    INDEX idx_projetos_candidato (id_candidato),

    CONSTRAINT fk_projetos_candidato
        FOREIGN KEY (id_candidato)
        REFERENCES candidatos (id_candidato)
        ON DELETE CASCADE

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
