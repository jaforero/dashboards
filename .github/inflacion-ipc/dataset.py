"""Lectura, validación y escritura de Inflation.csv sin tocar un solo byte de lo que ya existe.

El archivo de Kaggle es UTF-8 con BOM, separa filas con CRLF, no termina en salto de línea y varios países llevan
un espacio al final ("Ecuador "). Por eso no se reescribe con un lector de CSV: las filas nuevas se insertan como
bytes justo después de las del mismo año (o del encabezado) y el resto se copia tal cual.
"""
import csv, io, re
from decimal import ROUND_HALF_UP, Decimal

BOM = b"\xef\xbb\xbf"
COLUMNAS = ["País", "Año", "Link", "Fuentes", "Inflación Anual"]
PAISES = ["Ecuador", "El Salvador", "Panamá", "Rep. Dominicana", "Bolivia", "Costa Rica", "Perú", "Guatemala", "Chile",
          "Colombia", "Paraguay", "Brasil", "Nicaragua", "Honduras", "México", "Uruguay", "Argentina", "Venezuela"]
VALOR = re.compile(r"-?\d+\.\d\d%")


class ErrorDataset(Exception):
    """El CSV no tiene la estructura esperada: no se escribe nada."""


def formato(valor):
    """Decimal('5.1') -> '5.10%'. Conserva el signo y nunca escribe '-0.00%'."""
    v = Decimal(valor).quantize(Decimal("0.01"), ROUND_HALF_UP)
    return f"{abs(v) if v == 0 else v:.2f}%"


def leer(crudo):
    """Devuelve [(línea en bytes, [país, año, link, fuentes, inflación])] y se detiene si algo no cuadra."""
    if not crudo.startswith(BOM):
        raise ErrorDataset("falta el BOM UTF-8 del archivo original")
    lineas = crudo.splitlines(keepends=True)
    filas = list(csv.reader(io.StringIO(crudo.decode("utf-8-sig"), newline="")))
    if len(lineas) != len(filas) or not filas or filas[0] != COLUMNAS:
        raise ErrorDataset("el encabezado o el número de filas no coincide con el formato original")
    if any(not l.endswith(b"\r\n") for l in lineas[:-1]):
        raise ErrorDataset("hay filas que no terminan en CRLF")
    vistas, anterior = set(), 9999
    for f in filas[1:]:
        if len(f) != 5 or f[0].strip() not in PAISES or not re.fullmatch(r"\d{4}", f[1]):
            raise ErrorDataset(f"fila no reconocida: {f}")
        clave, anio = (f[0].strip(), int(f[1])), int(f[1])
        if clave in vistas:
            raise ErrorDataset(f"fila repetida: {clave}")
        if anio > anterior:
            raise ErrorDataset(f"los años no van en orden descendente: {clave}")
        if f[4] and not VALOR.fullmatch(f[4]):
            raise ErrorDataset(f"valor con otro formato: {f}")
        vistas.add(clave)
        anterior = anio
    return list(zip(lineas, filas))


def valores(crudo, anio):
    """{país: 'x.xx%'} del año pedido."""
    return {f[0].strip(): f[4] for _, f in leer(crudo)[1:] if int(f[1]) == anio}


def agregar(crudo, anio, nuevos):
    """Inserta las filas de `anio` que falten. nuevos = {país: (link, valor)}.

    País y Fuentes se copian de la fila del año anterior. Lo que ya está en el archivo no se cambia: si un país ya
    tiene ese año, se ignora el valor nuevo. Dentro del año se respeta el orden de países del año anterior.
    """
    todas = leer(crudo)
    previo = {f[0].strip(): f for _, f in todas[1:] if int(f[1]) == anio - 1}
    if set(previo) != set(PAISES):
        raise ErrorDataset(f"{anio - 1} no tiene los 18 países")
    if any(int(f[1]) > anio for _, f in todas[1:]):
        raise ErrorDataset(f"el archivo ya tiene años posteriores a {anio}")
    actuales = {f[0].strip(): l for l, f in todas[1:] if int(f[1]) == anio}
    faltan = {p: v for p, v in nuevos.items() if p not in actuales}
    if not faltan:
        return crudo
    for pais, (link, valor) in faltan.items():
        if pais not in previo or not re.fullmatch(r"https?://\S+", link):
            raise ErrorDataset(f"registro no válido: {pais} {link}")
        s = io.StringIO()
        csv.writer(s, lineterminator="\r\n").writerow([previo[pais][0], anio, link, previo[pais][3], formato(valor)])
        actuales[pais] = s.getvalue().encode("utf-8")
    encabezado = todas[0][0]
    resto = crudo[sum(len(l) for l, f in todas if f[1] == str(anio)) + len(encabezado):]
    salida = encabezado + b"".join(actuales[p] for p in previo if p in actuales) + resto
    leer(salida)
    if not (salida.startswith(encabezado) and salida.endswith(resto)):
        raise ErrorDataset("la inserción alteraría el histórico")
    return salida
