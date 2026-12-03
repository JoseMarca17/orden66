"""Demostración de las dos mejoras implementadas (Evaluación Final IA I):
1) Aprendizaje en línea por la API REST (POST /api/registrar-venta)
2) Penalización de monotonía horaria en la función de utilidad U(C)

Trabaja sobre una copia temporal de modelo_rb.npy para no alterar el archivo original.
"""

import json
import shutil
import sys
import tempfile
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")

# Permite ejecutar `python demo_venta.py` desde la carpeta `orden66` o desde su carpeta padre.
REPO_DIR = Path(__file__).resolve().parent
WORKSPACE_DIR = REPO_DIR.parent
if str(WORKSPACE_DIR) not in sys.path:
    sys.path.insert(0, str(WORKSPACE_DIR))

from orden66.backend import api
from orden66.backend.core import config
from orden66.backend.core.genetic_algo import monotonia, utilidad
from orden66.backend.core.models import Cartelera, Funcion

tmp = Path(tempfile.mkdtemp())
if api.MODELO_RB.exists():
    shutil.copy(api.MODELO_RB, tmp / "modelo_rb.npy")
api.MODELO_RB = tmp / "modelo_rb.npy"
api.CARTELERA_ULTIMA = tmp / "cartelera_ultima.json"


def mostrar(titulo: str, codigo: int, cuerpo: dict) -> None:
    print(f"\n>>> {titulo}")
    print(f"HTTP {codigo}")
    print(json.dumps(cuerpo, ensure_ascii=False, indent=2))


print("=" * 74)
print("PARTE 1: APRENDIZAJE EN LÍNEA VÍA API (POST /api/registrar-venta)")
print("=" * 74)

if api.app is not None:
    from fastapi.testclient import TestClient

    cliente = TestClient(api.app)
    r = cliente.get("/health/rb")
    mostrar("1) GET /health/rb  (estado inicial del modelo)", r.status_code, r.json())

    r = cliente.post("/api/registrar-venta", params=dict(pelicula_id="P04", sala="S6", dia=0, inicio=1020, espectadores=190))
    mostrar("2) POST /api/registrar-venta?pelicula_id=P04&sala=S6&dia=0&inicio=1020&espectadores=190", r.status_code, r.json())

    r = cliente.post("/api/registrar-venta", params=dict(pelicula_id="P12", sala="S5", dia=1, inicio=600, espectadores=10))
    mostrar("3) POST /api/registrar-venta?pelicula_id=P12&sala=S5&dia=1&inicio=600&espectadores=10", r.status_code, r.json())

    r = cliente.post("/api/registrar-venta", params=dict(pelicula_id="P01", sala="S1", dia=0, inicio=600, espectadores=999))
    mostrar("4) POST /api/registrar-venta?... espectadores=999  (excede capacidad de S1)", r.status_code, r.json())
else:
    mostrar("1) GET /health/rb  (estado inicial del modelo)", 200, api.diagnostico_rb())
    mostrar("2) POST /api/registrar-venta (P04 en S6, 190 esp.)", 200, api.registrar_venta_real("P04", "S6", 0, 1020, 190))
    mostrar("3) POST /api/registrar-venta (P12 en S5, 10 esp.)", 200, api.registrar_venta_real("P12", "S5", 1, 600, 10))
    try:
        api.registrar_venta_real("P01", "S1", 0, 600, 999)
    except ValueError as exc:
        mostrar("4) POST /api/registrar-venta?... espectadores=999  (excede capacidad de S1)", 422, {"detail": str(exc)})

print("\n" + "=" * 74)
print("PARTE 2: PENALIZACIÓN DE MONOTONÍA HORARIA EN U(C)")
print("=" * 74)

cal = api.crear_calendario()
peli = next(p for p in cal.peliculas if p.id == "P04")
c_monotona = Cartelera([Funcion(peli, "S6", d, 1140) for d in range(5)])
c_variada = Cartelera([Funcion(peli, "S6", d, 1140 + 30 * d) for d in range(5)])

u_mono = utilidad(c_monotona, cal, api.red)
u_var = utilidad(c_variada, cal, api.red)

print(f"Tolerancia configurada: MAX_DIAS_MISMO_HORARIO = {config.MAX_DIAS_MISMO_HORARIO}, PENALIZACION_MONOTONIA = {config.PENALIZACION_MONOTONIA}")
print(f"Cartelera monótona (P04 lunes a viernes siempre 19:00): excesos = {monotonia(c_monotona)}  -> U(C) = {u_mono:.2f}")
print(f"Cartelera variada  (P04 lunes a viernes 19:00..21:00):  excesos = {monotonia(c_variada)}  -> U(C) = {u_var:.2f}")
print(f"Mejora neta en U(C) por variedad horaria: +{u_var - u_mono:.2f} puntos")
