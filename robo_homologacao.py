"""Executa as suítes locais do EasyIntern e retorna o status para uso em CI."""

import argparse
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

RAIZ = Path(__file__).resolve().parent
SUITE_SEGURANCA = (
    "tests/test_homologacao_http.py",
    "tests/test_autenticacao.py",
    "tests/test_empresa_auth.py",
    "tests/test_marco_seguranca_jwt.py",
    "tests/test_murilo_sessoes.py",
    "tests/test_murilo_rate_limit.py",
    "tests/test_murilo_seguranca_validacao.py",
    "tests/test_murilo_curriculo_empresa.py",
    "tests/test_gabriel_protecao_arquivos.py",
    "tests/test_murilo_chat_websocket.py",
    "tests/test_gabriel_protecao_ia_final.py",
    "tests/test_gabriel_integracao_protecao_ia.py",
    "tests/test_gabriel_seguranca_ia_final.py",
)


def ambiente_teste(diretorio):
    prefixos = (
        "DB_", "MYSQL_", "JWT_", "SMTP_", "GOOGLE_", "OLLAMA_", "IA_", "PYTEST_",
    )
    ambiente = {
        chave: valor for chave, valor in os.environ.items()
        if not chave.upper().startswith(prefixos) and not chave.upper().endswith("_PROXY")
    }
    ambiente.update(
        PYTHON_DOTENV_DISABLED="1",
        PYTEST_DISABLE_PLUGIN_AUTOLOAD="1",
        JWT_SECRET_KEY=secrets.token_hex(32),
        DB_HOST="127.0.0.1",
        DB_PORT="1",
        DB_USER="easyintern_teste",
        DB_PASSWORD=secrets.token_hex(16),
        DB_NAME="easyintern_teste",
        SMTP_HOST="127.0.0.1",
        SMTP_PORT="1",
        OLLAMA_HOST="http://127.0.0.1:1",
        PUBLIC_BASE_URL="http://localhost",
        IA_AUTOMATICA="false",
        GOOGLE_OAUTH_ENABLED="false",
        EASYINTERN_DIAGNOSTICOS="false",
        CURRICULOS_DIR=str(diretorio / "curriculos"),
        PERFIL_IMAGENS_DIR=str(diretorio / "imagens"),
    )
    return ambiente


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--suite", choices=("seguranca", "completa"), default="seguranca")
    parser.add_argument("--junit", type=Path, help="Caminho do relatório XML dos testes Python")
    args = parser.parse_args()

    node = shutil.which("node") if args.suite == "completa" else None
    if args.suite == "completa" and node is None:
        parser.error("Instale o Node.js para executar a suíte completa, incluindo o frontend.")

    arquivos = SUITE_SEGURANCA if args.suite == "seguranca" else ("tests",)
    comando = [sys.executable, "-m", "pytest", "-q", *arquivos]
    if args.junit:
        comando.extend(["--junitxml", str(args.junit.resolve())])

    with TemporaryDirectory(prefix="easyintern-homologacao-") as temporario:
        ambiente = ambiente_teste(Path(temporario))
        python_status = subprocess.run(comando, cwd=RAIZ, env=ambiente).returncode
        if node is None:
            return python_status

        frontend_status = subprocess.run(
            [node, "--test", "tests/frontend/revisao_final.test.cjs"],
            cwd=RAIZ,
            env=ambiente,
        ).returncode
        return python_status or frontend_status


if __name__ == "__main__":
    raise SystemExit(main())
