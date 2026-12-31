"""El proceso completo con fuentes simuladas: progresivo, repetible e independiente por país. Sin red."""
import datetime, json, sys
from decimal import Decimal
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import actualizar, dataset, fuentes
from fuentes import Dato
from red import ErrorFuente

BASE = (Path(actualizar.__file__).parent.parent.parent / "inflacion-latam/data/Inflation.csv").read_bytes()
ENERO = datetime.date(2027, 1, 6)
publicado = lambda v, **k: lambda anio, c: Dato(Decimal(v), "prueba", **k)
pendiente = lambda anio, c: None


def rota(anio, c):
    raise ErrorFuente("cambió la página")


def explota(anio, c):
    raise KeyError("columna")


@pytest.fixture
def mundo(tmp_path, monkeypatch):
    """Copia de trabajo aislada; `llamadas` anota qué países se consultaron."""
    monkeypatch.setattr(actualizar, "CSV", tmp_path / "Inflation.csv")
    monkeypatch.setattr(actualizar, "TEMPORAL", tmp_path / "Inflation_temporal.csv")
    monkeypatch.setattr(actualizar, "EVIDENCIAS", tmp_path / "evidencias")
    monkeypatch.delenv("GITHUB_OUTPUT", raising=False)
    monkeypatch.delenv("GITHUB_STEP_SUMMARY", raising=False)
    (tmp_path / "Inflation.csv").write_bytes(BASE)

    class Mundo:
        csv, temporal, evidencias, llamadas = tmp_path / "Inflation.csv", tmp_path / "Inflation_temporal.csv", tmp_path / "evidencias", []

        def fuentes(self, **paises):
            self.llamadas.clear()

            def con_registro(p, f):
                return lambda anio, c: (self.llamadas.append(p), f(anio, c))[1]
            nombres = {p.replace(" ", "_").replace(".", ""): p for p in dataset.PAISES}
            f = {p: pendiente for p in dataset.PAISES} | {nombres[k]: v for k, v in paises.items()}
            monkeypatch.setattr(fuentes, "FUENTES", {p: (con_registro(p, x), ["ejemplo.gob"]) for p, x in f.items()})

        def archivos(self):
            return {str(p.relative_to(tmp_path)): (p.read_bytes(), p.stat().st_mtime_ns) for p in tmp_path.rglob("*") if p.is_file()}

        def valores(self):
            return dataset.valores(self.temporal.read_bytes(), 2026)
    return Mundo()


def test_sin_publicaciones_no_cambia_nada(mundo):
    mundo.fuentes()
    antes = mundo.archivos()
    actualizar.actualizar(2026, ENERO)
    assert mundo.archivos() == antes and len(mundo.llamadas) == 18


def test_incorpora_de_forma_progresiva_y_conserva_lo_validado(mundo):
    mundo.fuentes(Costa_Rica=publicado("-1.5"), Perú=publicado("0"))
    actualizar.actualizar(2026, ENERO)
    assert mundo.valores() == {"Costa Rica": "-1.50%", "Perú": "0.00%"}
    # en la siguiente pasada la fuente de Perú diría otra cosa, pero un registro validado no se vuelve a consultar
    mundo.fuentes(Perú=publicado("9"), Chile=publicado("3.456"))
    actualizar.actualizar(2026, ENERO)
    assert mundo.valores() == {"Costa Rica": "-1.50%", "Perú": "0.00%", "Chile": "3.46%"}
    assert "Perú" not in mundo.llamadas and len(mundo.llamadas) == 16
    assert mundo.csv.read_bytes() == BASE                      # Inflation.csv no cambia hasta que se aprueba
    crudo = mundo.temporal.read_bytes()
    encabezado = BASE.index(b"\r\n") + 2
    assert crudo.startswith(BASE[:encabezado]) and crudo.endswith(BASE[encabezado:])
    assert len(dataset.leer(crudo)) == 1 + 342 + 3


def test_repetir_sin_novedades_da_el_mismo_resultado(mundo):
    mundo.fuentes(Chile=publicado("3.5"), Brasil=rota)
    actualizar.actualizar(2026, ENERO)
    antes = mundo.archivos()
    for _ in range(3):
        actualizar.actualizar(2026, ENERO, kaggle=BASE)
    assert mundo.archivos() == antes


@pytest.mark.parametrize("fallo", [rota, explota, publicado("NaN"), publicado("-100"),
                                   publicado("4", controles={"la acumulada": (Decimal("3"), "0.02")})])
def test_un_pais_que_falla_no_detiene_ni_ensucia_a_los_demas(mundo, fallo):
    mundo.fuentes(Ecuador=fallo, Venezuela=publicado("100"))
    res = {r["pais"]: r for r in actualizar.actualizar(2026, ENERO)}
    assert mundo.valores() == {"Venezuela": "100.00%"}
    assert res["Ecuador"]["estado"] == "error" and res["Ecuador"]["detalle"]
    assert [p.stem for p in mundo.evidencias.rglob("*.json")] == ["Venezuela"]


def test_evidencia_fuera_del_csv(mundo):
    mundo.fuentes(Honduras=publicado("4.98", link="https://www.bch.hn/2026.pdf"))
    actualizar.actualizar(2026, ENERO)
    e = json.loads((mundo.evidencias / "2026/Honduras.json").read_text(encoding="utf-8"))
    assert (e["valor"], e["cita"], e["link"]) == ("4.98%", "prueba", "https://www.bch.hn/2026.pdf")
    fila = next(f for _, f in dataset.leer(mundo.temporal.read_bytes())[1:] if f[:2] == ["Honduras", "2026"])
    assert fila[2] == "https://www.bch.hn/2026.pdf" and len(fila) == 5


