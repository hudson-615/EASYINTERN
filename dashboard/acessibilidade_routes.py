from typing import Literal
from contextlib import closing
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, StrictBool
from mysql.connector import Error
from database.connection import conectar
from usuarios.routes import obter_usuario_autenticado
from dashboard.formacoes_routes import _id_usuario

router = APIRouter(prefix="/dashboard/api", tags=["Acessibilidade"])

class Preferencias(BaseModel):
    model_config = ConfigDict(extra="forbid")
    size: Literal["100", "110", "125"]
    colors: Literal["normal", "rg", "by"]
    contrast: StrictBool
    motion: StrictBool
    libras: StrictBool


def _executar(token, prefs=None):
    id_usuario = _id_usuario(token)
    try:
        with closing(conectar()) as conn:
            with closing(conn.cursor(dictionary=True)) as cursor:
                cursor.execute("SELECT ativo, deletado_em FROM usuarios WHERE id_usuario = %s", (id_usuario,))
                usuario = cursor.fetchone()
                if not usuario or not usuario["ativo"] or usuario["deletado_em"] is not None:
                    raise HTTPException(401, "Conta indisponivel.")
                if prefs is not None:
                    cursor.execute("""INSERT INTO preferencias_acessibilidade
                        (id_usuario, tamanho, cores, contraste, movimento, libras)
                        VALUES (%s, %s, %s, %s, %s, %s)
                        ON DUPLICATE KEY UPDATE tamanho=%s, cores=%s,
                        contraste=%s, movimento=%s, libras=%s""",
                        (id_usuario, prefs.size, prefs.colors, prefs.contrast, prefs.motion, prefs.libras,
                         prefs.size, prefs.colors, prefs.contrast, prefs.motion, prefs.libras))
                    conn.commit()
                    return {"preferencias": prefs.model_dump()}
                cursor.execute("""SELECT tamanho, cores, contraste, movimento, libras
                    FROM preferencias_acessibilidade WHERE id_usuario = %s""", (id_usuario,))
                r = cursor.fetchone()
                return {"preferencias": None if not r else {
                    "size": r["tamanho"], "colors": r["cores"],
                    "contrast": bool(r["contraste"]), "motion": bool(r["movimento"]),
                    "libras": bool(r["libras"])}}
    except (Error, RuntimeError):
        raise HTTPException(503, "Preferencias temporariamente indisponiveis.")

@router.get("/acessibilidade")
def consultar(token: dict = Depends(obter_usuario_autenticado)):
    return _executar(token)

@router.put("/acessibilidade")
def salvar(prefs: Preferencias, token: dict = Depends(obter_usuario_autenticado)):
    return _executar(token, prefs)
