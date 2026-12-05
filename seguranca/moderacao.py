"""Moderacao de linguagem profissional."""

import re
import unicodedata


TERMOS_BLOQUEADOS = (
    'arrombada',
    'arrombado',
    'babaca',
    'bosta',
    'buceta',
    'cacete',
    'caralho',
    'corno',
    'cu',
    'cuz nao',
    'cuzao',
    'desgracada',
    'desgracado',
    'fdp',
    'filha da puta',
    'filho da puta',
    'foda se',
    'foda-se',
    'fodase',
    'foder',
    'idiota',
    'imbecil',
    'inutil',
    'merda',
    'ninguem gosta de voce',
    'otaria',
    'otario',
    'pau no cu',
    'porra',
    'pqp',
    'puta',
    'puto',
    'retardada',
    'retardado',
    'seu lixo',
    'vai a merda',
    'vai morrer',
    'vai se ferrar',
    'vai se foder',
    'vai tomar no cu',
    'viado',
    'voce e um lixo',
    'voce nao presta',
    'voce nao serve para nada',
    'vou matar voce',
    'vou te bater',
    'vou te espancar',
    'vou te matar',
    'vsf',
    'vtnc',
)

SUBSTITUICOES = str.maketrans({
    "0": "o",
    "1": "i",
    "3": "e",
    "4": "a",
    "5": "s",
    "7": "t",
    "@": "a",
    "$": "s",
})


def normalizar_moderacao(texto):
    texto = unicodedata.normalize(
        "NFKD", str(texto).casefold()
    )

    texto = "".join(
        c for c in texto
        if not unicodedata.combining(c)
        and unicodedata.category(c) != "Cf"
    )

    texto = texto.translate(SUBSTITUICOES)

    return " ".join(
        re.findall(r"[^\W_]+", texto)
    )


PADROES = tuple(
    re.compile(
        r"(?<!\w)"
        + re.escape(normalizar_moderacao(termo))
        + r"(?!\w)"
    )
    for termo in TERMOS_BLOQUEADOS
)

PADROES_SEPARADOS = tuple(
    re.compile(
        r"(?<!\w)"
        + r"\s*".join(
            map(
                re.escape,
                normalizar_moderacao(termo).replace(" ", "")
            )
        )
        + r"(?!\w)"
    )
    for termo in TERMOS_BLOQUEADOS
)


def validar_conteudo_profissional(texto):
    normalizado = normalizar_moderacao(texto)

    if any(
        p.search(normalizado)
        for p in PADROES + PADROES_SEPARADOS
    ):
        raise ValueError(
            "Sua mensagem cont\u00e9m linguagem inadequada. "
            "Mantenha uma comunica\u00e7\u00e3o profissional e respeitosa."
        )

    return texto
