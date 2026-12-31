import csv, io, sys
from decimal import Decimal
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))
import dataset as d

# El archivo publicado en Kaggle (versión 18), que el tablero /inflacion-latam/ guarda byte a byte.
KAGGLE = (RAIZ.parent.parent / "inflacion-latam" / "data" / "Inflation.csv").read_bytes()
URL = "https://www.ine.gob.cl/x"


def filas(b):
    return list(csv.reader(io.StringIO(b.decode("utf-8-sig"), newline="")))


def test_conserva_el_historico_byte_a_byte():
    n = d.agregar(KAGGLE, 2026, {"Chile": (URL, "3.4"), "Ecuador": (URL, "-0.2")})
    enc = KAGGLE.index(b"\r\n") + 2
    assert n.startswith(KAGGLE[:enc]) and n.endswith(KAGGLE[enc:])
    assert len(filas(n)) == len(filas(KAGGLE)) + 2


def test_formato_nombre_fuente_y_orden():
    n = filas(d.agregar(KAGGLE, 2026, {"Chile": (URL, "3.4"), "Ecuador": (URL, "-0.2")}))
    assert n[1] == ["Ecuador ", "2026", URL, "Instituto Nacional de Estadística y Censos (INEC) de Ecuador", "-0.20%"]
    assert n[2] == ["Chile ", "2026", URL, "Instituto Nacional de Estadísticas (INE) de Chile", "3.40%"]


def test_incorporar_por_partes_da_lo_mismo_que_de_una_vez():
    todo = {p: (URL, str(i)) for i, p in enumerate(d.PAISES)}
    a = d.agregar(KAGGLE, 2026, todo)
    b = KAGGLE
    for p in reversed(d.PAISES):
        b = d.agregar(b, 2026, {p: todo[p]})
    assert a == b
    assert [f[0] for f in filas(a)[1:19]] == [f[0] for f in filas(KAGGLE)[1:19]]


def test_repetir_no_cambia_nada_ni_pisa_lo_validado():
    a = d.agregar(KAGGLE, 2026, {"Chile": (URL, "3.4")})
    assert d.agregar(a, 2026, {"Chile": (URL, "9.9")}) == a
    assert d.agregar(KAGGLE, 2026, {}) == KAGGLE


@pytest.mark.parametrize("v,s", [("5.1", "5.10%"), ("0", "0.00%"), ("-0.001", "0.00%"), ("-1.23", "-1.23%"),
                                 ("475.3", "475.30%"), ("0.365", "0.37%"), (Decimal("4.264"), "4.26%")])
def test_formato(v, s):
    assert d.formato(v) == s


@pytest.mark.parametrize("roto", [
    KAGGLE[3:],                                                              # sin BOM
    KAGGLE.replace(b"\r\n", b"\n"),                                          # otros finales de línea
    KAGGLE.replace("Año".encode(), b"Anio", 1),                              # otro encabezado
    KAGGLE + b"\r\nChile ,2025,http://x.cl,INE,3.50%",                       # clave repetida
    KAGGLE.replace(b"3.50%", b"3.5%", 1),                                    # otro formato de valor
])
def test_se_detiene_si_el_archivo_cambio_de_formato(roto):
    with pytest.raises(d.ErrorDataset):
        d.agregar(roto, 2026, {"Chile": (URL, "3.4")})


def test_no_acepta_paises_fuera_de_los_18():
    with pytest.raises(d.ErrorDataset):
        d.agregar(KAGGLE, 2026, {"Cuba": (URL, "3.4")})
