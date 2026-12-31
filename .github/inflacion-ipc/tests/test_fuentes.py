"""Los 18 extractores con documentos mínimos que imitan el formato de cada fuente. Sin red.

Cada país se prueba en tres situaciones: diciembre publicado, solo hasta noviembre y diciembre con una cifra que se
contradice. Los documentos reales de diciembre de 2025 se comprueban aparte con `actualizar.py --retro 2025`.
"""
import html, io, json, re, sys, zipfile
from decimal import Decimal
from pathlib import Path

import openpyxl, pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import dataset, fuentes, red
from fuentes import MESES, ErrorFuente

A = 2025
CSV = dataset.valores((Path(fuentes.__file__).parent / "Inflation.csv").read_bytes(), A)
OK, NOVIEMBRE, MAL = "publicado", "hasta noviembre", "contradictorio"


class Falso:
    """Cliente sin red: {patrón de la dirección: contenido}. Lo que no está responde 404."""

    def __init__(self, documentos):
        self.mapa, self.documentos = documentos, []

    def pedir(self, url, metodo="GET", ausente_ok=False, **kw):
        for patron, b in self.mapa.items():
            if re.search(patron, url):
                b = b(url, kw) if callable(b) else b
                if b is not None:
                    return b if isinstance(b, bytes) else b.encode("utf-8")
        if ausente_ok:
            return None
        raise ErrorFuente(f"404 {url}")

    def anotar(self, origen, contenido):
        self.documentos.append(origen)


def xlsx(**hojas):
    w = openpyxl.Workbook()
    w.remove(w.active)
    for nombre, filas in hojas.items():
        h = w.create_sheet(nombre)
        for f in filas:
            h.append(f)
    b = io.BytesIO()
    w.save(b)
    return b.getvalue()


def tabla(filas):
    return "<table>" + "".join("<tr>" + "".join(f"<td>{c}</td>" for c in f) + "</tr>" for f in filas) + "</table>"


def serie(caso, titulo, valor, columnas, previo=100.0):
    """Hoja mensual: el año encabeza sus meses. columnas(índice, acumulada, interanual) arma las celdas."""
    v = float(valor.rstrip("%"))
    filas = [[titulo], ["Año y mes"]]
    for a in (A - 1, A):
        filas.append([a])
        for i, m in enumerate(MESES[:11 if a == A and caso == NOVIEMBRE else 12]):
            indice = previo * (1 + v / 100 * (i + 1) / 12) if a == A else previo
            anual = 9.99 if caso == MAL and i == 11 else v
            filas.append([m.capitalize(), *columnas(indice, v * (i + 1) / 12, anual)])
    return filas


# ---------- un documento por país ----------

def argentina(caso):
    f = ["Codigo;Descripcion;Clasificador;Periodo;Indice_IPC;v_m_IPC;v_i_a_IPC;Region"]
    for p, i, v in (("202412", "7694,0075", "117,8"), ("202511", "9841,3581", "31,4"), ("202512", "10121,3", "91,5" if caso == MAL else "31,5")):
        if p != "202512" or caso != NOVIEMBRE:
            f += [f"0;NIVEL GENERAL;Nivel general y divisiones COICOP;{p};{i};2,8;{v};Nacional", f"0;NIVEL GENERAL;Nivel general y divisiones COICOP;{p};1;1;99,9;GBA"]
    return {"serie_ipc_divisiones": "\n".join(f)}


def bolivia(caso):
    mes = [["Fecha", "Mensual", "Acumulada", "Anual"], ["Noviembre 2025", "0,5%", "19,69%", "20,33%"]]
    anual = [["Fecha", "Inflación 12 Meses"], ["31 Diciembre 2024", "9,97%"]]
    if caso != NOVIEMBRE:
        mes.insert(1, ["Diciembre 2025", "0,59%", "20,40%", "20,40%"])
        anual.insert(1, ["31 Diciembre 2025", "24,40%" if caso == MAL else "20,40%"])
    return {"indicadores_inflacion": tabla(mes) + tabla(anual)}


