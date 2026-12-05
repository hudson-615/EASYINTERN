"""Moderacao de linguagem para comunicacao profissional."""

import re
import unicodedata


TERMOS_BLOQUEADOS = (
    "filho da puta",
    "filha da puta",
    "vai se foder",
    "vai tomar no cu",
    "arrombado",
    "arrombada",
    "imbecil",
    "idiota",
    "otario",
    "otaria",
    "babaca",
    "desgracado",
    "desgracada",
    "retardado",
    "retardada",
    "cuz nao",
    "cuzao",
    "corno",
    "fdp",
    "vsf",
    "vtnc",
    "foda se",
    "seu lixo",
    "voce e um lixo",
    "vou te matar",
    "vou matar voce",
    "vou te bater",
    "vou te espancar",
    "vai morrer",
    "ninguem gosta de voce",
    "voce nao presta",
    "voce nao serve para nada",
    "inutil",
    "vai se ferrar",
    "vai a merda",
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
        r"(?<!\w)" + re.escape(termo) + r"(?!\w)"
    )
    for termo in TERMOS_BLOQUEADOS
)

PADROES_SEPARADOS = tuple(
    re.compile(
        r"(?<!\w)"
        + r"[\W_]*".join(map(re.escape, termo))
        + r"(?!\w)"
    )
    for termo in TERMOS_BLOQUEADOS
    if " " not in termo
)


def validar_conteudo_profissional(texto):
    normalizado = normalizar_moderacao(texto)

    if any(
        p.search(normalizado)
        for p in PADROES + PADROES_SEPARADOS
    ):
        raise ValueError(
            "Sua mensagem cont\u00e9m linguagem inadequada. "
            "Reformule o conte\u00fado e mantenha "
            "uma comunica\u00e7\u00e3o respeitosa."
        )

    return texto
