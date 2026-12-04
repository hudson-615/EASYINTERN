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
)


def normalizar_moderacao(texto):

    texto = unicodedata.normalize(
        "NFKD", str(texto).casefold()
    )

    texto = "".join(
        caractere
        for caractere in texto
        if not unicodedata.combining(caractere)
    )

    return " ".join(
        re.findall(r"[^\W_]+", texto)
    )


def validar_conteudo_profissional(texto):

    normalizado = " " + normalizar_moderacao(texto) + " "

    for termo in TERMOS_BLOQUEADOS:

        procurado = " " + normalizar_moderacao(termo) + " "

        if procurado in normalizado:
            raise ValueError(
                "Mensagem contem linguagem inadequada. "
                "Mantenha uma comunicacao profissional."
            )

    return texto
