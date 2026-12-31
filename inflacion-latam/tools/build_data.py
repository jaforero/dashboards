#!/usr/bin/env python3
"""Pasa el dataset de Kaggle al formato que lee el navegador.

Entrada: data/Inflation.csv   el archivo publicado en Kaggle (versión 18), sin tocar. Es la única fuente de cifras.
Salida:  inflation-data.js            window.INFL

Regla: ningún valor se corrige, se completa ni se mezcla con otra fuente. Si una cifra debe cambiar,
cambia primero en el dataset. El script vuelve a leer lo que escribió y se detiene si algo difiere.
Uso:  python3 inflacion-latam/tools/build_data.py
"""
import csv, json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
SRC = HERE / "data" / "Inflation.csv"
ROWS = 342   # 18 países por 19 años; una celda vacía es un año sin cifra oficial
YEARS = list(range(2007, 2026))
# iso3, nombre en el dataset, nombre en inglés, institución que cita el dataset y su página del IPC
C = [
    ("ARG", "Argentina", "Argentina", "INDEC", "https://www.indec.gob.ar/"),
    ("BOL", "Bolivia", "Bolivia", "Banco Central de Bolivia", "https://www.bcb.gob.bo/?q=indicadores_inflacion"),
    ("BRA", "Brasil", "Brazil", "Banco Central do Brasil · IBGE", "https://www.bcb.gov.br/"),
    ("CHL", "Chile", "Chile", "INE Chile", "https://www.ine.gob.cl/estadisticas/economia/indices-de-precio-e-inflacion/indice-de-precios-al-consumidor"),
    ("COL", "Colombia", "Colombia", "DANE", "https://www.dane.gov.co/"),
    ("CRI", "Costa Rica", "Costa Rica", "Banco Central de Costa Rica · INEC", "https://inec.cr/indicadores/indice-precios-al-consumidor"),
    ("ECU", "Ecuador", "Ecuador", "Banco Central del Ecuador · INEC", "https://www.ecuadorencifras.gob.ec/indice-de-precios-al-consumidor/"),
    ("SLV", "El Salvador", "El Salvador", "Banco Central de Reserva de El Salvador", "https://estadisticas.bcr.gob.sv/serie/indice-de-precios-al-consumidor-ipc"),
    ("GTM", "Guatemala", "Guatemala", "Banco de Guatemala", "https://www.banguat.gob.gt/es/page/inflacion-total"),
    ("HND", "Honduras", "Honduras", "Banco Central de Honduras", "https://www.bch.hn/"),
    ("MEX", "México", "Mexico", "Banco de México", "https://www.banxico.org.mx/portal-inflacion/inflacion.html"),
    ("NIC", "Nicaragua", "Nicaragua", "Banco Central de Nicaragua · INIDE", "https://www.inide.gob.ni/home/ipc"),
    ("PAN", "Panamá", "Panama", "INEC Panamá", "https://www.inec.gob.pa/avance/Default2.aspx?ID_CATEGORIA=2&ID_CIFRAS=10&ID_IDIOMA=1"),
    ("PRY", "Paraguay", "Paraguay", "Banco Central del Paraguay", "https://www.bcp.gov.py/web/institucional/indice-precios-al-consumidor-ipc"),
    ("PER", "Perú", "Peru", "INEI", "https://www.inei.gob.pe/estadisticas/indice-tematico/price-indexes/"),
    ("DOM", "Rep. Dominicana", "Dominican Rep.", "Banco Central de la República Dominicana", "http://www.bancentral.gov.do/"),
    ("URY", "Uruguay", "Uruguay", "INE Uruguay", "http://www.ine.gub.uy/"),
    ("VEN", "Venezuela", "Venezuela", "Banco Central de Venezuela · INE", "http://www.bcv.org.ve/estadisticas/consumidor"),
]


def main():
    iso = {n: i for i, n, *_ in C}
    raw = {}
    for r in csv.DictReader(open(SRC, encoding="utf-8-sig", newline="")):
        k = (iso[r["País"].strip()], int(r["Año"]))
        if k in raw:
            sys.exit(f"fila repetida: {k}")
        v = (r["Inflación Anual"] or "").strip().rstrip("%")
        raw[k] = float(v) if v else None
    if len(raw) != ROWS:
        sys.exit(f"se esperaban {ROWS} filas y hay {len(raw)}")

    js = {"years": YEARS, "countries": [{"iso": i, "es": n, "en": en, "inst": inst, "url": url, "v": [raw.get((i, y)) for y in YEARS]}
                                        for i, n, en, inst, url in C]}
    out = HERE / "inflation-data.js"
    out.write_text("/* Generado por tools/build_data.py desde data/Inflation.csv. No editar a mano. */\n"
                   "window.INFL=" + json.dumps(js, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")

    back = json.loads(out.read_text(encoding="utf-8").split("window.INFL=", 1)[1].rstrip().rstrip(";"))
    got = {(c["iso"], y): v for c in back["countries"] for y, v in zip(back["years"], c["v"])}
    if got != raw:
        sys.exit("la salida no es idéntica al dataset")
    print(f"{sum(v is not None for v in got.values())} valores y {sum(v is None for v in got.values())} vacíos, idénticos al dataset")


if __name__ == "__main__":
    main()
