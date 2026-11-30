"""Entorno de pruebas en el navegador para QR Rápido.

Carga una COPIA de extension/ en el Chromium de Playwright. Solo en esa copia se añade
"host_permissions": ["<all_urls>"], porque Playwright no puede pulsar el botón de la barra, que es lo que da
activeTab en el uso real. Sirve tests/e2e/ en dos orígenes (8781 y 8782) y registra cualquier petición de red
que no sea a esos servidores locales: si la extensión hiciera red, la prueba sin_red fallaría.
"""
import faulthandler
import functools
import http.server
import json
import pathlib
import shutil
import sys
import tempfile
import threading
import time
import traceback

from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(line_buffering=True)  # que se vea cada resultado al momento, también en un archivo

RAIZ = pathlib.Path(__file__).resolve().parents[2]
TOPE_PRUEBA_S = 120  # una prueba colgada imprime dónde quedó y termina el proceso
E2E = RAIZ / "tests" / "e2e"
PUERTOS = (8781, 8782)
PERMITIDO = ("chrome-extension://", "data:", "blob:", "about:", "chrome://", "file://") + tuple(
    f"http://127.0.0.1:{p}/" for p in PUERTOS
)


class _Silencioso(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def _servir(puerto):
    manejador = functools.partial(_Silencioso, directory=str(E2E))
    servidor = http.server.ThreadingHTTPServer(("127.0.0.1", puerto), manejador)
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    return servidor


def _copia_de_prueba(destino):
    copia = pathlib.Path(destino) / "extension"
    shutil.copytree(RAIZ / "extension", copia)
    manifiesto = json.loads((copia / "manifest.json").read_text(encoding="utf-8"))
    manifiesto["host_permissions"] = ["<all_urls>"]
    (copia / "manifest.json").write_text(json.dumps(manifiesto, ensure_ascii=False), encoding="utf-8")
    return copia


def url(pagina, puerto=PUERTOS[0]):
    return f"http://127.0.0.1:{puerto}/paginas/{pagina}"


def esperar(condicion, segundos=3.0, mensaje="no se cumplió a tiempo"):
    limite = time.time() + segundos
    while time.time() < limite:
        valor = condicion()
        if valor:
            return valor
        time.sleep(0.05)
    raise AssertionError(mensaje)


class Entorno:
    def __init__(self, escala=1):
        self.escala = escala

    def __enter__(self):
        self._tmp = tempfile.TemporaryDirectory(prefix="qr-rapido-e2e-")
        copia = _copia_de_prueba(self._tmp.name)
        self._servidores = [_servir(p) for p in PUERTOS]
        self._pw = sync_playwright().start()
        self.contexto = self._pw.chromium.launch_persistent_context(
            str(pathlib.Path(self._tmp.name) / "perfil"),
            channel="chromium",
            headless=True,
            # Con escala distinta de 1 no se emula nada: ventana real de 1280 × 720 a esa escala, como Windows al 150 %.
            # La emulación de Playwright (viewport + device_scale_factor) llega a la página pero no al marco de la
            # extensión, que corre en otro proceso: el overlay medía otro ancho que la página y el recorte caía corrido.
            **({"viewport": {"width": 1280, "height": 720}} if self.escala == 1 else {"no_viewport": True}),
            args=[f"--disable-extensions-except={copia}", f"--load-extension={copia}"]
            + ([] if self.escala == 1 else ["--window-size=1280,720", f"--force-device-scale-factor={self.escala}"]),
        )
        self.contexto.grant_permissions(["clipboard-read", "clipboard-write"])
        self.externas = []
        self.contexto.on("request", self._anotar)
        trabajadores = self.contexto.service_workers
        self.sw = trabajadores[0] if trabajadores else self.contexto.wait_for_event("serviceworker", timeout=5000)
        return self

    def _anotar(self, peticion):
        if not peticion.url.startswith(PERMITIDO):
            self.externas.append(peticion.url)

    def __exit__(self, *exc):
        self.contexto.close()
        self._pw.stop()
        for s in self._servidores:
            s.shutdown()
            s.server_close()  # libera el puerto: el siguiente grupo vuelve a usarlo
        self._tmp.cleanup()

    # --- ayudas para las pruebas ---

    def abrir(self, pagina, puerto=PUERTOS[0]):
        page = self.contexto.new_page()
        page.goto(url(pagina, puerto))
        page.wait_for_load_state("load")
        return page

    def escanear(self, page, **opciones):
        """Llama al mismo flujo que el botón, sobre la pestaña de `page`. Devuelve el id de la pestaña."""
        page.bring_to_front()
        return self.sw.evaluate(
            """async ([url, opciones]) => {
                // Las páginas internas (chrome://) no muestran su dirección sin el permiso tabs: se usa la activa.
                const tab = (await chrome.tabs.query({})).find((t) => t.url === url)
                  ?? (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
                if (!tab) throw new Error('no encuentro la pestaña ' + url);
                await self.qrRapido.iniciarEscaneo(tab, opciones);
                return tab.id;
            }""",
            [page.url, opciones],
        )

    def menu_imagen(self, page, src, frame_id=0):
        """Lo mismo que «clic derecho → Leer QR de esta imagen» (Playwright no puede abrir el menú de Chrome)."""
        page.bring_to_front()
        self.sw.evaluate(
            """async ([url, info]) => {
                const tab = (await chrome.tabs.query({})).find((t) => t.url === url);
                await self.qrRapido.leerImagen(info, tab);
            }""",
            [page.url, {"frameId": frame_id, "srcUrl": src}],
        )

    def sesion(self):
        """storage.session sin las capturas (que miden megas): claves y mediciones."""
        return self.sw.evaluate(
            """async () => {
                const todo = await chrome.storage.session.get(null);
                const fuera = {};
                for (const [k, v] of Object.entries(todo)) fuera[k] = k.startsWith('qr:') ? { tieneCaptura: !!v.captura } : v;
                return fuera;
            }"""
        )

    def overlays(self, page):
        return page.evaluate("document.querySelectorAll('iframe[data-qr-rapido]').length")

    def overlay(self, page):
        return esperar(
            lambda: next((f for f in page.frames if f.url.startswith("chrome-extension://") and "overlay.html" in f.url), None),
            mensaje=f"no apareció el marco del overlay; respaldo: {self.sesion().get('ultimoRespaldo')}; error: {self.sesion().get('ultimoErrorCaptura')}",
        )

    def respaldo(self):
        """La pestaña de respaldo (scanner.html) que abrió la extensión."""
        def buscar():
            # La API síncrona de Playwright solo procesa «se abrió una pestaña» durante una llamada: se hace una.
            self.sw.evaluate("0")
            return next((p for p in self.contexto.pages if "scanner.html" in p.url), None)

        return esperar(buscar, mensaje="no se abrió la pestaña de respaldo")

    def limpiar(self):
        for p in self.contexto.pages[1:]:
            p.close()
        # También las pestañas que abre la extensión (Abrir con noopener, la de respaldo): Playwright no siempre las ve.
        self.sw.evaluate(
            """async () => { const tabs = await chrome.tabs.query({});
                             await Promise.all(tabs.slice(1).map((t) => chrome.tabs.remove(t.id).catch(() => {}))); }"""
        )
        self.sw.evaluate("chrome.storage.session.clear()")


def pulsar_esc(marco):
    """Esc dentro del overlay. Con page.keyboard, Playwright espera la confirmación de la tecla de un marco que
    el propio Esc borra, y a veces se cuelga o tumba el navegador de pruebas; el autor no tiene ese problema."""
    marco.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")


def recortar(page, x, y, ancho, alto):
    """Arrastra el ratón de (x, y) a (x+ancho, y+alto), en píxeles CSS de la ventana."""
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + ancho, y + alto, steps=6)
    page.mouse.up()


