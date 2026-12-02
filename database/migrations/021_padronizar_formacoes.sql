
START TRANSACTION;

UPDATE catalogo_formacoes
SET nome_curso = TRIM(
    REGEXP_REPLACE(
        nome_curso,
        '[[:space:]]*[-()]*[[:space:]]*ETEC[[:space:]]*[()]*',
        ' ',
        1, 0, 'i'
    )
)
WHERE nome_curso REGEXP '(^|[[:space:](])ETEC([[:space:])]|$)'
AND TRIM(
    REGEXP_REPLACE(
        nome_curso,
        '[[:space:]]*[-()]*[[:space:]]*ETEC[[:space:]]*[()]*',
        ' ',
        1, 0, 'i'
    )
) <> '';

COMMIT;