def brasil(caso):
    n = 11 if caso == NOVIEMBRE else 12
    doce = [{"data": f"01/{m:02d}/{A}", "valor": "9.26" if caso == MAL else "4.26"} for m in range(1, n + 1)]
    return {r"sgs\.13522": json.dumps(doce), r"sgs\.433/": json.dumps([{"data": f"01/{m:02d}/{A}", "valor": "0.348"} for m in range(1, n + 1)])}


def chile(caso):
    if caso == NOVIEMBRE:
        return {"indice-de-precios-al-consumidor$": "<a href='/docs/boletin-noviembre-2025.pdf'>Boletín IPC noviembre 2025</a>"}
    return {"diciembre-2025.pdf": f"En diciembre de {A}, el Índice de Precios al Consumidor (IPC) anotó una variación mensual de\n-0,2%, acumulando 3,5% en el año y "
                                  f"{'3,9' if caso == MAL else '3,5'}% a doce meses."}


def colombia(caso):
    if caso == NOVIEMBRE:
        return {"ipc-informacion-tecnica": "<a href='/files/operaciones/IPC/nov2025/anex-IPC-nov2025.xlsx'>Anexo</a>"}
    h1 = [["Total, Índice de Precios al Consumidor"], ["2016 - 2025 (Diciembre)"], ["Año", "Mensual", "Año corrido", "Anual"],
          [2024, 0.46, 5.2, 5.2], [2025, 0.27, 5.1, 7.1 if caso == MAL else 5.1]]
    return {"anex-IPC-dic2025": xlsx(**{"1": h1, "6": [["Total IPC", 100.0, 5.1]]})}


def costa_rica(caso):
    if caso == NOVIEMBRE:
        return {}
    return {"coEconomIPC122025-01": "Costa Rica. Variación porcentual mensual, acumulada e interanual del índice general\npor mes, 2024 - 2025\n"
                                    "Noviembre 0,10 -0,10 -0,10 0,07 -1,31 -0,40\n"
                                    f"Diciembre 0,94 0,84 0,84 0,08 -1,23 {'1,23' if caso == MAL else '-1,23'}\n"}


def ecuador(caso):
    mes = [m.capitalize() for m in MESES]

    def hoja(previo, actual):
        return [["INEC"], ["Periodo", *mes], [A - 1, *[previo] * 12], [A, *[actual] * 11, None if caso == NOVIEMBRE else actual]]
    libro = xlsx(**{"1. Índice": hoja(100, 101.91), "2. Var_acum": hoja(0.53, 1.91), "3. Var_anu": hoja(0.53, 5.91 if caso == MAL else 1.91)})
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("DECON_01_IPC_ind_var_general_2025_12.xlsx", libro)
    return {"indice-de-precios-al-consumidor-ipc/$": "<a href='/x/Tabulados_y_series_historicas_Excel.zip'>Series</a>", r"\.zip$": b.getvalue()}


def el_salvador(caso):
    vista = {"fingerprint": {"name": "vista-serie"}, "serverMemo": {"data": {"idPublic": 48}}}

    def consulta(url, kw):
        campos = {u["payload"].get("name"): u["payload"].get("value") for u in kw["json"]["updates"]}
        cifras = {"2": ["9.91" if caso == MAL else "0.91"] * 12, "0": ["128.93", *["130"] * 11, "130.10"]}[campos["formula"]]
        t = tabla([["Concepto"], ["-"], ["1 Índice general"]]) + tabla([[str(A)], ["Dic"], cifras])
        return json.dumps({"effects": {"html": f"<div>{t}</div>"}})
    simbolos = [m.capitalize() for m in MESES[:11 if caso == NOVIEMBRE else 12]]
    return {"api/rangos": json.dumps([{"year": A, "periodos": {"simbolo": simbolos}}]), "livewire": consulta,
            "serie/indice": f'<input name="_token" value="t"><div wire:initial-data="{html.escape(json.dumps(vista))}"></div>'}


