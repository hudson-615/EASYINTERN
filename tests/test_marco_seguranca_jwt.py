import os
import sys
import subprocess
import pytest


def verificar_configuracao(algoritmo, tamanho):
    ambiente = os.environ.copy()
    ambiente["PYTHONIOENCODING"] = "utf-8"

    ambiente["JWT_ALGORITHM"] = algoritmo
    ambiente["JWT_SECRET_KEY"] = "x" * tamanho
    ambiente["JWT_ACCESS_TOKEN_EXPIRE_MINUTES"] = "30"

    return subprocess.run(
        [sys.executable, "-c", "import seguranca.token"],
        env=ambiente,
        capture_output=True,
        text=True,
        encoding="utf-8"
    )


@pytest.mark.parametrize("algoritmo,minimo", [
    ("HS256", 32),
    ("HS384", 48),
    ("HS512", 64),
])
def test_jwt_rejeita_chave_curta(algoritmo, minimo):
    resultado = verificar_configuracao(algoritmo, minimo - 1)

    assert resultado.returncode != 0
    assert "comprimento insuficiente" in resultado.stderr


@pytest.mark.parametrize("algoritmo,minimo", [
    ("HS256", 32),
    ("HS384", 48),
    ("HS512", 64),
])
def test_jwt_aceita_comprimento_minimo(algoritmo, minimo):
    resultado = verificar_configuracao(algoritmo, minimo)

    assert resultado.returncode == 0, resultado.stderr


def test_jwt_aceita_chave_longa():
    resultado = verificar_configuracao("HS256", 128)
    assert resultado.returncode == 0


def test_jwt_rejeita_chave_vazia():
    resultado = verificar_configuracao("HS256", 0)
    assert resultado.returncode != 0
