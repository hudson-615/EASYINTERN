from starlette.datastructures import MutableHeaders


class CabecalhosSeguranca:
    """Aplica os cabeçalhos também às respostas de validação e limite de corpo."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        caminho = scope["path"]
        sem_cache = caminho == "/auth" or caminho.startswith(("/api/", "/dashboard/"))

        async def enviar(mensagem):
            if mensagem["type"] == "http.response.start":
                headers = MutableHeaders(scope=mensagem)
                headers.setdefault("X-Content-Type-Options", "nosniff")
                headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
                if sem_cache and mensagem["status"] != 304:
                    cache_control = headers.get("Cache-Control", "")
                    diretivas = {item.strip().lower() for item in cache_control.split(",")}
                    if "no-store" not in diretivas:
                        headers["Cache-Control"] = "no-store"
            await send(mensagem)

        await self.app(scope, receive, enviar)
