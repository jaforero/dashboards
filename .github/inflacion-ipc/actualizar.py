#!/usr/bin/env python3
"""Actualiza Inflation.csv con la inflación anual oficial (diciembre contra diciembre) de los 18 países.

    python3 actualizar.py                    incorpora lo que ya esté publicado del año de config.json
    python3 actualizar.py --anio 2027        otro año, sin tocar config.json
    python3 actualizar.py --retro 2025       compara las fuentes con el CSV; nunca escribe en él
    python3 actualizar.py --estado           dice si hay algo que hacer, sin consultar fuentes
    python3 actualizar.py --aprobar          pasa el archivo temporal, ya verificado y con los 18 países, a Inflation.csv

    --salida CARPETA   registro de la ejecución, resumen y copia de los documentos leídos
    --sin-kaggle       parte de la copia local

Los registros nuevos se acumulan en Inflation_temporal.csv, que es el archivo completo (histórico más lo validado del
año) para revisar. Inflation.csv no cambia hasta que se aprueba.

Un país sin publicación queda pendiente y se vuelve a consultar en la siguiente ejecución. Un registro ya validado
no se vuelve a consultar ni se cambia. Cuando están los 18, no se consulta ninguna fuente.
"""
import argparse, datetime, io, json, os, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from pathlib import Path
from zoneinfo import ZoneInfo

import dataset

AQUI = Path(__file__).resolve().parent
CSV, TEMPORAL = AQUI / "Inflation.csv", AQUI / "Inflation_temporal.csv"
EVIDENCIAS, CONFIG = AQUI / "evidencias", AQUI / "config.json"
VALIDADO, PENDIENTE, ERROR = "validado", "pendiente", "error"


def vigente():
    """El archivo en curso: el temporal si hay uno por aprobar; si no, Inflation.csv."""
    return (TEMPORAL if TEMPORAL.exists() else CSV).read_bytes()


def descargar_kaggle(nombre):
    """El Inflation.csv publicado en Kaggle, o None si no se pudo descargar."""
    from red import Cliente, ErrorFuente
    c = Cliente(["kaggle.com", "storage.googleapis.com"])
    try:
        b = c.pedir(f"https://www.kaggle.com/api/v1/datasets/download/{nombre}")
        with zipfile.ZipFile(io.BytesIO(b)) as z:
            return z.read("Inflation.csv")
    except (ErrorFuente, zipfile.BadZipFile, KeyError) as e:
        print(f"::warning::No se pudo leer el dataset de Kaggle; se usa la copia local. {e}")
        return None


def unir(remoto, local, anio):
    """La versión de Kaggle manda en todo lo que ya contiene; de la copia local se conservan las filas validadas que
    Kaggle aún no tiene. Devuelve (csv, avisos)."""
    try:
        r, l = ({(f[0].strip(), int(f[1])): f for _, f in dataset.leer(b)[1:]} for b in (remoto, local))
    except dataset.ErrorDataset as e:
        return local, [f"El CSV de Kaggle no tiene el formato esperado y se ignoró: {e}"]
    perdidas = [k for k in l if k[1] < anio and k not in r]
    if perdidas:
        return local, [f"A la versión de Kaggle le faltan {len(perdidas)} filas históricas; se conserva la copia local"]
    cambios = [k for k in l if k in r and l[k] != r[k]]
    avisos = [f"Kaggle trae {len(cambios)} filas distintas a la copia local; se toman las de Kaggle: "
              + ", ".join(f"{p} {a}" for p, a in cambios[:10])] if cambios else []
    propias = {p: (f[2], Decimal(f[4].rstrip("%"))) for (p, a), f in l.items() if a == anio}
    return dataset.agregar(remoto, anio, propias), avisos


