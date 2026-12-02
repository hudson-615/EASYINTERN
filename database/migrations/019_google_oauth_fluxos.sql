CREATE TABLE IF NOT EXISTS google_oauth_fluxos (
    chave CHAR(64)
        CHARACTER SET ascii
        COLLATE ascii_bin NOT NULL,

    dados JSON NOT NULL,

    expira_em DATETIME NOT NULL,

    PRIMARY KEY (chave),

    INDEX idx_google_oauth_expira (expira_em)

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
