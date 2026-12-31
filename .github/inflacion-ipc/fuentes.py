"""Un extractor por país. Cada uno lee la publicación oficial y devuelve la variación de diciembre contra diciembre.

Contrato: extractor(anio, cliente) devuelve
    Dato    si la autoridad ya publicó diciembre de `anio`
    None    si la fuente respondió bien y diciembre todavía no está
y lanza ErrorFuente si la fuente no se pudo leer o cambió de forma. Nunca devuelve un acumulado parcial.

`controles` son cifras de la misma autoridad que en diciembre deben coincidir con la interanual: la acumulada
enero-diciembre o el cociente de los índices de diciembre. Si alguna se aleja más de lo que explica el redondeo,
el dato se rechaza.
"""
import csv, html, io, json, re, zipfile
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from pathlib import Path
from urllib.parse import quote, urljoin

import openpyxl, pdfplumber, xlrd
from lxml import html as lhtml

from red import ErrorFuente

MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
ABREVIADOS = {m[:3]: i for i, m in enumerate(MESES, 1)} | {"sept": 9, "set": 9, "setiembre": 9}
N = r"[-−–]?\d+(?:[.,]\d+)?"                       # número con signo, coma o punto decimal
ENTRADA = Path(__file__).parent / "entrada"


@dataclass
class Dato:
    valor: Decimal                                 # como lo publica la autoridad; el CSV lo lleva a dos decimales
    cita: str                                      # qué dice la fuente y dónde
    controles: dict = field(default_factory=dict)  # {nombre: (cifra, tolerancia en puntos porcentuales)}
    link: str = None                               # solo si el enlace del año anterior apuntaba a un documento de ese año

    def comprobar(self):
        if not self.valor.is_finite() or self.valor <= -100:
            raise ErrorFuente(f"variación imposible: {self.valor}")
        for nombre, (cifra, tolerancia) in self.controles.items():
            if abs(cifra - self.valor) > Decimal(tolerancia):
                raise ErrorFuente(f"la interanual ({self.valor}) no concuerda con {nombre} ({cifra})")
        return self


# ---------- lectura ----------

def num(x):
    """Número de una celda o de un texto en formato 1.234,5 o 1234.5. None si no hay cifra («N.d.», «-», vacío)."""
    if x is None or isinstance(x, bool):
        return None
    s = re.sub(r"[\s\u00a0%]", "", str(x)).replace("−", "-").replace("–", "-")
    if "," in s:
        s = s.replace(".", "").replace(",", ".")
    try:
        return Decimal(s) if re.fullmatch(r"-?\d+(\.\d+)?([eE][-+]?\d+)?", s) else None
    except InvalidOperation:
        return None


def cociente(actual, previo):
    return (actual / previo - 1) * 100


def pagina(contenido, codificacion="utf-8"):
    t = lhtml.fromstring(contenido.decode(codificacion, "replace"))
    for x in t.xpath("//script|//style"):
        x.drop_tree()
    return t


def plano(x):
    return re.sub(r"\s+", " ", x if isinstance(x, str) else x.text_content()).strip()


def tablas(t):
    return [[[plano(c) for c in f.xpath("./td|./th")] for f in tb.xpath(".//tr")] for tb in t.xpath("//table")]


def enlace(t, base, patron):
    """Primer enlace cuya dirección o texto cumple el patrón."""
    for a in t.xpath("//a[@href]"):
        if re.search(patron, a.get("href"), re.I) or re.search(patron, plano(a), re.I):
            return urljoin(base, quote(a.get("href"), safe="/:?=&%.,()+"))
    return None


def libro(contenido):
    """{hoja: [filas]} de un .xls o .xlsx."""
    if contenido[:4] == b"PK\x03\x04":
        w = openpyxl.load_workbook(io.BytesIO(contenido), data_only=True)
        return {h.title: [list(f) for f in h.iter_rows(values_only=True)] for h in w.worksheets}
    try:
        b = xlrd.open_workbook(file_contents=contenido)
    except xlrd.XLRDError as e:
        raise ErrorFuente(f"no es un libro de Excel legible: {e}")
    return {h.name: [h.row_values(i) for i in range(h.nrows)] for h in b.sheets()}


