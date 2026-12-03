"""Compara la cartelera del agente sin y con el bonus de vistas del tráiler (MEJORA TRAILER).

Ejecutar desde backend/: ``python comparar_trailer.py``.
No modifica storage/modelo_rb.npy (solo lo lee).
"""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent.parent))

from orden66.backend.core import config, validator
from orden66.backend.core.agent import AgenteOrden66
from orden66.backend.core.bayesian_net import RedBayesiana, factor_trailer
from orden66.backend.core.genetic_algo import utilidad
from orden66.backend.core.models import Calendario, Pelicula, Sala, simultaneas_de

SALAS_GRANDES = ("S5", "S6")
NOCHE = 1140  # 19:00
ESTRENOS = ("P04", "P05")


def calendario():
    return Calendario.crear([Sala(s.id, s.capacidad, s.formatos) for s in config.SALAS], [Pelicula(*p) for p in config.PELICULAS_BASE])


def correr(usar_trailer: bool) -> dict:
    config.USAR_TRAILER = usar_trailer
    cal = calendario()
    red = RedBayesiana.cargar(ROOT / "storage" / "modelo_rb.npy")
    cartelera, _ = AgenteOrden66(cal, red).generar(semilla=66, generaciones=3)
    funciones = cartelera.funciones
    simult = simultaneas_de(funciones)
    preds = [red.prediccion(f, cal, s) for f, s in zip(funciones, simult)]
    res = {
        "U(C)": utilidad(cartelera, cal, red),
        "Espectadores esperados": sum(p["esperados"] for p in preds),
        "Funciones en riesgo": sum(p["en_riesgo"] for p in preds),
        "Cartelera válida": validator.validar(cartelera, cal).es_valida,
        "Total funciones": len(funciones),
    }
    for pid in ESTRENOS:
        propias = [f for f in funciones if f.pelicula.id == pid]
        res[f"{pid} total"] = len(propias)
        res[f"{pid} en S5/S6"] = sum(f.sala in SALAS_GRANDES for f in propias)
        res[f"{pid} en noche"] = sum(f.inicio >= NOCHE for f in propias)
        res[f"{pid} S5/S6 y noche"] = sum(f.sala in SALAS_GRANDES and f.inicio >= NOCHE for f in propias)
    res["Estrenos en S5/S6"] = res["P04 en S5/S6"] + res["P05 en S5/S6"]
    res["_claves"] = sorted(str(f.clave) for f in funciones)
    return res


def fmt(v):
    if isinstance(v, bool):
        return "Sí" if v else "No"
    if isinstance(v, float):
        return f"{v:,.2f}"
    return str(v)


def main():
    print("Factores de tráiler (con USAR_TRAILER=True):")
    config.USAR_TRAILER = True
    print("  " + "  ".join(f"{pid}:{factor_trailer(pid):.3f}" for pid in config.VISTAS_TRAILER))

    antes = correr(False)
    despues = correr(True)

    metricas = [k for k in antes if not k.startswith("_")]
    ancho = max(len(k) for k in metricas) + 2
    linea = "=" * (ancho + 34)
    print("\n" + linea)
    print(f"{'Métrica':<{ancho}}{'SIN tráiler':>16}{'CON tráiler':>16}")
    print(linea)
    for k in metricas:
        print(f"{k:<{ancho}}{fmt(antes[k]):>16}{fmt(despues[k]):>16}")
    print(linea)
    print("DIFERENCIA (después - antes)")
    print(f"  U(C):                        {despues['U(C)'] - antes['U(C)']:+,.2f}")
    print(f"  Funciones de estrenos S5/S6: {despues['Estrenos en S5/S6'] - antes['Estrenos en S5/S6']:+d}")
    print(f"  ¿Misma cartelera exacta?:    {'Sí' if antes['_claves'] == despues['_claves'] else 'No'}")


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except AttributeError:
        pass
    main()
