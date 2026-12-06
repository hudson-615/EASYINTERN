"""Precarrega modelos locais sem gerar texto nem usar dados de usuarios."""
import json
import os
import urllib.request
from ia.ia_eazyintern import MODELO_IA
from ia.protecao_ia import reservar_ollama_global


def main():
    host = os.getenv("OLLAMA_HOST", "http://localhost:11434").rstrip("/")
    if not host.startswith(("http://", "https://")):
        host = "http://" + host
    modelos = [MODELO_IA]
    if os.getenv("IA_CHAT_RAPIDO", "false").strip().lower() == "true":
        modelos.append("qwen2.5:1.5b")
    with reservar_ollama_global():
        for modelo in modelos:
            payload = {"model": modelo, "prompt": "", "stream": False,
                       "keep_alive": -1, "options": {"num_thread": 4}}
            req = urllib.request.Request(host + "/api/generate",
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=120) as resp:
                dados = json.load(resp)
            if not dados.get("done") or dados.get("error"):
                raise RuntimeError("Falha ao aquecer " + modelo)
            print("Modelo aquecido:", modelo, flush=True)


if __name__ == "__main__":
    main()