def texto_pdf(contenido):
    if contenido[:5] != b"%PDF-":
        raise ErrorFuente("el documento no es un PDF")
    with pdfplumber.open(io.BytesIO(contenido)) as p:
        return "\n".join(pg.extract_text() or "" for pg in p.pages)


def mes(s):
    """Número del mes a partir de «Diciembre», «Setiembre», «DIC» o «SEPT». None si no es un mes."""
    s = s.lower().strip(" .")
    return MESES.index(s) + 1 if s in MESES else ABREVIADOS.get(s)


def mensual(filas):
    """{(año, mes): fila} de una hoja donde el año encabeza sus meses, en la misma columna o en la anterior."""
    r, anio = {}, None
    for f in filas:
        for c in f[:2]:
            s = str(c if c is not None else "").strip()
            a = re.fullmatch(r"((?:19|20)\d\d)(?:\.0)?\s*(?:\(\*\)|\*)?", s)
            if a:
                anio = int(a.group(1))
            elif anio and mes(s):
                r[anio, mes(s)] = f
    if not r:
        raise ErrorFuente("no reconozco la serie mensual de la hoja")
    return r


def de_serie(filas, anio, indice, interanual, acumulada=None, cita=""):
    """Dato a partir de una serie mensual oficial. Comprueba la interanual contra los índices de diciembre."""
    s = mensual(filas)
    act, prev = s.get((anio, 12)), s.get((anio - 1, 12))
    if not act or num(act[indice]) is None:
        return None
    if num(act[interanual]) is None or not prev or num(prev[indice]) is None:
        raise ErrorFuente(f"diciembre de {anio} está incompleto en la serie")
    i1, i0 = num(act[indice]), num(prev[indice])
    controles = {f"el cociente de índices {i1}/{i0}": (cociente(i1, i0), "0.02")}
    if acumulada is not None:
        controles["la acumulada enero-diciembre"] = (num(act[acumulada]), "0.02")
    return Dato(num(act[interanual]), cita, controles)


def buscar(patron, texto, que):
    m = re.search(patron, texto, re.I)
    if not m:
        raise ErrorFuente(f"no encuentro {que} en el documento")
    return m


# ---------- países ----------

def argentina(anio, c):
    t = c.pedir("https://www.indec.gob.ar/ftp/cuadros/economia/serie_ipc_divisiones.csv").decode("latin-1")
    filas = {f["Periodo"]: f for f in csv.DictReader(io.StringIO(t), delimiter=";")
             if f["Codigo"] == "0" and f["Region"] == "Nacional" and f["Clasificador"].startswith("Nivel general")}
    if f"{anio - 1}12" not in filas:
        raise ErrorFuente("la serie del INDEC no trae el nivel general nacional")
    f = filas.get(f"{anio}12")
    if not f:
        return None
    i1, i0 = num(f["Indice_IPC"]), num(filas[f"{anio - 1}12"]["Indice_IPC"])
    return Dato(num(f["v_i_a_IPC"]), f"serie_ipc_divisiones.csv · nivel general nacional · {anio}12 · v_i_a_IPC",
                {f"el cociente de índices {i1}/{i0}": (cociente(i1, i0), "0.06")},
                link="https://www.indec.gob.ar/indec/web/Nivel4-Tema-3-5-31")


def bolivia(anio, c):
    ts = tablas(pagina(c.pedir("https://www.bcb.gob.bo/?q=indicadores_inflacion")))
    mes = next((t for t in ts if t and t[0][:1] == ["Fecha"] and t[0][-1] == "Anual"), None)
    anual = next((t for t in ts if t and "Inflación 12 Meses" in t[0]), None)
    if not mes or not anual:
        raise ErrorFuente("cambiaron las tablas de indicadores de inflación del BCB")
    f = next((f for f in anual if f[0] == f"31 Diciembre {anio}"), None)
    m = next((f for f in mes if f[0] == f"Diciembre {anio}"), None)
    if not f and not m:
        return None
    if not f:
        return Dato(num(m[-1]), f"tabla mensual · {m[0]} · Anual {m[-1]}", {"la acumulada enero-diciembre": (num(m[-2]), "0.02")})
    return Dato(num(f[1]), f"tabla anual · {f[0]} · inflación 12 meses {f[1]}",
                {"la tabla mensual": (num(m[-1]), "0.01"), "la acumulada enero-diciembre": (num(m[-2]), "0.02")} if m else {})


