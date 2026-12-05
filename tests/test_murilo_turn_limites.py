import pytest

from fastapi import HTTPException

from chat import chamadas_config as config


@pytest.fixture(autouse=True)
def limpar_limites():
    config._turn_emissoes.clear()
    yield
    config._turn_emissoes.clear()


def test_limite_emissao():
    for _ in range(20):
        config.limitar_credenciais_turn(1)

    with pytest.raises(HTTPException) as erro:
        config.limitar_credenciais_turn(1)

    assert erro.value.status_code == 429


def test_usuarios_independentes():
    for _ in range(20):
        config.limitar_credenciais_turn(1)

    config.limitar_credenciais_turn(2)


def test_renovacao_limite(monkeypatch):
    monkeypatch.setattr(
        config.time,
        "monotonic",
        lambda: 1000
    )

    for _ in range(20):
        config.limitar_credenciais_turn(1)

    monkeypatch.setattr(
        config.time,
        "monotonic",
        lambda: 1061
    )

    config.limitar_credenciais_turn(1)

    assert config._turn_emissoes[1][1] == 1


def test_limite_retorna_retry_after():
    for _ in range(20):
        config.limitar_credenciais_turn(1)

    with pytest.raises(HTTPException) as erro:
        config.limitar_credenciais_turn(1)

    assert "Retry-After" in erro.value.headers
