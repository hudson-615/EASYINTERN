
"""Protecoes compartilhadas para inferencias locais."""

import os
import re
import time

from collections import deque
from contextlib import contextmanager
from threading import Lock, BoundedSemaphore


class LimiteIA(RuntimeError):
    pass


class ControleIA:

    def __init__(
        self,
        max_requisicoes=5,
        janela=60,
        concorrencia=1,
        max_usuarios=10000,
        relogio=time.monotonic,
    ):
        self.max_requisicoes = max_requisicoes
        self.janela = janela
        self.max_usuarios = max_usuarios
        self.relogio = relogio
        self.registros = {}
        self.lock = Lock()
        self.vagas = BoundedSemaphore(concorrencia)

    def registrar(self, usuario):
        agora = self.relogio()

        with self.lock:

            expirados = []

            for chave, fila in self.registros.items():
                while fila and agora - fila[0] >= self.janela:
                    fila.popleft()

                if not fila:
                    expirados.append(chave)

            for chave in expirados:
                del self.registros[chave]

            if usuario not in self.registros:
                if len(self.registros) >= self.max_usuarios:
                    raise LimiteIA("Limite de usuarios simultaneos.")

                self.registros[usuario] = deque()

            fila = self.registros[usuario]

            if len(fila) >= self.max_requisicoes:
                raise LimiteIA("Limite de requisicoes atingido.")

            fila.append(agora)

    @contextmanager
    def reservar(self, usuario=None):

        if not self.vagas.acquire(blocking=False):
            raise LimiteIA("IA ocupada. Tente novamente.")

        try:
            if usuario is not None:
                self.registrar(str(usuario))

            yield

        finally:
            self.vagas.release()


controle_ia = ControleIA()



@contextmanager
def reservar_ollama_global():
    """Coordena inferencias interativas com o worker Match."""

    if os.getenv(
        "IA_BLOQUEIO_GLOBAL", "false"
    ).strip().lower() != "true":
        yield
        return

    from database.connection import conectar
    from contextlib import closing

    chave = "easyintern:avaliacao:global"

    with closing(conectar()) as conn:
        with closing(conn.cursor(dictionary=True)) as cursor:
            cursor.execute(
                "SELECT GET_LOCK(%s, 0) AS adquirido",
                (chave,)
            )

            registro = cursor.fetchone()

            if not registro or registro["adquirido"] != 1:
                raise LimiteIA(
                    "IA ocupada. Tente novamente em instantes."
                )

            try:
                yield
            finally:
                cursor.execute(
                    "SELECT RELEASE_LOCK(%s) AS liberado",
                    (chave,)
                )
                cursor.fetchone()


def inferir(cliente, usuario=None, **kwargs):
    with controle_ia.reservar(usuario):
        if usuario is None:
            return cliente.chat(**kwargs)

        with reservar_ollama_global():
            return cliente.chat(**kwargs)


def minimizar_texto(valor, limite=2000):
    """Redacao complementar; nao garante anonimato."""

    texto = str(valor or "")

    texto = re.sub(
        r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}",
        "[EMAIL OMITIDO]",
        texto,
    )

    texto = re.sub(
        r"(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)",
        "[DOCUMENTO OMITIDO]",
        texto,
    )

    texto = re.sub(
        r"(?<!\d)(?:\+?55[\s-]?)?"
        r"\(?\d{2}\)?[\s-]?\d{4,5}[\s-]?\d{4}(?!\d)",
        "[TELEFONE OMITIDO]",
        texto,
    )

    return texto[:limite]


MAX_CARACTERES_SAIDA = 12000


def proteger_saida_ia(texto: str) -> str:
    """Limite de resposta e redacao complementar de contatos/documentos.

    Nao garante anonimato: nomes e outros dados livres ainda podem existir.
    """
    if not isinstance(texto, str) or len(texto) > MAX_CARACTERES_SAIDA:
        raise ValueError("Resposta da IA excede o limite permitido ou e invalida.")
    return minimizar_texto(texto, MAX_CARACTERES_SAIDA)


def minimizar_contexto(contexto):
    """Inclui somente categorias profissionais autorizadas."""

    saida = {}

    for chave in (
        "perfil",
        "vaga",
        "match_score",
        "requisitos_atendidos",
        "requisitos_nao_identificados",
        "formacoes",
    ):
        if chave not in contexto:
            continue

        valor = contexto[chave]

        if isinstance(valor, str):
            valor = minimizar_texto(valor, 6000)

        elif isinstance(valor, list):
            itens = []

            for item in valor[:100]:
                if isinstance(item, dict):
                    itens.append({
                        k: minimizar_texto(v, 150)
                        for k, v in item.items()
                        if k in (
                            "nome_curso",
                            "status",
                            "semestre_atual",
                        ) and v is not None
                    })
                else:
                    itens.append(minimizar_texto(item, 150))

            valor = itens

        saida[chave] = valor

    candidatura = contexto.get("candidatura")

    if candidatura:
        saida["candidatura"] = {
            "status": minimizar_texto(
                candidatura.get("status"), 50
            )
        }

    return saida
