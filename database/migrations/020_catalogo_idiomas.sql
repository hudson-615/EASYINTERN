START TRANSACTION;

UPDATE tags_conhecimento AS t
SET t.nome = 'Inglês'
WHERE t.categoria = 'Idioma'
  AND t.nome = 'Inglês Intermediário'
  AND NOT EXISTS (
      SELECT 1 FROM (
          SELECT nome FROM tags_conhecimento
      ) AS existentes
      WHERE existentes.nome = 'Inglês'
  );


INSERT INTO tags_conhecimento (nome, categoria)
SELECT 'Inglês', 'Idioma'
WHERE NOT EXISTS (
    SELECT 1 FROM tags_conhecimento
    WHERE nome = 'Inglês'
);


INSERT INTO tags_conhecimento (nome, categoria)
SELECT 'Espanhol', 'Idioma'
WHERE NOT EXISTS (
    SELECT 1 FROM tags_conhecimento
    WHERE nome = 'Espanhol'
);


INSERT INTO tags_conhecimento (nome, categoria)
SELECT 'Francês', 'Idioma'
WHERE NOT EXISTS (
    SELECT 1 FROM tags_conhecimento
    WHERE nome = 'Francês'
);


INSERT INTO tags_conhecimento (nome, categoria)
SELECT 'Alemão', 'Idioma'
WHERE NOT EXISTS (
    SELECT 1 FROM tags_conhecimento
    WHERE nome = 'Alemão'
);


INSERT INTO tags_conhecimento (nome, categoria)
SELECT 'Italiano', 'Idioma'
WHERE NOT EXISTS (
    SELECT 1 FROM tags_conhecimento
    WHERE nome = 'Italiano'
);


INSERT INTO tags_conhecimento (nome, categoria)
SELECT 'Português', 'Idioma'
WHERE NOT EXISTS (
    SELECT 1 FROM tags_conhecimento
    WHERE nome = 'Português'
);


INSERT INTO tags_conhecimento (nome, categoria)
SELECT 'Japonês', 'Idioma'
WHERE NOT EXISTS (
    SELECT 1 FROM tags_conhecimento
    WHERE nome = 'Japonês'
);


INSERT INTO tags_conhecimento (nome, categoria)
SELECT 'Mandarim', 'Idioma'
WHERE NOT EXISTS (
    SELECT 1 FROM tags_conhecimento
    WHERE nome = 'Mandarim'
);

COMMIT;