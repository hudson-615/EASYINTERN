
from starlette.responses import JSONResponse


class LimiteCorpoHTTP:
    LIMITE_UPLOAD = 6 * 1024 * 1024
    LIMITE_NORMAL = 256 * 1024

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def rejeitar(status, mensagem):
            resposta = JSONResponse(
                {"detail": mensagem},
                status_code=status,
            )
            await resposta(scope, receive, send)

        headers = scope.get("headers", [])
        valores = [
            v for k, v in headers
            if k.lower() == b"content-length"
        ]

        tipo = dict(headers).get(
            b"content-type", b""
        ).lower()

        encoding = dict(headers).get(
            b"content-encoding", b"identity"
        ).lower()

        if encoding not in (b"identity", b""):
            return await rejeitar(
                415, "Corpo HTTP compactado nao permitido."
            )

        limite = (
            self.LIMITE_UPLOAD
            if tipo.startswith(b"multipart/form-data")
            else self.LIMITE_NORMAL
        )

        if valores:
            try:
                if len(valores) != 1:
                    raise ValueError()

                if not valores[0].isdigit():
                    raise ValueError()

                tamanho = int(valores[0])

            except ValueError:
                return await rejeitar(
                    400, "Content-Length invalido."
                )

            if tamanho > limite:
                return await rejeitar(
                    413, "Requisicao excede o limite permitido."
                )

        corpo = bytearray()

        while True:
            mensagem = await receive()

            if mensagem["type"] == "http.disconnect":
                return

            if mensagem["type"] != "http.request":
                continue

            bloco = mensagem.get("body", b"")

            if len(corpo) + len(bloco) > limite:
                return await rejeitar(
                    413, "Requisicao excede o limite permitido."
                )

            corpo.extend(bloco)

            if not mensagem.get("more_body", False):
                break

        enviado = False

        async def receber_limitado():
            nonlocal enviado

            if enviado:
                return await receive()

            enviado = True

            return {
                "type": "http.request",
                "body": bytes(corpo),
                "more_body": False,
            }

        await self.app(scope, receber_limitado, send)
