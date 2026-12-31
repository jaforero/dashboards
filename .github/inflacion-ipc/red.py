"""Descargas: solo desde los dominios oficiales de cada país, con reintentos y huella de cada documento."""
import atexit, hashlib, os, re, tempfile, time
from pathlib import Path
from urllib.parse import urlsplit

import certifi, requests

AGENTE = "Mozilla/5.0 (compatible; ipc-annual-check/1.0)"
INTENTOS, ESPERA, LIMITE = 3, 5, 45


class ErrorFuente(Exception):
    """La fuente no se pudo leer o no tiene la forma esperada. No equivale a «aún no publicado»."""


def _certificados():
    """Raíces del sistema más los intermedios que algún portal oficial (BCV) no envía. La verificación TLS sigue activa."""
    base = os.environ.get("REQUESTS_CA_BUNDLE") or certifi.where()
    extra = sorted((Path(__file__).parent / "certificados").glob("*.pem"))
    f = tempfile.NamedTemporaryFile("w", suffix=".pem", delete=False)
    f.write("\n".join(Path(p).read_text() for p in [base, *extra]))
    f.close()
    atexit.register(lambda: Path(f.name).unlink(missing_ok=True))
    return f.name


CERTIFICADOS = _certificados()


class Cliente:
    """Sesión de un país. Guarda en `documentos` lo que descarga, para la evidencia."""

    def __init__(self, dominios, carpeta=None):
        self.dominios, self.carpeta, self.documentos = tuple(dominios), carpeta, []
        self.s = requests.Session()
        self.s.headers["User-Agent"] = AGENTE

    def _oficial(self, url):
        p = urlsplit(url)
        return p.scheme == "https" and any(p.hostname == d or p.hostname.endswith("." + d) for d in self.dominios)

    def pedir(self, url, metodo="GET", ausente_ok=False, **kw):
        """Devuelve el contenido en bytes. Con ausente_ok, un 404 devuelve None: el documento aún no existe."""
        if not self._oficial(url):
            raise ErrorFuente(f"dominio no autorizado: {url}")
        for n in range(1, INTENTOS + 1):
            try:
                r = self.s.request(metodo, url, timeout=LIMITE, verify=CERTIFICADOS, **kw)
                if r.status_code < 500 and r.status_code != 429:
                    break
                fallo = f"HTTP {r.status_code}"
            except requests.RequestException as e:
                fallo = type(e).__name__
            if n == INTENTOS:
                raise ErrorFuente(f"sin respuesta útil ({fallo}): {url}")
            time.sleep(ESPERA * n)
        ajeno = next((h.url for h in [*r.history, r] if not self._oficial(h.url)), None)
        if ajeno:
            raise ErrorFuente(f"redirige a un dominio no autorizado: {ajeno}")
        if r.status_code == 404 and ausente_ok:
            return None
        if r.status_code != 200:
            raise ErrorFuente(f"acceso rechazado (HTTP {r.status_code}): {url}")
        self.anotar(url, r.content)
        return r.content

    def anotar(self, origen, contenido):
        huella = hashlib.sha256(contenido).hexdigest()
        self.documentos.append({"documento": origen, "sha256": huella, "bytes": len(contenido)})
        if self.carpeta:
            self.carpeta.mkdir(parents=True, exist_ok=True)
            nombre = re.sub(r"[^\w.-]+", "_", origen.split("/")[-1].split("?")[0])[-80:] or "pagina"
            (self.carpeta / f"{len(self.documentos):02d}_{nombre}").write_bytes(contenido)