def guatemala(caso):
    dic = ["Diciembre", "1.70", *([] if caso == NOVIEMBRE else ["1.65"])]
    return {"imm01": tabla([["RITMO INFLACIONARIO"], ["Periodo", "2024", "2025"], ["Noviembre", "1.50", "1.26"], dic])}


def honduras(caso):
    if caso == NOVIEMBRE:
        return {}
    return {"Diciembre%202025": "En diciembre de 2025, la variación interanual del Índice fue de 4.98%.\n"
                                f"Diciembre 404.6 425.6 442.1 {'484.1' if caso == MAL else '464.1'} 0.37 0.52 0.45 0.35 9.80 5.19 3.88 4.98\n"}


def mexico(caso):
    anual, acum = {OK: ("3.69", "3.69"), NOVIEMBRE: ("N/E", "N/E"), MAL: ("3.69", "3.99")}[caso]
    return {"datosieajax": json.dumps({"header": {"exito": True}, "body": [{"mensaje": x} for x in ("0.28", anual, acum, *["1"] * 6)]})}


def nicaragua(caso):
    return {"home/ipc": "<a href='/docs/ipc/2025/Cuadros_Estadisticos_IPC.xlsx'>Cuadros</a>",
            r"\.xlsx$": xlsx(h=[["", "", "IPC nacional"], *serie(caso, "IPC", CSV["Nicaragua"], lambda i, ac, an: ["", i, 0.1, ac, an])])}


def panama(caso):
    return {"Default2": "<table><tr><td>Anexo 4. ÍNDICE DE PRECIOS AL CONSUMIDOR NACIONAL URBANO Y SU VARIACIÓN PORCENTUAL MENSUAL, INTERANUAL Y ACUMULADA</td>"
                        "<td><a href='a4.xlsx'>Excel</a></td></tr></table>",
            "a4.xlsx": xlsx(h=serie(caso, "República de Panamá", CSV["Panamá"], lambda i, ac, an: [i, 0.1, an, ac]))}


def excel_bcp(caso):
    """Filas y encabezados del Excel del BCP; las cifras de DIC 2025 y DIC 2024 son las publicadas."""
    f = [[None]] * 8 + [["ÍNDICE DE PRECIOS AL CONSUMIDOR"], ["ÁREA METROPOLITANA DE ASUNCIÓN"], ["SERIE EMPALMADA"], ["Año Base diciembre 2017=100"],
         ["AÑO/MES", "ALIMENTOS", "VIVIENDA", "VESTIDO", "GASTOS", "INDICE", "VARIACIONES"],
         [None, None, None, None, "VARIOS", "GENERAL", "MENSUAL", "ACUMULADO", "INTERANUAL"], [None],
         [A - 1, 1, 1, 1, 1, 133.0], [None], ["SEPT", 1, 1, 1, 1, 134.0, 0.1, 3.0, 4.0], ["DIC", 1, 1, 1, 1, 134.7, 0.2, 3.8, 3.8], [None],
         [A, 1, 1, 1, 1, 138.0], [None], ["NOV", 156.3, 123.9, 120.7, 134.3, 139.3, 0.2, 3.4, 4.1]]
    if caso != NOVIEMBRE:
        f.append(["DIC", 155.6, 123.9, 120.8, 133.9, 138.9, -0.3, 3.1, 5.1 if caso == MAL else 3.1])
    return xlsx(IPC=f)


def paraguay(caso):
    return {"indice-precios-al-consumidor-ipc$": "<a href='/documents/1/IPC_desde_1950_Empalmada_Web+BCP+PE.xlsx/adb0?t=1'>Serie</a>", "IPC_desde_1950": excel_bcp(caso)}


def peru(caso):
    return {"price-indexes/$": "<a href='/m/n02_indice-precios_al_consumidor-nivel_nacional_dic25.xlsx'>Nacional</a>",
            r"\.xlsx$": xlsx(h=serie(caso, "INDICE DE PRECIOS AL CONSUMIDOR A NIVEL NACIONAL", CSV["Perú"], lambda i, ac, an: ["", i, 0.1, ac, an]))}


