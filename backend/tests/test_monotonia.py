"""Pruebas unitarias de la penalización de monotonía horaria en U(C)."""

import pytest

from orden66.backend.core import config
from orden66.backend.core.bayesian_net import RedBayesiana
from orden66.backend.core.genetic_algo import monotonia, utilidad
from orden66.backend.core.models import Cartelera, Funcion


def test_hasta_dos_dias_en_el_mismo_horario_no_penaliza(calendario):
    peli = calendario.peliculas[0]
    cartelera = Cartelera([
        Funcion(peli, "S1", 0, 1080),
        Funcion(peli, "S1", 5, 1080),
    ])
    assert monotonia(cartelera) == 0


def test_repetir_el_mismo_horario_cinco_dias_suma_tres_excesos(calendario):
    peli = calendario.peliculas[0]
    red = RedBayesiana()
    monotona = Cartelera([Funcion(peli, "S1", d, 1140) for d in range(5)])
    variada = Cartelera([Funcion(peli, "S1", d, 1080 + 30 * d) for d in range(5)])
    # Ambas caen en la franja "noche" (inicio >= 1140 vs ajustamos todas >= 1140 para igualar predicción RB)
    variada_noche = Cartelera([Funcion(peli, "S1", d, 1140 + 30 * d) for d in range(5)])

    assert monotonia(monotona) == 5 - config.MAX_DIAS_MISMO_HORARIO == 3
    assert monotonia(variada_noche) == 0
    diferencia = utilidad(variada_noche, calendario, red) - utilidad(monotona, calendario, red)
    assert diferencia == pytest.approx(3 * config.PENALIZACION_MONOTONIA)


def test_mismo_dia_en_salas_distintas_no_cuenta_como_otro_dia_monotono(calendario):
    peli = calendario.peliculas[0]
    cartelera = Cartelera([
        Funcion(peli, "S1", 0, 1200),
        Funcion(peli, "S2", 0, 1200),
        Funcion(peli, "S1", 1, 1200),
    ])
    # Solo ocupa 2 días distintos (lunes y martes) -> 0 exceso
    assert monotonia(cartelera) == 0
