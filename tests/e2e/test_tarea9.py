"""Tarea 9: los casos que el autor pidió que probara Claude (PDF, video, Outlook, zoom del touchpad)."""
import io
import time

from PIL import Image

from comun import RAIZ, correr, esperar, recortar

DOMINIO_WEB = "www.universidad.example"


def leer_donde_sea(e, page, x, y, ancho, alto):
    """Escanea y recorta, en el overlay o en la pestaña de respaldo (la que use la extensión). Devuelve el camino."""
    e.escanear(page)
    time.sleep(0.8)
    marco = next((f for f in page.frames if f.url.startswith("chrome-extension://") and "overlay.html" in f.url), None)
    if marco and e.overlays(page):
        marco.wait_for_selector("#captura.lista")
        recortar(page, x, y, ancho, alto)
        marco.wait_for_selector("#panel")
        return "overlay", marco.locator("#panel")
    pestana = e.respaldo()
    pestana.wait_for_selector("#captura.lista")
    caja = pestana.locator("#captura").bounding_box()
    k = caja["width"] / 1280
    recortar(pestana, caja["x"] + x * k, caja["y"] + y * k, ancho * k, alto * k)
    pestana.wait_for_selector("#panel")
    return "respaldo", pestana.locator("#panel")


def abrir_pdf(e, url):
    """Abre el PDF y espera a que el visor dibuje la hoja (sin ventana tarda unos segundos; en Chrome, casi nada)."""
    page = e.contexto.new_page()
    page.goto(url)

    def hoja_dibujada():
        imagen = Image.open(io.BytesIO(page.screenshot())).convert("L")
        return imagen.getpixel((1000, 600)) > 240  # zona de la hoja, a la derecha del QR

    esperar(hoja_dibujada, segundos=30, mensaje="el visor no dibujó el PDF")
    return page


def pdf_web(e):
    page = abrir_pdf(e, "http://127.0.0.1:8781/fixtures/qr.pdf")
    camino, panel = leer_donde_sea(e, page, 480, 170, 270, 270)
    print(f"       PDF de la web: por el {camino}")
    assert panel.locator(".dominio").inner_text() == DOMINIO_WEB


def pdf_disco(e):
    page = abrir_pdf(e, (RAIZ / "tests" / "e2e" / "fixtures" / "qr.pdf").as_uri())
    camino, panel = leer_donde_sea(e, page, 480, 170, 270, 270)
    print(f"       PDF del disco: por el {camino}")
    assert panel.locator(".dominio").inner_text() == DOMINIO_WEB


def video_reproduciendo(e):
    page = e.abrir("video.html")
    esperar(lambda: page.evaluate("document.getElementById('v').currentTime > 0.5"), mensaje="el video no arrancó")
    camino, panel = leer_donde_sea(e, page, 470, 190, 340, 340)
    print(f"       video: por el {camino}")
    assert panel.locator(".dominio").inner_text() == DOMINIO_WEB
    assert not page.evaluate("document.getElementById('v').paused"), "el video se detuvo"


def video_pantalla_completa(e):
    page = e.abrir("video.html")
    page.click("#completa")
    esperar(lambda: page.evaluate("!!document.fullscreenElement"), mensaje="no entró en pantalla completa")
    time.sleep(0.5)
    camino, panel = leer_donde_sea(e, page, 470, 190, 340, 340)
    print(f"       video a pantalla completa: por el {camino}")
    assert camino == "respaldo", "en pantalla completa el overlay quedaría tapado"
    assert panel.locator(".dominio").inner_text() == DOMINIO_WEB


def outlook_sin_aviso(e):
    page = e.abrir("outlook.html")
    camino, panel = leer_donde_sea(e, page, 30, 30, 320, 320)
    assert panel.locator(".dominio").inner_text() == "outlook.office365.com"
    assert panel.locator(".nivel").inner_text() == "Sin señales de riesgo", panel.locator(".nivel").inner_text()


def zoom_touchpad(e):
    # Zoom con dos dedos: amplía solo lo que se ve. El overlay se ampliaría otra vez encima, así que debe usarse la
    # pestaña de respaldo, con lo que hay en pantalla. Con zoom 1,5 fijo en (40,40), el QR (40,40,300) se ve en
    # (40,40) hasta (490,490).
    page = e.abrir("qr.html")
    cdp = e.contexto.new_cdp_session(page)
    cdp.send("Input.synthesizePinchGesture", {"x": 40, "y": 40, "scaleFactor": 1.5, "relativeSpeed": 800})
    esperar(lambda: page.evaluate("Math.abs(visualViewport.scale - 1.5) < 0.05"), mensaje="no se aplicó el zoom")
    camino, panel = leer_donde_sea(e, page, 30, 30, 470, 470)
    assert camino == "respaldo", "con zoom del touchpad el overlay se ve ampliado dos veces"
    assert panel.locator(".dominio").inner_text() == DOMINIO_WEB


if __name__ == "__main__":
    correr([pdf_web, pdf_disco, video_reproduciendo, video_pantalla_completa, outlook_sin_aviso, zoom_touchpad])