def dominicana(caso):
    filas = [["", "", "", "Mensual", "con Dic.", "12 meses"], *serie(caso, "IPC", CSV["Rep. Dominicana"], lambda i, ac, an: ["", i, 0.1, ac, an])]
    return {"ipc_base": xlsx(h=filas)}


def uruguay(caso):
    if caso == NOVIEMBRE:
        return {}
    return {"ipc-diciembre-2025": f"<p>El IPC de Diciembre 2025 registró una variación mensual de -0,09%, acumulada en el año {'4,65' if caso == MAL else '3,65'}% y en los últimos 12 meses de 3,65%</p>"}


def venezuela(caso):
    s = [["ÍNDICE NACIONAL"], [A, None], *([] if caso == NOVIEMBRE else [["Diciembre", 575.3]]), ["Noviembre", 500.0], [A - 1, None], ["Diciembre", 100.0]]
    return {"estadisticas/consumidor$": "<a href='/f/4_5_7.xls'>INPC</a><a href='/f/4_5_1_variaciones_acumuladas_2025.xls'>Var</a>", "4_5_7": xlsx(h=s),
            "variaciones_acumuladas": xlsx(h=[["PERÍODO", ""], [str(A), None, 175.3 if caso == MAL else 475.3]])}


DOCUMENTOS = {"Argentina": argentina, "Bolivia": bolivia, "Brasil": brasil, "Chile": chile, "Colombia": colombia, "Costa Rica": costa_rica,
              "Ecuador": ecuador, "El Salvador": el_salvador, "Guatemala": guatemala, "Honduras": honduras, "México": mexico, "Nicaragua": nicaragua,
              "Panamá": panama, "Paraguay": paraguay, "Perú": peru, "Rep. Dominicana": dominicana, "Uruguay": uruguay, "Venezuela": venezuela}


@pytest.fixture(autouse=True)
def pdf_de_texto(monkeypatch, tmp_path):
    monkeypatch.setattr(fuentes, "texto_pdf", lambda b: b.decode("utf-8"))
    monkeypatch.setattr(fuentes, "ENTRADA", tmp_path)


def test_hay_un_extractor_por_cada_uno_de_los_18_paises():
    assert set(fuentes.FUENTES) == set(DOCUMENTOS) == set(dataset.PAISES) and len(dataset.PAISES) == 18


@pytest.mark.parametrize("pais", DOCUMENTOS)
def test_diciembre_publicado(pais):
    d = fuentes.FUENTES[pais][0](A, Falso(DOCUMENTOS[pais](OK))).comprobar()
    assert dataset.formato(d.valor) == CSV[pais]


@pytest.mark.parametrize("pais", DOCUMENTOS)
def test_hasta_noviembre_queda_pendiente(pais):
    """La interanual o la acumulada de noviembre nunca pasa por anual."""
    assert fuentes.FUENTES[pais][0](A, Falso(DOCUMENTOS[pais](NOVIEMBRE))) is None


@pytest.mark.parametrize("pais", [p for p in DOCUMENTOS if p != "Guatemala"])   # su tabla trae una sola cifra: no hay con qué contrastar
def test_una_cifra_que_se_contradice_se_rechaza(pais):
    with pytest.raises(ErrorFuente):
        fuentes.FUENTES[pais][0](A, Falso(DOCUMENTOS[pais](MAL))).comprobar()


DIRECTOS = ["Brasil", "Chile", "Colombia", "Costa Rica", "Honduras", "Uruguay"]   # piden primero un documento que puede no existir


@pytest.mark.parametrize("pais", [p for p in DOCUMENTOS if p not in DIRECTOS])
def test_una_pagina_irreconocible_es_error_y_no_pendiente(pais):
    with pytest.raises(Exception):
        fuentes.FUENTES[pais][0](A, Falso({"": "<html><body>En mantenimiento</body></html>"}))