def brasil(anio, c):
    """IPCA del IBGE en el sistema de series del Banco Central: 13522 (12 meses) y 433 (mensual)."""
    def sgs(serie):
        u = f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{serie}/dados?formato=json&dataInicial={{}}&dataFinal=31/12/{anio}"
        try:
            b = c.pedir(u.format(f"01/01/{anio}"), ausente_ok=True)       # sin datos en el rango, la API responde 404
        except ErrorFuente:                                               # a veces responde 304 sin contenido a un rango concreto
            b = c.pedir(u.format(f"01/12/{anio - 1}"), ausente_ok=True)
        return {} if b is None else {d["data"]: num(d["valor"]) for d in json.loads(b) if d["data"].endswith(str(anio))}
    v = sgs(13522).get(f"01/12/{anio}")
    if v is None:
        return None
    m, x = sgs(433), Decimal(1)
    if len(m) != 12:
        raise ErrorFuente("la serie mensual del IPCA no tiene los 12 meses")
    for k in m.values():
        x *= 1 + k / 100
    return Dato(v, f"SGS 13522 · 01/12/{anio} · IPCA acumulado en 12 meses", {"las 12 variaciones mensuales encadenadas": ((x - 1) * 100, "0.05")})


def chile(anio, c):
    base = "https://www.ine.gob.cl/estadisticas-por-tema/precios-e-inflacion/indice-de-precios-al-consumidor"
    b = c.pedir("https://www.ine.gob.cl/docs/default-source/" + quote(
        f"índice-de-precios-al-consumidor/boletines/español/{anio}/boletin-índice-de-precios-al-consumidor-diciembre-{anio}.pdf"), ausente_ok=True)
    if b is None:
        u = enlace(pagina(c.pedir(base)), base, rf"bolet[ií]n.*diciembre[ -]{anio}")
        if not u:
            return None
        b = c.pedir(u.replace("http://", "https://"))
    t = plano(texto_pdf(b))
    m = buscar(rf"En diciembre de {anio}, el.{{0,3}}ndice de Precios al Consumidor.{{0,200}}?acumulando ({N})\s?% en el a.{{1,3}}o y ({N})\s?% a doce meses", t, "la variación a doce meses")
    return Dato(num(m.group(2)), m.group(0), {"la acumulada en el año": (num(m.group(1)), "0")})


def colombia(anio, c):
    b = c.pedir(f"https://www.dane.gov.co/files/operaciones/IPC/dic{anio}/anex-IPC-dic{anio}.xlsx", ausente_ok=True)
    if b is None:
        u = "https://www.dane.gov.co/index.php/estadisticas-por-tema/precios-y-costos/indice-de-precios-al-consumidor-ipc/ipc-informacion-tecnica"
        if enlace(pagina(c.pedir(u)), u, rf"IPC/dic{anio}/"):
            raise ErrorFuente(f"el DANE ya enlaza diciembre de {anio}, pero el anexo cambió de nombre")
        return None
    h = libro(b)
    if "1" not in h or not any(re.search(rf"{anio} \(Diciembre\)", str(f[0])) for f in h["1"]):
        raise ErrorFuente("la hoja 1 del anexo no corresponde a diciembre")
    f = next((f for f in h["1"] if str(f[0]).strip() == str(anio)), None)
    if not f:
        raise ErrorFuente(f"la hoja 1 del anexo no trae {anio}")
    controles = {"la variación año corrido": (num(f[2]), "0")}
    total = next((f for f in h.get("6", []) if str(f[0]).strip() == "Total IPC"), None)
    if total:
        controles["el total de la hoja 6"] = ([num(x) for x in total if num(x) is not None][-1], "0")
    return Dato(num(f[3]), f"anex-IPC-dic{anio}.xlsx · hoja 1 · {anio} (Diciembre) · variación anual {f[3]}", controles)


