CREATE TABLE IF NOT EXISTS candidato_perfis_salvos (
    id_candidato INT NOT NULL,
    id_perfil_salvo INT NOT NULL,
    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id_candidato, id_perfil_salvo),

    CONSTRAINT fk_salvos_origem
        FOREIGN KEY (id_candidato)
        REFERENCES candidatos(id_candidato)
        ON DELETE CASCADE,

    CONSTRAINT fk_salvos_destino
        FOREIGN KEY (id_perfil_salvo)
        REFERENCES candidatos(id_candidato)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
