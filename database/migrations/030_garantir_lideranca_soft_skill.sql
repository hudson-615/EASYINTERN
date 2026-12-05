INSERT INTO tags_conhecimento (nome, categoria)
SELECT 'Liderança', 'Soft Skill'
WHERE NOT EXISTS (
    SELECT 1
    FROM tags_conhecimento
    WHERE LOWER(TRIM(nome)) IN ('lideranca', 'liderança')
);

UPDATE tags_conhecimento
SET categoria = 'Soft Skill'
WHERE LOWER(TRIM(nome)) IN ('lideranca', 'liderança');