def correr(pruebas, **opciones_entorno):
    """Corre las pruebas de un archivo con un solo navegador. Sale con 1 si alguna falla."""
    correr_grupos([(opciones_entorno, pruebas)])


def correr_grupos(grupos):
    """Cada grupo es (opciones del Entorno, pruebas): por ejemplo, uno con la pantalla al 150 %."""
    fallos = total = 0
    for opciones, pruebas in grupos:
        fallos += _correr_grupo(pruebas, opciones)
        total += len(pruebas) + 1
    print(f"\n{total - fallos} de {total} bien")
    sys.exit(1 if fallos else 0)


def _correr_grupo(pruebas, opciones_entorno):
    fallos = 0
    faulthandler.dump_traceback_later(TOPE_PRUEBA_S, exit=True)  # también abrir el navegador tiene tope
    with Entorno(**opciones_entorno) as entorno:
        for prueba in pruebas:
            faulthandler.dump_traceback_later(TOPE_PRUEBA_S, exit=True)
            try:
                prueba(entorno)
                print(f"OK     {prueba.__name__}")
            except Exception as error:  # noqa: BLE001 — se informa cualquier fallo
                fallos += 1
                print(f"FALLA  {prueba.__name__}: {error}")
                traceback.print_exc(limit=2)
            finally:
                faulthandler.cancel_dump_traceback_later()
                entorno.limpiar()
        faulthandler.dump_traceback_later(TOPE_PRUEBA_S, exit=True)  # y cerrarlo
        if entorno.externas:
            fallos += 1
            print(f"FALLA  sin_red: {entorno.externas}")
        else:
            print("OK     sin_red")
    faulthandler.cancel_dump_traceback_later()
    return fallos
