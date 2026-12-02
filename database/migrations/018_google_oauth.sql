CREATE TABLE IF NOT EXISTS usuarios_google (
    id_usuario INT NOT NULL,
    google_sub VARCHAR(255)
        CHARACTER SET ascii
        COLLATE ascii_bin NOT NULL,
    email_google VARCHAR(254) NOT NULL,
    vinculado_em TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id_usuario),
    UNIQUE KEY uq_usuarios_google_sub (google_sub),

    CONSTRAINT fk_usuarios_google_usuario
        FOREIGN KEY (id_usuario)
        REFERENCES usuarios(id_usuario)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
