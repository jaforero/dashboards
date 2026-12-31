#!/usr/bin/env python3
"""Actualiza el IPC por ciudad del tablero con los anexos mensuales del DANE.

Uso, desde la raíz del repositorio (requiere openpyxl):
    python3 claude/costo-vida-colombia/tools/actualizar_ipc.py CIUDADES.xlsx CONSOLIDADO.xlsx
    ... --corte 2027-01-08   fecha de corte que se muestra (por defecto, hoy)
    ... --revisar            compara y valida, sin guardar nada

Los dos anexos salen el mismo día, en https://www.dane.gov.co/files/operaciones/IPC/<mes>/ (p. ej. dic2026):
    CIUDADES      anex-IPC-CiudadesMensuales-<mes>.xlsx   variación mensual por ciudad
    CONSOLIDADO   anex-IPC-<mes>.xlsx                     hoja 6: variación anual oficial, para validar

Qué cambia: data/archivo_b_ipc_mensual.csv, la serie embebida en index.html y las menciones al mes, a la
validación y a la fecha de corte en index.html, los README, las notas, el inventario de fuentes y sitemap.xml.

Qué no cambia: el índice de costo, la población ni la geometría.

Regla: la variación mensual es la que publica el DANE. El índice (dic-2018 = 100) y la variación anual se
calculan encadenándola, porque el DANE no los publica en serie por ciudad. Si falta un mes, cambia la lista de
ciudades, la validación se aleja de lo oficial o no aparece un texto esperado, se detiene sin guardar nada.
"""
import argparse, csv, datetime, io, json, re, sys, unicodedata
from pathlib import Path

import openpyxl

PIEZA = Path(__file__).resolve().parent.parent
RAIZ = PIEZA.parent.parent
VENTANA = 36
TOLERANCIA = 0.05   # puntos porcentuales frente a la variación anual oficial
MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
URL = "https://www.dane.gov.co/files/operaciones/IPC/{c}/anex-IPC-CiudadesMensuales-{c}.xlsx"


def clave(s):
    s = unicodedata.normalize("NFD", str(s)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"d\.c\.|de indias|,", "", s).strip()


def corto(ym):                                   # 2026-11 -> nov2026, como nombra el DANE sus archivos
    return MES[int(ym[5:]) - 1][:3] + ym[:4]


def leer_mensual(ruta):
    """{ciudad: {'2026-11': 0.22}}, nombre de la hoja y fecha de actualización del anexo."""
    hoja = openpyxl.load_workbook(ruta, data_only=True).worksheets[0]
    serie, anio, fecha = {}, None, None
    for fila in hoja.iter_rows(values_only=True):
        a = fila[0]
        m = re.search(r"variaciones mensuales\s+(20\d\d)", str(a or ""), re.I)
        if m:
            anio = m.group(1)
        elif re.match(r"\s*actualizado el", str(a or ""), re.I):
            fecha = re.search(r"\d+ de \w+ de \d{4}", a).group(0).lower()
        elif anio and isinstance(a, str) and isinstance(fila[1], (int, float)):
            for i, v in enumerate(fila[1:13], 1):
                if isinstance(v, (int, float)):
                    serie.setdefault(clave(a), {})[f"{anio}-{i:02d}"] = v
    if not serie or not fecha:
        sys.exit(f"{ruta}: no reconozco la estructura del anexo de ciudades")
    return serie, hoja.title, fecha


def leer_anual(ruta):
    """Variación anual oficial por ciudad (columna Total de la hoja 6) y el mes al que corresponde."""
    filas = [f for f in openpyxl.load_workbook(ruta, data_only=True)["6"].iter_rows(values_only=True) if any(x is not None for x in f)]
    cab = next((f for f in filas if str(f[0]).strip().lower() == "ciudades"), None)
    mes = next((re.match(r"\s*(\w+) de (\d{4})\s*$", str(f[0])) for f in filas if re.match(r"\s*\w+ de \d{4}\s*$", str(f[0]))), None)
    if not cab or not mes or "Total" not in cab:
        sys.exit(f"{ruta}: no reconozco la hoja 6 del anexo consolidado")
    j = cab.index("Total")
    return {clave(f[0]): f[j] for f in filas if isinstance(f[j], (int, float))}, f"{mes.group(2)}-{MES.index(mes.group(1).lower()) + 1:02d}"