def costa_rica(anio, c):
    for carpeta in (f"{anio + 1}-01", f"{anio + 1}-02"):
        for sufijo in ("-01", "-01a", "-02"):
            b = c.pedir(f"https://admin.inec.cr/sites/default/files/{carpeta}/coEconomIPC12{anio}{sufijo}.pdf", ausente_ok=True)
            if b:
                t = texto_pdf(b)
                buscar(rf"mensual, acumulada e interanual del índice general\s+por mes, {anio - 1} (?:-|–|y) {anio}", t, f"el cuadro de variaciones {anio - 1}-{anio}")
                f = re.findall(rf"^\s*Diciembre((?:\s+{N}){{6}})\s*$", t, re.M)
                if len(f) != 1:
                    raise ErrorFuente("no reconozco la fila de diciembre del cuadro")
                v = [num(x) for x in f[0].split()]
                return Dato(v[5], f"coEconomIPC12{anio}{sufijo}.pdf · fila Diciembre · {anio}: mensual {v[3]}, acumulada {v[4]}, interanual {v[5]}",
                            {"la acumulada enero-diciembre": (v[4], "0.02")})
    return None


def ecuador(anio, c):
    base = "https://www.ecuadorencifras.gob.ec/indice-de-precios-al-consumidor-ipc/"
    u = enlace(pagina(c.pedir(base)), base, r"Tabulados_y_series_historicas_Excel\.zip$")
    if not u:
        raise ErrorFuente("el INEC ya no enlaza las series históricas")
    with zipfile.ZipFile(io.BytesIO(c.pedir(u))) as z:
        nombre = next((n for n in z.namelist() if re.search(r"DECON_01_.*general.*\.xlsx$", n)), None)
        if not nombre:
            raise ErrorFuente("el archivo de series no trae el índice general")
        h = libro(z.read(nombre))

    def dic(hoja, a):
        fs = next((v for k, v in h.items() if hoja in k), [])
        cab = next((f for f in fs if str(f[0]).strip() == "Periodo"), None)
        f = next((f for f in fs if str(f[0]).strip() == str(a)), None)
        if not cab:
            raise ErrorFuente(f"no reconozco la hoja {hoja}")
        return num(f[cab.index("Diciembre")]) if f else None
    i1, i0 = dic("Índice", anio), dic("Índice", anio - 1)
    if i1 is None:
        return None
    return Dato(dic("Var_anu", anio), f"{nombre} · cuadro 3, variación anual nacional · diciembre {anio}",
                {"el cociente de índices": (cociente(i1, i0), "0.02"), "la acumulada enero-diciembre": (dic("Var_acum", anio), "0.02")})


def el_salvador(anio, c):
    """La serie del BCR se consulta con el formulario público del portal: 0 = índices, 2 = tasa anual."""
    base, ide = "https://estadisticas.bcr.gob.sv", 48
    rangos = {r["year"]: r["periodos"]["simbolo"] for r in json.loads(c.pedir(f"{base}/api/rangos/{ide}"))}
    if "Diciembre" not in rangos.get(anio, []):
        return None
    u = f"{base}/serie/indice-de-precios-al-consumidor-ipc"
    t = c.pedir(u).decode("utf-8")
    ficha = re.search(r'name="_token" value="([^"]+)"', t)
    vista = next((v for v in map(lambda x: json.loads(html.unescape(x)), re.findall(r'wire:initial-data="([^"]*)"', t))
                  if v["fingerprint"]["name"] == "vista-serie"), None)
    if not ficha or not vista or vista["serverMemo"]["data"].get("idPublic") != ide:
        raise ErrorFuente("cambió el formulario de consulta del BCR")

    def general(formula, desde, mes):
        campos = {"formula": formula, "yInicio": str(desde), "nInicio": mes, "yFin": str(anio), "nFin": "12"}
        cambios = [{"type": "syncInput", "payload": {"id": k, "name": k, "value": v}} for k, v in campos.items()]
        cambios.append({"type": "callMethod", "payload": {"id": "f", "method": "filtrar", "params": []}})
        r = c.pedir(f"{base}/livewire/message/vista-serie", "POST", json={"fingerprint": vista["fingerprint"], "serverMemo": vista["serverMemo"], "updates": cambios},
                    headers={"X-CSRF-TOKEN": ficha.group(1), "X-Livewire": "true", "Accept": "application/json", "Referer": u})
        ts = tablas(lhtml.fromstring(json.loads(r)["effects"]["html"]))
        conceptos = next((t for t in ts if t and t[0] == ["Concepto"]), [])
        cifras = next((t for t in ts if len(t) > 2 and t[0][-1:] == [str(anio)] and t[1][-1:] == ["Dic"]), None)
        fila = next((i for i, f in enumerate(conceptos) if f and f[0].startswith("1 Índice general")), None)
        if cifras is None or fila is None:
            raise ErrorFuente("no reconozco la tabla de resultados del BCR")
        return [num(x) for x in cifras[fila]]
    v, ind = general("2", anio, "01")[-1], general("0", anio - 1, "12")
    if v is None or len(ind) != 13 or None in (ind[0], ind[-1]):
        raise ErrorFuente("el BCR no devolvió la tasa anual o los índices de diciembre")
    return Dato(v, f"IPC, índice general · tasa de crecimiento anual · diciembre {anio}: {v}",
                {f"el cociente de índices {ind[-1]}/{ind[0]}": (cociente(ind[-1], ind[0]), "0.02")})