def test_paraguay_con_el_excel_aportado_a_mano(tmp_path):
    (tmp_path / "2025").mkdir()
    (tmp_path / "2025/Paraguay.xlsx").write_bytes(excel_bcp(OK))
    c = Falso({})
    d = fuentes.paraguay(A, c).comprobar()
    assert dataset.formato(d.valor) == "3.10%" and len(d.controles) == 2 and "aportado a mano" in c.documentos[0]


def test_paraguay_con_un_excel_de_otra_cosa_o_atrasado(tmp_path):
    (tmp_path / "2025").mkdir()
    (tmp_path / "2025/Paraguay.xlsx").write_bytes(xlsx(h=[["Tasas de interés"], ["DIC", 1, 2, 3]]))
    with pytest.raises(ErrorFuente):
        fuentes.paraguay(A, Falso({}))
    (tmp_path / "2025/Paraguay.xlsx").write_bytes(excel_bcp(NOVIEMBRE))
    assert fuentes.paraguay(A, Falso({})) is None


@pytest.mark.parametrize("s,n", [("Diciembre", 12), ("DIC", 12), ("SEPT", 9), ("Setiembre", 9), ("ene.", 1), ("Indice", None), ("Marca", None), ("", None)])
def test_meses(s, n):
    assert fuentes.mes(s) == n


@pytest.mark.parametrize("x,v", [("1.234,5", "1234.5"), ("-1,23", "-1.23"), ("−0,4 %", "-0.4"), (0.0, "0.0"), ("0", "0"), ("N.d.", None), ("-", None), ("", None), (None, None)])
def test_numeros(x, v):
    assert fuentes.num(x) == (None if v is None else Decimal(v))


@pytest.mark.parametrize("url", ["https://www.imf.org/x", "https://api.worldbank.org/x", "https://tradingeconomics.com/x", "https://www.cepal.org/x",
                                 "http://www.ine.gob.cl/x", "https://www.ine.gob.cl.ejemplo.com/x"])
def test_solo_se_consultan_dominios_oficiales(url, monkeypatch):
    c = red.Cliente(["ine.gob.cl"])
    monkeypatch.setattr(c.s, "request", lambda *a, **k: pytest.fail("no debía salir a la red"))
    with pytest.raises(ErrorFuente, match="no autorizado"):
        c.pedir(url)


def test_ninguna_fuente_es_agregador():
    vetados = re.compile(r"imf|un\.org|worldbank|bancomundial|cepal|eclac|oecd|tradingeconomics|statista|investing|countryeconomy|datosmacro")
    assert not [d for _, ds in fuentes.FUENTES.values() for d in ds if vetados.search(d)]


class Respuesta:
    def __init__(self, codigo, url="https://www.ine.gob.cl/x", previas=()):
        self.status_code, self.url, self.history, self.content = codigo, url, list(previas), b"x"


def test_404_es_pendiente_y_403_es_error(monkeypatch):
    c = red.Cliente(["ine.gob.cl"])
    monkeypatch.setattr(c.s, "request", lambda *a, **k: Respuesta(404))
    assert c.pedir("https://www.ine.gob.cl/x", ausente_ok=True) is None
    monkeypatch.setattr(c.s, "request", lambda *a, **k: Respuesta(403))
    with pytest.raises(ErrorFuente, match="403"):
        c.pedir("https://www.ine.gob.cl/x", ausente_ok=True)


def test_reintenta_y_no_sigue_a_dominios_ajenos(monkeypatch):
    monkeypatch.setattr(red, "ESPERA", 0)
    c, respuestas = red.Cliente(["ine.gob.cl"]), [Respuesta(503), Respuesta(503), Respuesta(200)]
    monkeypatch.setattr(c.s, "request", lambda *a, **k: respuestas.pop(0))
    assert c.pedir("https://www.ine.gob.cl/x") == b"x" and len(c.documentos) == 1
    monkeypatch.setattr(c.s, "request", lambda *a, **k: Respuesta(200, "https://otro.com/x", [Respuesta(302)]))
    with pytest.raises(ErrorFuente, match="redirige"):
        c.pedir("https://www.ine.gob.cl/x")