def cambiar(textos, archivo, patron, nuevo, veces=None):
    """Reemplaza en memoria. Un texto que no aparece es un aviso de que la página cambió: se detiene."""
    if archivo not in textos:
        textos[archivo] = archivo.read_text(encoding="utf-8")
    textos[archivo], n = re.subn(patron, lambda m: m.expand(nuevo), textos[archivo])
    if n == 0 or (veces and n != veces):
        sys.exit(f"{archivo.relative_to(RAIZ)}: esperaba {veces or 'al menos 1'} vez «{patron}» y hay {n}")


def main():
    p = argparse.ArgumentParser(description="Actualiza el IPC por ciudad del tablero de costo de vida.")
    p.add_argument("ciudades"); p.add_argument("consolidado")
    p.add_argument("--corte", type=datetime.date.fromisoformat, default=datetime.date.today())
    p.add_argument("--revisar", action="store_true")
    a = p.parse_args()

    serie, hoja, fecha = leer_mensual(a.ciudades)
    oficial, mes_oficial = leer_anual(a.consolidado)
    ruta_csv = PIEZA / "data" / "archivo_b_ipc_mensual.csv"
    antes = list(csv.DictReader(io.StringIO(ruta_csv.read_text(encoding="utf-8"))))
    ciudades = list(dict.fromkeys((r["ciudad"], r["codigo_divipola"]) for r in antes))
    viejo = max(r["anio_mes"] for r in antes)

    faltan = [c for c, _ in ciudades if clave(c) not in serie or clave(c) not in oficial]
    if faltan:
        sys.exit(f"ciudades que ya no están en los anexos: {', '.join(faltan)}")
    ultimo = max(serie[clave(ciudades[0][0])])
    if ultimo != mes_oficial:
        sys.exit(f"los anexos son de meses distintos: {ultimo} y {mes_oficial}")
    if ultimo < viejo:
        sys.exit(f"el anexo llega a {ultimo} y el tablero ya está en {viejo}")

    meses = [f"{y}-{m:02d}" for y in range(2019, int(ultimo[:4]) + 1) for m in range(1, 13) if f"{y}-{m:02d}" <= ultimo]
    ventana, url = meses[-VENTANA:], URL.format(c=corto(ultimo))
    filas, embebida, desvio = [], {}, 0
    for ciudad, codigo in ciudades:
        v = serie[clave(ciudad)]
        huecos = [k for k in meses if k not in v]
        if huecos:
            sys.exit(f"{ciudad}: sin dato en {', '.join(huecos)}")
        idx, x = {"2018-12": 100.0}, 100.0
        for k in meses:
            x *= 1 + v[k] / 100
            idx[k] = x
        anual = {k: (idx[k] / idx[f"{int(k[:4]) - 1}{k[4:]}"] - 1) * 100 for k in ventana}
        desvio = max(desvio, abs(anual[ultimo] - oficial[clave(ciudad)]))
        e = {"m": ventana, "i": [round(idx[k], 2) for k in ventana], "vm": [round(float(v[k]), 2) for k in ventana], "va": [round(anual[k], 2) for k in ventana]}
        embebida[ciudad] = e
        filas += [[ciudad, codigo, k, e["i"][n], e["vm"][n], e["va"][n], url] for n, k in enumerate(ventana)]
    if desvio > TOLERANCIA:
        sys.exit(f"la variación anual calculada se aleja {desvio:.3f} pp de la oficial")

    revisados = [f"{r['ciudad']} {r['anio_mes']}: {r['var_mensual']} → {serie[clave(r['ciudad'])][r['anio_mes']]}"
                 for r in antes if abs(float(r["var_mensual"]) - serie[clave(r["ciudad"])][r["anio_mes"]]) > 1e-9]
    orden = sorted(((e["va"][-1], c) for c, e in embebida.items()), reverse=True)
    print(f"{viejo} → {ultimo} · {len(ciudades)} ciudades · {len(filas)} filas · ventana {ventana[0]} a {ventana[-1]}")
    print(f"valores ya publicados que el DANE revisó: {len(revisados)}", *revisados, sep="\n  ")
    print(f"desviación máxima frente a la variación anual oficial: {desvio:.3f} pp")
    print(f"más alta: {orden[0][1]} {orden[0][0]} · más baja: {orden[-1][1]} {orden[-1][0]}")

    salida = io.StringIO()
    w = csv.writer(salida, lineterminator="\n")
    w.writerow(["ciudad", "codigo_divipola", "anio_mes", "ipc_indice_base2018", "var_mensual", "var_anual", "fuente_url"])
    w.writerows(filas)
    textos = {ruta_csv: salida.getvalue()}

    html, notas, inv = PIEZA / "index.html", PIEZA / "data" / "notas_metodologicas.md", PIEZA / "data" / "fuentes_inventario.csv"
    es, en = PIEZA / "README.md", PIEZA / "README.en.md"
    s = html.read_text(encoding="utf-8")
    i = s.index('"serie":{') + len('"serie":')
    _, fin = json.JSONDecoder().raw_decode(s, i)
    textos[html] = s[:i] + json.dumps(embebida, ensure_ascii=False, separators=(",", ":")) + s[fin:]

    (y0, m0), (y1, m1) = [(k[:4], int(k[5:]) - 1) for k in (viejo, ultimo)]
    d = max(round(desvio, 2), 0.01)
    corte_es, corte_en = f"{a.corte.day} de {MES[a.corte.month - 1]} de {a.corte.year}", f"{a.corte.day} {MONTH[a.corte.month - 1]} {a.corte.year}"
    dia = r"\d+ de [a-z]+ de \d{4}"
    # el mes del dato
    cambiar(textos, html, rf"{MES[m0]} {y0}", f"{MES[m1]} {y1}", 2)
    cambiar(textos, html, rf"{MONTH[m0]} {y0}", f"{MONTH[m1]} {y1}", 2)
    cambiar(textos, es, rf"{MES[m0]} {y0}", f"{MES[m1]} {y1}", 1)
    cambiar(textos, en, rf"{MONTH[m0]} {y0}", f"{MONTH[m1]} {y1}", 1)
    cambiar(textos, notas, rf"{MES[m0]} (de )?{y0}", rf"{MES[m1]} \g<1>{y1}")
    cambiar(textos, notas, corto(viejo), corto(ultimo))
    cambiar(textos, notas, r"`20\d\d-\d\d` a `20\d\d-\d\d`", f"`{ventana[0]}` a `{ventana[-1]}`", 1)
    cambiar(textos, notas, r"hoja `Var\w+`", f"hoja `{hoja}`", 3)
    cambiar(textos, notas, rf"Anexo actualizado por el DANE el {dia}", f"Anexo actualizado por el DANE el {fecha}", 1)
    cambiar(textos, inv, rf"{MES[m0]} {y0}", f"{MES[m1]} {y1}", 1)
    cambiar(textos, inv, corto(viejo), corto(ultimo))
    cambiar(textos, inv, r"la hoja Var\w+", f"la hoja {hoja}", 1)
    # la validación
    cambiar(textos, html, r"desviación máxima <b>\d,\d\d puntos</b>", f"desviación máxima <b>{d:.2f} puntos</b>".replace(".", ","), 1)
    cambiar(textos, html, r"maximum deviation <b>\d\.\d\d points</b>", f"maximum deviation <b>{d:.2f} points</b>", 1)
    cambiar(textos, notas, r"desviación máxima (\*\*|de )\d,\d\d", rf"desviación máxima \g<1>{d:.2f}".replace(".", ","), 2)
    # la fecha de corte
    cambiar(textos, html, rf"Fecha de corte: {dia}", f"Fecha de corte: {corte_es}", 1)
    cambiar(textos, html, r"Cut-off date: \d+ [A-Z][a-z]+ \d{4}", f"Cut-off date: {corte_en}", 1)
    cambiar(textos, es, rf"\*\*Fecha de corte:\*\* {dia}", f"**Fecha de corte:** {corte_es}", 1)
    cambiar(textos, en, r"\*\*Cut-off date:\*\* \d+ [A-Z][a-z]+ \d{4}", f"**Cut-off date:** {corte_en}", 1)
    cambiar(textos, notas, rf"\*\*Fecha de corte:\*\* {dia}", f"**Fecha de corte:** {corte_es}", 1)
    cambiar(textos, RAIZ / "sitemap.xml", r"(/claude/costo-vida-colombia/</loc><lastmod>)[\d-]+", rf"\g<1>{a.corte.isoformat()}", 1)

    if a.revisar:
        print("solo revisión: no se guardó nada")
        return
    for ruta, t in textos.items():
        ruta.write_text(t, encoding="utf-8", newline="\n")
    print("guardado:", *[str(r.relative_to(RAIZ)) for r in textos], sep="\n  ")


if __name__ == "__main__":
    main()