def guatemala(anio, c):
    ts = tablas(pagina(c.pedir("https://www.banguat.gob.gt/sites/default/files/banguat/imm/imm01.htm"), "latin-1"))
    fs = [[x for x in f if x] for t in ts for f in t]
    cab = next((f for f in fs if f and f[0] == "Periodo"), None)
    if not cab or ["RITMO INFLACIONARIO"] not in fs:
        raise ErrorFuente("cambió la tabla del ritmo inflacionario")
    f = next((f for f in fs if f and f[0] == "Diciembre"), None)
    if not f or str(anio - 1) not in cab or len(f) <= cab.index(str(anio - 1)):
        raise ErrorFuente("la fila de diciembre está incompleta")
    if str(anio) not in cab or len(f) <= cab.index(str(anio)):
        return None
    v = f[cab.index(str(anio))]
    return Dato(num(v), f"Inflación total, ritmo inflacionario · Diciembre {anio}: {v}")


def honduras(anio, c):
    u = "https://www.bch.hn/estadisticos/GIE/LIBIPC/" + quote(f"Índice de Precios al Consumidor Diciembre {anio}.pdf")
    b = c.pedir(u, ausente_ok=True)
    if b is None:
        return None
    t = texto_pdf(b)
    # Cuadro 1: índice de 4 años, variación mensual de 4 años, interanual de 4 años
    f = [[num(x) for x in m.split()] for m in re.findall(rf"^\s*Diciembre((?:\s+{N}){{11,12}})\s*$", t, re.M)]
    if not f or not re.search(rf"diciembre de {anio}", t, re.I):
        raise ErrorFuente("no reconozco el cuadro 1 del informe")
    v = f[0][-1]
    citas = [num(x) for x in re.findall(rf"interanual[^.%]{{0,120}}?({N})\s?%", plano(t), re.I)]
    if v not in citas:
        raise ErrorFuente(f"el texto del informe no menciona la interanual del cuadro 1 ({v})")
    return Dato(v, f"Cuadro No.1 · Diciembre {anio} · interanual {v}", {"el cociente de índices": (cociente(f[0][3], f[0][2]), "0.03")}, link=u)


def mexico(anio, c):
    base = "https://www.banxico.org.mx/tipcamb/"
    series = ["SP30577", "SP30578", "SP30579", "SP74660", "SP74661", "SP74662", "SP74663", "SP74664", "SP74665"]   # la consulta del portal las pide juntas
    b = json.loads(c.pedir(f"{base}datosieajax?accion=dato&idSeries={','.join(series)}&decimales={','.join('2' * 9)}&fecha=01/12/{anio}"))
    if not b.get("header", {}).get("exito") or len(b.get("body", [])) != 9:
        raise ErrorFuente("cambió la respuesta del portal de inflación")
    anual, acum = (num(b["body"][i].get("mensaje")) for i in (1, 2))
    if anual is None:
        return None
    return Dato(anual, f"Portal de inflación · INPC general · diciembre {anio} · anual (SP30578) {anual}", {"la acumulada en el año (SP30579)": (acum, "0.01")})


