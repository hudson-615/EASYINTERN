UPDATE tags_conhecimento
SET categoria = 'Soft Skill'
WHERE LOWER(TRIM(nome)) IN ('lideranca', 'lideran\u00e7a');
