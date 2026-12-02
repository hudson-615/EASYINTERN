from unittest.mock import MagicMock, patch
import pytest
from pydantic import ValidationError
from fastapi import HTTPException
from dashboard.acessibilidade_routes import Preferencias, _executar

PREFS = dict(size="110", colors="rg", contrast=True, motion=False, libras=False)

def test_preferencias_rejeita_id_externo():
    with pytest.raises(ValidationError):
        Preferencias(**PREFS, id_usuario=999)

@pytest.mark.parametrize("field,value", [("size","900"),("colors","x"),("contrast","true")])
def test_preferencias_validacao(field,value):
    with pytest.raises(ValidationError):
        Preferencias(**{**PREFS, field:value})

def test_salvar_usa_usuario_autenticado():
    with patch("dashboard.acessibilidade_routes.conectar") as conectar:
        conn=conectar.return_value
        cur=conn.cursor.return_value
        cur.fetchone.return_value={"ativo":1,"deletado_em":None}
        assert _executar({"sub":"42"}, Preferencias(**PREFS))["preferencias"] == PREFS
        assert cur.execute.call_args.args[1][0] == 42
        conn.commit.assert_called_once()

def test_consultar_sem_preferencias():
    with patch("dashboard.acessibilidade_routes.conectar") as conectar:
        cur=conectar.return_value.cursor.return_value
        cur.fetchone.side_effect=[{"ativo":1,"deletado_em":None},None]
        assert _executar({"sub":"42"}) == {"preferencias":None}
        assert cur.execute.call_args.args[1] == (42,)

def test_conta_inativa():
    with patch("dashboard.acessibilidade_routes.conectar") as conectar:
        cur=conectar.return_value.cursor.return_value
        cur.fetchone.return_value={"ativo":0,"deletado_em":None}
        with pytest.raises(HTTPException) as e:
            _executar({"sub":"42"})
        assert e.value.status_code == 401
        assert cur.execute.call_count == 1
