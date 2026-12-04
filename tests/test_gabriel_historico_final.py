from datetime import datetime
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from dashboard import routes


def test_historico_real_registrado():

    conn = MagicMock()
    cur = conn.cursor.return_value

    agora = datetime(2026, 12, 4)

    cur.fetchone.side_effect = [
        {
            "tipo_usuario": "Candidato",
            "ativo": True,
            "deletado_em": None,
            "id_candidato": 10
        },
        {
            "status": "Entrevista",
            "data_candidatura": agora
        },
    ]

    cur.fetchall.return_value = [
        {"status": "Em An\u00e1lise", "data": agora},
        {"status": "Entrevista", "data": agora}
    ]

    with patch.object(
        routes, "conectar", return_value=conn
    ):

        dados = routes.historico_candidatura_candidato(
            1, {"sub": "10"}
        )

    assert dados["status_atual"] == "Entrevista"

    assert len(dados["etapas"]) == 3

    assert dados["etapas"][-1]["status"] == "Entrevista"

    assert cur.execute.call_args_list[1].args[1] == (1, 10)


def test_historico_candidatura_alheia():

    conn = MagicMock()
    cur = conn.cursor.return_value

    cur.fetchone.side_effect = [
        {
            "tipo_usuario": "Candidato",
            "ativo": True,
            "deletado_em": None,
            "id_candidato": 10
        },
        None
    ]

    with patch.object(
        routes, "conectar", return_value=conn
    ):

        with pytest.raises(HTTPException) as erro:

            routes.historico_candidatura_candidato(
                99, {"sub": "10"}
            )

    assert erro.value.status_code == 404

    cur.fetchall.assert_not_called()