def nicaragua(anio, c):
    base = "https://www.inide.gob.ni/home/ipc"
    u = enlace(pagina(c.pedir(base)), base, r"/docs/ipc/.*cuadros?_?estad.*\.xlsx?$")
    if not u:
        raise ErrorFuente("el INIDE ya no enlaza los cuadros del IPC")
    fs = next(iter(libro(c.pedir(u)).values()))
    if "nacional" not in " ".join(str(x) for f in fs[:8] for x in f[2:3]).lower():
        raise ErrorFuente("la primera hoja no es el IPC nacional")
    return de_serie(fs, anio, 2, 5, 4, f"{u.split('/')[-1]} · cuadro II-1-06 · IPC nacional · diciembre {anio} · interanual")


def panama(anio, c):
    base = "https://www.inec.gob.pa/avance/Default2.aspx?ID_CATEGORIA=2&ID_CIFRAS=10&ID_IDIOMA=1"
    t = pagina(c.pedir(base))
    for a in t.xpath("//a[contains(@href, '.xlsx')]"):
        if re.search(r"NACIONAL URBANO Y SU VARIACIÓN PORCENTUAL MENSUAL, INTERANUAL Y ACUMULADA", plano(a.getparent().getparent())):
            fs = next(iter(libro(c.pedir(urljoin(base, quote(a.get("href"))))).values()))
            return de_serie(fs, anio, 1, 3, cita=f"Anexo 4 · IPC nacional urbano · diciembre {anio} · variación interanual")
    raise ErrorFuente("el INEC ya no enlaza la serie nacional del IPC")


def paraguay(anio, c):
    """El portal del BCP rechaza clientes automáticos. Alternativa: su Excel del IPC en entrada/<año>/Paraguay.xlsx."""
    local = ENTRADA / str(anio) / "Paraguay.xlsx"
    if local.exists():
        b = local.read_bytes()
        c.anotar(f"entrada/{anio}/Paraguay.xlsx (aportado a mano)", b)
    else:
        base = "https://www.bcp.gov.py/web/institucional/indice-precios-al-consumidor-ipc"
        u = enlace(pagina(c.pedir(base)), base, r"IPC_desde_1950.*\.xlsx")
        if not u:
            raise ErrorFuente("el BCP ya no enlaza la serie empalmada del IPC")
        b = c.pedir(u)
    for hoja, fs in libro(b).items():
        cab = [[plano(str(x or "")).upper() for x in f] for f in fs[:20]]
        col = {n: next((f.index(n) for f in cab if n in f), None) for n in ("GENERAL", "ACUMULADO", "INTERANUAL")}
        if None not in col.values() and any("PRECIOS AL CONSUMIDOR" in x for f in cab for x in f):
            break
    else:
        raise ErrorFuente("no reconozco las columnas de la serie empalmada del IPC")
    s = mensual(fs)
    act, prev = s.get((anio, 12)), s.get((anio - 1, 12))
    if not prev:
        raise ErrorFuente(f"la serie del IPC no trae diciembre de {anio - 1}")
    if not act or num(act[col["INTERANUAL"]]) is None:
        return None
    un_decimal = lambda f, n: num(f[col[n]]).quantize(Decimal("0.1"), ROUND_HALF_UP)       # así publica el BCP sus cifras
    v, i1, i0 = un_decimal(act, "INTERANUAL"), num(act[col["GENERAL"]]), num(prev[col["GENERAL"]])
    return Dato(v, f"IPC, serie empalmada, base diciembre 2017 · hoja {hoja} · DIC {anio} · interanual {v}",
                {"la acumulada enero-diciembre": (un_decimal(act, "ACUMULADO"), "0.1"), f"el cociente de índices {i1}/{i0}": (cociente(i1, i0), "0.12")})


def peru(anio, c):
    base = "https://www.inei.gob.pe/estadisticas/indice-tematico/price-indexes/"
    u = enlace(pagina(c.pedir(base)), base, r"consumidor-nivel_nacional.*\.xlsx$")
    if not u:
        raise ErrorFuente("el INEI ya no enlaza el IPC a nivel nacional")
    hoja, fs = next(iter(libro(c.pedir(u)).items()))
    if "nacional" not in " ".join(str(f[0]) for f in fs[:4]).lower():
        raise ErrorFuente("la hoja no es el IPC a nivel nacional")
    d = de_serie(fs, anio, 2, 5, 4, f"{u.split('/')[-1]} · {hoja} · nivel nacional · diciembre {anio} · anual")
    if d:
        d.link = base
    return d