TODOS = {p.replace(" ", "_").replace(".", ""): publicado("1") for p in dataset.PAISES}


def test_con_los_18_termina_el_monitoreo_y_espera_la_aprobacion(mundo, monkeypatch, capsys):
    mundo.fuentes(**TODOS)
    assert actualizar.estado(2026, ENERO)[0]
    actualizar.actualizar(2026, ENERO)
    assert len(mundo.valores()) == 18 and mundo.csv.read_bytes() == BASE
    assert actualizar.estado(2026, ENERO) == (False, "2026: 18 de 18 países en Inflation_temporal.csv. Falta verificarlo y aprobarlo.")
    mundo.llamadas.clear()
    monkeypatch.setattr(sys, "argv", ["actualizar.py", "--anio", "2026"])
    monkeypatch.setattr(actualizar, "descargar_kaggle", lambda n: pytest.fail("no debía consultar Kaggle"))
    actualizar.main()
    assert mundo.llamadas == []


def test_aprobar_pasa_el_temporal_a_inflation_csv(mundo):
    mundo.fuentes(**TODOS)
    actualizar.actualizar(2026, ENERO)
    revisado = mundo.temporal.read_bytes()
    actualizar.aprobar(2026)
    assert mundo.csv.read_bytes() == revisado and not mundo.temporal.exists()
    assert actualizar.estado(2026, ENERO)[0] is False


def test_no_se_aprueba_un_archivo_incompleto_ni_inexistente(mundo):
    with pytest.raises(SystemExit, match="no hay archivo temporal"):
        actualizar.aprobar(2026)
    mundo.fuentes(**TODOS | {"Venezuela": pendiente})
    actualizar.actualizar(2026, ENERO)
    with pytest.raises(SystemExit, match="faltan 1 países de 2026: Venezuela"):
        actualizar.aprobar(2026)
    assert mundo.csv.read_bytes() == BASE and mundo.temporal.exists()


def test_el_resumen_muestra_tambien_lo_validado_antes(mundo, capsys):
    mundo.fuentes(Chile=publicado("3.5"))
    actualizar.actualizar(2026, ENERO)
    capsys.readouterr()
    mundo.fuentes()
    actualizar.actualizar(2026, ENERO)
    t = capsys.readouterr().out
    assert "| Chile | validado | 3.50% | prueba |" in t and t.count("| pendiente |") == 17


@pytest.mark.parametrize("hoy,seguir", [("2026-12-31", False), ("2027-01-01", True), ("2027-12-31", True)])
def test_no_empieza_antes_del_1_de_enero(mundo, hoy, seguir):
    assert actualizar.estado(2026, datetime.date.fromisoformat(hoy))[0] is seguir


@pytest.mark.parametrize("anio,hoy,seguir", [(2026, "2027-01-03", False), (2026, "2027-01-04", True), (2027, "2027-06-01", False)])
def test_la_primera_consulta_se_puede_aplazar_pero_no_adelantar(mundo, anio, hoy, seguir):
    assert actualizar.estado(anio, datetime.date.fromisoformat(hoy), datetime.date(2027, 1, 4))[0] is seguir


def test_retrospectiva_reporta_y_no_corrige(mundo, tmp_path, capsys):
    mundo.fuentes(Chile=publicado("3.5"), Colombia=publicado("5.2"))
    assert actualizar.retro(2025, tmp_path / "salida") == 1
    assert mundo.csv.read_bytes() == BASE and "| Colombia | DISCREPANCIA | 5.20% (CSV 5.10%)" in capsys.readouterr().out


# ---------- unión con la versión publicada en Kaggle ----------

def con_2026(crudo, **v):
    return dataset.agregar(crudo, 2026, {p: ("https://ejemplo.gob/x", Decimal(x)) for p, x in v.items()})


def test_kaggle_atrasado_no_borra_lo_ya_validado():
    local = con_2026(BASE, Chile="3.5", Brasil="4")
    assert actualizar.unir(BASE, local, 2026) == (local, [])


def test_kaggle_manda_en_lo_que_ya_publico():
    remoto, local = con_2026(BASE, Paraguay="3.1", Chile="3.6"), con_2026(BASE, Chile="3.5", Brasil="4")
    crudo, avisos = actualizar.unir(remoto, local, 2026)
    assert dataset.valores(crudo, 2026) == {"Paraguay": "3.10%", "Chile": "3.60%", "Brasil": "4.00%"}
    assert len(avisos) == 1 and "Chile 2026" in avisos[0]


@pytest.mark.parametrize("remoto", [b"<html>", BASE.replace(b"\r\n", b"\n"), BASE[:BASE.rindex(b"\r\n")]])
def test_kaggle_danado_o_incompleto_se_ignora(remoto):
    crudo, avisos = actualizar.unir(remoto, BASE, 2026)
    assert crudo == BASE and len(avisos) == 1


# ---------- avisos ----------

@pytest.mark.parametrize("dia,estados,avisa", [
    ("2027-01-11", ["pendiente"], False),               # lunes de enero: es normal que falten países
    ("2027-01-11", ["pendiente", "error"], True),
    ("2027-01-12", ["error"], False),                   # martes: el fallo queda en el resumen, sin correo diario
    ("2027-02-01", ["validado", "pendiente"], True),    # desde febrero, pendiente puede significar que la fuente cambió
    ("2027-02-01", ["validado"], False)])
def test_un_aviso_por_semana(dia, estados, avisa):
    assert actualizar.hay_que_avisar(2026, datetime.date.fromisoformat(dia), [{"estado": e} for e in estados]) is avisa