def consultar(pais, anio, carpeta=None):
    """Consulta un país sin dejar que su fallo afecte a los demás."""
    from fuentes import FUENTES
    from red import Cliente
    extractor, dominios = FUENTES[pais]
    c = Cliente(dominios, carpeta / pais if carpeta else None)
    r = {"pais": pais, "anio": anio, "estado": ERROR, "consultado": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")}
    try:
        d = extractor(anio, c)
        if d is None:
            r["estado"] = PENDIENTE
        else:
            d.comprobar()
            r |= {"estado": VALIDADO, "valor": dataset.formato(d.valor), "cita": d.cita, "link": d.link,
                  "controles": {k: str(round(v, 4)) for k, (v, _) in d.controles.items()}}
    except Exception as e:                       # una fuente rota no puede detener a las otras 17
        r["detalle"] = f"{type(e).__name__}: {e}"
    return r | {"documentos": c.documentos}


def consultar_todos(paises, anio, carpeta=None):
    with ThreadPoolExecutor(6) as ex:
        return list(ex.map(lambda p: consultar(p, anio, carpeta), paises))


def incorporar(crudo, anio, resultados):
    """CSV con los validados. El enlace es el del año anterior, salvo que aquel apuntara a un documento de ese año."""
    previos = {f[0].strip(): f[2] for _, f in dataset.leer(crudo)[1:] if int(f[1]) == anio - 1}
    nuevos = {r["pais"]: (r["link"] or previos[r["pais"]], Decimal(r["valor"].rstrip("%"))) for r in resultados if r["estado"] == VALIDADO}
    return dataset.agregar(crudo, anio, nuevos)


def hay_que_avisar(anio, hoy, resultados):
    """Un correo por semana como máximo: los lunes, si una fuente falla o si desde febrero queda alguien pendiente."""
    tarde = hoy >= datetime.date(anio + 1, 2, 1)
    return hoy.weekday() == 0 and any(r["estado"] == ERROR or (tarde and r["estado"] == PENDIENTE) for r in resultados)


def resumen(titulo, filas, notas=()):
    t = [f"## {titulo}", "", *[f"- {n}" for n in notas], "", "| País | Estado | Valor | Detalle |", "|---|---|---|---|"]
    limpio = lambda s: str(s or "").replace("|", "/").replace("\n", " ")
    return "\n".join(t + [f"| {' | '.join(map(limpio, f))} |" for f in filas]) + "\n"


def guardar_salida(carpeta, registro, texto):
    print(texto)
    if carpeta:
        carpeta.mkdir(parents=True, exist_ok=True)
        (carpeta / "registro.json").write_text(json.dumps(registro, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        (carpeta / "resumen.md").write_text(texto, encoding="utf-8")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(texto)


def salida_github(**valores):
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
            f.writelines(f"{k}={v}\n" for k, v in valores.items())


def estado(anio, hoy, primera=None):
    """(hay algo que hacer, por qué). `primera` aplaza la primera consulta; nunca la adelanta al cierre del año."""
    n = len(dataset.valores(vigente(), anio))
    if n == len(dataset.PAISES):
        return False, (f"{anio}: 18 de 18 países en {TEMPORAL.name}. Falta verificarlo y aprobarlo." if TEMPORAL.exists() else
                       f"{anio} está completo y aprobado. Para el siguiente año, cambia «anio» en config.json.")
    inicio = max(datetime.date(anio + 1, 1, 1), primera or datetime.date.min)
    if hoy < inicio:
        return False, f"{anio}: {n} de 18 países validados. La consulta empieza el {inicio.isoformat()}."
    return True, f"{anio}: {n} de 18 países validados."


def aprobar(anio):
    """Pasa el temporal a Inflation.csv. Exige los 18 países: Inflation.csv nunca queda a medias."""
    if not TEMPORAL.exists():
        sys.exit("no hay archivo temporal por aprobar")
    crudo = TEMPORAL.read_bytes()
    faltan = [p for p in dataset.PAISES if p not in dataset.valores(crudo, anio)]
    if faltan:
        sys.exit(f"no se aprueba: faltan {len(faltan)} países de {anio}: {', '.join(faltan)}")
    CSV.write_bytes(crudo)
    TEMPORAL.unlink()
    print(f"{CSV.name} quedó completo con {anio} y listo para Kaggle.")


def ya_validados(crudo, anio, consultados):
    """Filas del resumen para los países que esta ejecución no consultó, con su evidencia."""
    filas = []
    for pais, valor in dataset.valores(crudo, anio).items():
        if pais not in consultados:
            ruta = EVIDENCIAS / str(anio) / f"{pais}.json"
            e = json.loads(ruta.read_text(encoding="utf-8")) if ruta.exists() else {}
            filas.append((pais, VALIDADO, valor, e.get("cita") if e.get("valor") == valor else "tomado de Kaggle"))
    return filas


def retro(anio, carpeta):
    """Prueba retrospectiva: lo que hoy dicen las fuentes de diciembre de `anio` frente a lo que ya está en el CSV."""
    crudo = CSV.read_bytes()
    ref, res = dataset.valores(crudo, anio), consultar_todos(dataset.PAISES, anio, carpeta and carpeta / "documentos")
    for r in res:
        r["csv"] = ref.get(r["pais"])
        r["comparacion"] = "sin verificar" if r["estado"] != VALIDADO else "coincide" if r["valor"] == r["csv"] else "DISCREPANCIA"
    cuenta = {k: sum(r["comparacion"] == k for r in res) for k in ("coincide", "DISCREPANCIA", "sin verificar")}
    filas = [(r["pais"], r["comparacion"], f"{r.get('valor', '—')} (CSV {r['csv']})", r.get("cita") or r.get("detalle") or "la fuente ya no conserva ese mes") for r in res]
    guardar_salida(carpeta, {"anio": anio, "cuenta": cuenta, "resultados": res},
                   resumen(f"Prueba retrospectiva {anio}", filas, [f"{v} {k}" for k, v in cuenta.items()] + ["El CSV no se modificó."]))
    if CSV.read_bytes() != crudo:
        sys.exit("la prueba retrospectiva alteró el CSV")
    return cuenta["DISCREPANCIA"]


def actualizar(anio, hoy, carpeta=None, kaggle=None):
    """Una pasada. Solo escribe el temporal, y solo si hay registros nuevos o si Kaggle publicó otra versión."""
    antes, notas = vigente(), []
    dataset.leer(antes)
    crudo = antes
    if kaggle:
        crudo, notas = unir(kaggle, antes, anio)
    faltan = [p for p in dataset.PAISES if p not in dataset.valores(crudo, anio)]
    res = consultar_todos(faltan, anio, carpeta and carpeta / "documentos")
    despues = incorporar(crudo, anio, res)
    nuevos = [r for r in res if r["estado"] == VALIDADO]
    for r in nuevos:
        ruta = EVIDENCIAS / str(anio) / f"{r['pais']}.json"
        ruta.parent.mkdir(parents=True, exist_ok=True)
        ruta.write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if despues != antes:
        TEMPORAL.write_bytes(despues)
    n = len(dataset.valores(despues, anio))
    avisar = hay_que_avisar(anio, hoy, res)
    filas = ya_validados(despues, anio, faltan) + [(r["pais"], r["estado"], r.get("valor", ""), r.get("cita") or r.get("detalle", "")) for r in res]
    guardar_salida(carpeta, {"anio": anio, "fecha": hoy.isoformat(), "validados": n, "notas": notas, "resultados": res},
                   resumen(f"Inflación {anio}: {n} de 18 países", filas, notas + ([f"Nuevos: {', '.join(r['pais'] for r in nuevos)}"] if nuevos else ["Sin registros nuevos"])))
    salida_github(cambio=str(despues != antes).lower(), completos=n, avisar=str(avisar).lower(), nuevos=", ".join(r["pais"] for r in nuevos))
    return res


def main():
    cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
    p = argparse.ArgumentParser(description="Actualiza Inflation.csv con cifras oficiales.")
    p.add_argument("--anio", type=int, default=cfg["anio"])
    p.add_argument("--retro", type=int, metavar="AÑO")
    p.add_argument("--estado", action="store_true")
    p.add_argument("--aprobar", action="store_true")
    p.add_argument("--salida", type=Path)
    p.add_argument("--sin-kaggle", action="store_true")
    a = p.parse_args()
    if a.retro:
        sys.exit(1 if retro(a.retro, a.salida) else 0)
    if a.aprobar:
        return aprobar(a.anio)
    hoy = datetime.datetime.now(ZoneInfo("America/Bogota")).date()   # el cron corre cerca de la medianoche UTC
    seguir, motivo = estado(a.anio, hoy, datetime.date.fromisoformat(cfg["primera_consulta"]))
    print(motivo)
    salida_github(seguir=str(seguir).lower())
    if seguir and not a.estado:
        actualizar(a.anio, hoy, a.salida, None if a.sin_kaggle else descargar_kaggle(cfg["dataset"]))


if __name__ == "__main__":
    main()
