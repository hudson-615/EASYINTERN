ALTER TABLE chat_participantes
    ADD COLUMN ultima_mensagem_lida BIGINT UNSIGNED
    NOT NULL DEFAULT 0;
