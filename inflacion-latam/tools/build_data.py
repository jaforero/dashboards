#!/usr/bin/env python3
"""Construye los datos de /inflacion-latam/.

Entradas (data/):
  fuente_kaggle_v16.csv   las 338 filas del dataset publicado en Kaggle, sin tocar
  correcciones.csv        cada celda que cambia, con su valor original, su fuente oficial y el motivo
Salidas:
  data/inflacion_latam.csv   serie que muestra el tablero, una fila por país y año
  inflation-data.js          lo mismo, listo para el navegador (window.INFL)

Regla: ningún valor cambia si no está en correcciones.csv, y el valor original declarado ahí debe
coincidir con el del dataset; si no coincide, el script se detiene.
Uso:  python3 inflacion-latam/tools/build_data.py
"""
import csv, json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
D = HERE / "data"
YEARS = list(range(2007, 2026))
# iso3, nombre en el dataset, nombre en inglés, institución que se muestra y su página del IPC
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
    ("PER", "Perú", "Peru", "Banco Central de Reserva del Perú · INEI", "https://www.inei.gob.pe/"),
    ("DOM", "Rep. Dominicana", "Dominican Rep.", "Banco Central de la República Dominicana", "http://www.bancentral.gov.do/"),
    ("URY", "Uruguay", "Uruguay", "INE Uruguay", "http://www.ine.gub.uy/"),
    ("VEN", "Venezuela", "Venezuela", "Banco Central de Venezuela · INE", "http://www.bcv.org.ve/estadisticas/consumidor"),
]
TYPES = {"corregido", "unificado", "promedio", "retirado"}


def num(s):
    s = s.strip().rstrip("%")
    return None if s == "" else float(s)


def main():
    iso = {n: i for i, n, *_ in C}
    raw = {}
    for r in csv.DictReader(open(D / "fuente_kaggle_v16.csv", encoding="utf-8")):
        k = (iso[r["Pais"].strip()], int(r["Año"]))
        if k in raw:
            sys.exit(f"fila repetida: {k}")
        raw[k] = num(r["Inflacion Anual"])
    if len(raw) != 338:
        sys.exit(f"se esperaban 338 filas y hay {len(raw)}")

    fix = {}
    for r in csv.DictReader(open(D / "correcciones.csv", encoding="utf-8")):
        k = (r["iso3"], int(r["anio"]))
        if r["tipo"] not in TYPES or not r["url"].startswith("http"):
            sys.exit(f"corrección incompleta: {k}")
        if num(r["valor_dataset"]) != raw[k]:
            sys.exit(f"{k}: el original declarado ({r['valor_dataset']}) no es el del dataset ({raw[k]})")
        if (r["tipo"] == "retirado") != (r["valor_publicado"] == ""):
            sys.exit(f"{k}: solo las celdas retiradas van sin valor")
        fix[k] = r

    out, series, flags = [], {}, {}
    for i, n, en, inst, url in C:
        series[i], flags[i] = [], []
        for y in YEARS:
            k = (i, y)
            f = fix.get(k)
            v = raw.get(k) if f is None else num(f["valor_publicado"])
            st = "vacio" if k not in raw else (f["tipo"] if f else "dataset")
            series[i].append(v)
            flags[i].append({"dataset": 0, "corregido": 1, "unificado": 2, "promedio": 3, "retirado": 4, "vacio": 5}[st])
            out.append([i, n, y, "" if v is None else v, "" if raw.get(k) is None else raw[k], st,
                        f["institucion"] if f else inst, f["url"] if f else url])
    with open(D / "inflacion_latam.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["iso3", "pais", "anio", "inflacion_dic_dic_pct", "valor_dataset_kaggle_pct", "estado", "institucion", "url"])
        w.writerows(out)

    js = {
        "years": YEARS,
        "countries": [{"iso": i, "es": n, "en": en, "inst": inst, "url": url, "v": series[i], "f": flags[i]} for i, n, en, inst, url in C],
        "fixes": [{"iso": r["iso3"], "y": int(r["anio"]), "a": num(r["valor_dataset"]), "b": num(r["valor_publicado"]), "t": r["tipo"],
                   "inst": r["institucion"], "url": r["url"], "es": r["nota_es"], "en": r["nota_en"]} for r in fix.values()],
    }
    (HERE / "inflation-data.js").write_text(
        "/* Generado por tools/build_data.py. No editar a mano: cambia data/correcciones.csv y vuelve a correr el script. */\n"
        "window.INFL=" + json.dumps(js, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    t = {}
    for r in fix.values():
        t[r["tipo"]] = t.get(r["tipo"], 0) + 1
    print(f"{len(out)} celdas · {len(raw)} del dataset · {t}")


if __name__ == "__main__":
    main()
