ALTER TABLE notificacoes_ws
MODIFY COLUMN tipo_evento ENUM(
    'NOVA_CANDIDATURA',
    'STATUS_ALTERADO',
    'NOVA_MENSAGEM',
    'ANALISE_IA_PRONTA',
    'VAGA_ENCERRADA',
    'SOLICITACAO_CONEXAO',
    'CONEXAO_ACEITA'
) CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci NOT NULL;

CREATE TABLE IF NOT EXISTS preferencias_notificacoes (
    id_usuario INT NOT NULL,
    solicitacoes_conexao TINYINT(1) NOT NULL DEFAULT 1,
    conexoes_aceitas TINYINT(1) NOT NULL DEFAULT 1,
    mensagens TINYINT(1) NOT NULL DEFAULT 1,
    atualizado_em TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id_usuario),

    CONSTRAINT fk_preferencias_notificacoes_usuario
        FOREIGN KEY (id_usuario)
        REFERENCES usuarios(id_usuario)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_unicode_ci;
