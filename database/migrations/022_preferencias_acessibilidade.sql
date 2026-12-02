CREATE TABLE IF NOT EXISTS preferencias_acessibilidade (
    id_usuario INT NOT NULL,
    tamanho ENUM('100','110','125') NOT NULL DEFAULT '100',
    cores ENUM('normal','rg','by') NOT NULL DEFAULT 'normal',
    contraste TINYINT(1) NOT NULL DEFAULT 0,
    movimento TINYINT(1) NOT NULL DEFAULT 0,
    libras TINYINT(1) NOT NULL DEFAULT 0,
    atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id_usuario),
    CONSTRAINT fk_acessibilidade_usuario FOREIGN KEY (id_usuario)
        REFERENCES usuarios(id_usuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
