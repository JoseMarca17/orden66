"""Aprendizaje en línea por la API: POST /api/registrar-venta actualiza la red bayesiana."""

import numpy as np
import pytest

pytest.importorskip("fastapi")
from fastapi import HTTPException

from orden66.backend import api
from orden66.backend.core.bayesian_net import RedBayesiana


@pytest.fixture
def red_aislada(tmp_path, monkeypatch):
    """Red propia (copia de la compartida) y archivos temporales: la prueba no toca el modelo real."""
    copia = RedBayesiana(api.red.conteos)
    monkeypatch.setattr(api, "red", copia)
    monkeypatch.setattr(api, "MODELO_RB", tmp_path / "modelo_rb.npy")
    monkeypatch.setattr(api, "CARTELERA_ULTIMA", tmp_path / "cartelera_ultima.json")
    return copia


def test_la_venta_real_sube_la_probabilidad_de_ocupacion_alta(red_aislada):
    total_antes = int(red_aislada.conteos.sum())
    r = api.registrar_venta("P04", "S6", 0, 1020, 190)  # 190/200 = 95 % -> clase alta
    assert r["registrada"] and r["clase_aprendida"] == "alta"
    assert r["despues"]["alta"] > r["antes"]["alta"]
    assert r["total_conteos"] == total_antes + 1 == int(red_aislada.conteos.sum())


def test_la_venta_baja_empuja_hacia_ocupacion_baja(red_aislada):
    r = api.registrar_venta("P12", "S5", 1, 600, 10)  # 10/240 = 4 % -> clase baja
    assert r["clase_aprendida"] == "baja"
    assert r["despues"]["baja"] > r["antes"]["baja"]


def test_el_modelo_aprendido_se_guarda_en_disco(red_aislada):
    api.registrar_venta("P04", "S6", 0, 1020, 190)
    guardado = np.load(api.MODELO_RB)
    assert guardado.sum() == red_aislada.conteos.sum()


def test_validaciones_de_la_venta(red_aislada):
    total_antes = int(red_aislada.conteos.sum())
    casos = [(("P99", "S1", 0, 600, 10), 404), (("P01", "S9", 0, 600, 10), 404),
             (("P01", "S1", 7, 600, 10), 422), (("P01", "S1", 0, 600, 81), 422), (("P01", "S1", 0, 600, -1), 422)]
    for argumentos, codigo in casos:
        with pytest.raises(HTTPException) as error:
            api.registrar_venta(*argumentos)
        assert error.value.status_code == codigo
    assert int(red_aislada.conteos.sum()) == total_antes  # no se aprendió nada inválido