def dominicana(anio, c):
    fs = next(iter(libro(c.pedir("https://cdn.bancentral.gov.do/documents/estadisticas/precios/documents/ipc_base_2019-2020.xls")).values()))
    if not any("12 meses" in map(str, f) for f in fs[:9]):
        raise ErrorFuente("cambiaron las columnas de la serie del IPC")
    return de_serie(fs, anio, 2, 5, 4, f"ipc_base_2019-2020.xls · diciembre {anio} · variación a 12 meses")


def uruguay(anio, c):
    b = c.pedir(f"https://www.gub.uy/instituto-nacional-estadistica/comunicacion/publicaciones/indice-precios-del-consumo-ipc-diciembre-{anio}", ausente_ok=True)
    if b is None:
        return None
    m = buscar(rf"El IPC de diciembre (?:de )?{anio} registró.{{0,80}}?acumulada en el año (?:de )?({N})\s?% y en los últimos 12 meses (?:de )?({N})\s?%",
               plano(pagina(b)), "la variación en los últimos 12 meses")
    return Dato(num(m.group(2)), m.group(0), {"la acumulada en el año": (num(m.group(1)), "0.01")})


def venezuela(anio, c):
    base = "https://www.bcv.org.ve/estadisticas/consumidor"
    t = pagina(c.pedir(base))
    u = enlace(t, base, r"/4_5_7\.xls$")
    if not u:
        raise ErrorFuente("el BCV ya no enlaza el INPC desde 2008")
    s = mensual(next(iter(libro(c.pedir(u)).values())))
    if (anio - 1, 12) not in s:
        raise ErrorFuente("la serie del INPC está incompleta")
    i1 = num(s[anio, 12][1]) if (anio, 12) in s else None
    if i1 is None:
        return None
    calculada = cociente(i1, num(s[anio - 1, 12][1]))
    u = enlace(t, base, r"variaciones_acumuladas.*\.xls")
    for f in next(iter(libro(c.pedir(u)).values())) if u else []:
        if str(f[0]).strip() in (str(anio), f"{anio}.0"):
            v = next(x for x in map(num, f[1:]) if x is not None)
            return Dato(v, f"{u.split('/')[-1]} · índice general nacional · variación acumulada {anio}: {v}", {"el cociente de índices del INPC": (calculada, "0.06")})
    return Dato(calculada.quantize(Decimal("0.1"), ROUND_HALF_UP),   # el BCV publica sus variaciones con un decimal
                f"4_5_7.xls · INPC diciembre {anio} entre diciembre {anio - 1} · calculada con los índices oficiales, a un decimal como publica el BCV")


# país: (extractor, dominios oficiales admitidos)
FUENTES = {
    "Argentina": (argentina, ["indec.gob.ar"]),
    "Bolivia": (bolivia, ["bcb.gob.bo"]),
    "Brasil": (brasil, ["bcb.gov.br"]),
    "Chile": (chile, ["ine.gob.cl"]),
    "Colombia": (colombia, ["dane.gov.co"]),
    "Costa Rica": (costa_rica, ["inec.cr", "stinecdtiprod01.blob.core.windows.net"]),   # almacenamiento de los PDF del INEC
    "Ecuador": (ecuador, ["ecuadorencifras.gob.ec"]),
    "El Salvador": (el_salvador, ["bcr.gob.sv"]),
    "Guatemala": (guatemala, ["banguat.gob.gt"]),
    "Honduras": (honduras, ["bch.hn"]),
    "México": (mexico, ["banxico.org.mx"]),
    "Nicaragua": (nicaragua, ["inide.gob.ni"]),
    "Panamá": (panama, ["inec.gob.pa"]),
    "Paraguay": (paraguay, ["bcp.gov.py"]),
    "Perú": (peru, ["inei.gob.pe"]),
    "Rep. Dominicana": (dominicana, ["bancentral.gov.do"]),
    "Uruguay": (uruguay, ["gub.uy"]),
    "Venezuela": (venezuela, ["bcv.org.ve"]),
}
