"""Filtro basico de linguagem ofensiva em mensagens."""

import re
import unicodedata


TERMOS_BLOQUEADOS = (
    "filho da puta",
    "vai se foder",
    "vai tomar no cu",
    "arrombado",
    "arrombada",
    "imbecil",
    "vtnc",
    "vsf",
    "vai se ferrar",
    "pau no cu",
    "cacete",
    "bosta",
    "pqp",
    "foda-se",
    "fodase",
    "foder",
    "puto",
    "puta",
    "viado",
    "buceta",
    "cu",
    "idiota",
    "babaca",
    "otario",
    "otaria",
    "desgracado",
    "desgracada",
    "merda",
    "caralho",
    "porra",
    "fdp",
)


def normalizar_moderacao(texto):

    texto = unicodedata.normalize(
        "NFKD", str(texto).casefold()
    )

    texto = texto.translate(str.maketrans({
        "0": "o", "1": "i", "3": "e",
        "4": "a", "5": "s", "7": "t",
        "@": "a", "$": "s"
    }))

    texto = "".join(
        caractere
        for caractere in texto
        if not unicodedata.combining(caractere)
        and unicodedata.category(caractere) != "Cf"
    )

    return " ".join(
        re.findall(r"[^\W_]+", texto)
    )


def validar_conteudo_profissional(texto):

    normalizado = " " + normalizar_moderacao(texto) + " "

    for termo in TERMOS_BLOQUEADOS:

        procurado = " " + normalizar_moderacao(termo) + " "

        letras = normalizar_moderacao(termo).replace(" ", "")
        padrao = r"(?<!\w)" + r"\s*".join(
            re.escape(letra) for letra in letras
        ) + r"(?!\w)"

        if procurado in normalizado or re.search(padrao, normalizado):
            raise ValueError(
                "Mensagem contem linguagem inadequada. "
                "Mantenha uma comunicacao profissional."
            )

    return texto
