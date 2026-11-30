"""Tarea 6: la pestaña de respaldo cuando no se puede dibujar el overlay sobre la página."""
import pathlib
import time

from comun import RAIZ, correr, esperar, recortar


def motivo(pestana):
    return pestana.url.split("motivo=")[-1]


def pagina_interna(e):
    page = e.contexto.new_page()
    page.goto("chrome://version")
    e.escanear(page)
    pestana = e.respaldo()
    assert motivo(pestana) == "sin-captura", pestana.url
    pestana.wait_for_selector("#pegar", state="visible")
    # Se puede pegar una imagen y se lee.
    imagen =(RAIZ / "tests" / "e2e" / "fixtures" / "qr-normal.png").read_bytes()
    pestana.evaluate(
        """async (bytes) => { const blob = new Blob([new Uint8Array(bytes)], { type: 'image/png' });
                              await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); }""",
        list(imagen),
    )
    pestana.bring_to_front()
    pestana.keyboard.press("Control+V")
    pestana.wait_for_selector("#panel", state="visible")
    assert pestana.locator("#panel .dominio").inner_text() == "www.universidad.example"


def no_confirma(e):
    page = e.abrir("quita-iframes.html")
    tab = e.escanear(page)
    pestana = e.respaldo()
    assert motivo(pestana) == "no-inyectable", pestana.url
    pestana.wait_for_selector("#captura.lista")
    assert f"qr:{tab}" not in e.sesion(), "la captura sigue en storage.session tras pasarla al respaldo"
    caja = pestana.locator("#captura").bounding_box()
    escala = caja["width"] / 1280  # la captura mide lo que la ventana de la página: 1280 × 720
    # El QR está en (40, 40) y mide 300 en la página original.
    recortar(pestana, caja["x"] + 30 * escala, caja["y"] + 30 * escala, 320 * escala, 320 * escala)
    pestana.wait_for_selector("#panel", state="visible")
    assert pestana.locator("#panel .dominio").inner_text() == "www.universidad.example"


def archivo_sin_permiso(e):
    # Este Chromium permite file:// de entrada, así que no se puede provocar el caso real: la decisión se prueba en
    # tests/unit/sesion.test.js y aquí se comprueba lo que ve el autor en la pestaña de respaldo.
    id_extension = e.sw.url.split("/")[2]
    pestana = e.contexto.new_page()
    pestana.goto(f"chrome-extension://{id_extension}/scanner.html?tab=0&motivo=archivos")
    pestana.wait_for_selector("#permitir", state="visible")
    assert "Permitir el acceso a URLs de archivo" in pestana.locator("body").inner_text()


def overlay_tardio_se_quita(e):
    # Si el overlay confirma tarde y se usa el respaldo, no deben quedar las dos cosas a la vez.
    page = e.abrir("qr.html")
    e.sw.evaluate("self.qrRapido.esperaConfirmacionMs = 0")  # simula un overlay que llega tarde
    try:
        e.escanear(page)
        e.respaldo()
        time.sleep(1)
        assert e.overlays(page) == 0, "quedó el overlay tardío además de la pestaña de respaldo"
    finally:
        e.sw.evaluate("self.qrRapido.esperaConfirmacionMs = 500")


def ventana_modal(e):
    # Una ventana modal (o un video a pantalla completa) queda siempre encima del overlay: se usa el respaldo.
    page = e.abrir("modal.html")
    e.escanear(page)
    pestana = e.respaldo()
    assert motivo(pestana) == "no-inyectable", pestana.url
    pestana.wait_for_selector("#captura.lista")
    assert e.overlays(page) == 0


def captura_demasiado_grande(e):
    # Si la captura no cabe ni en JPEG, la pestaña de respaldo lo explica y deja pegar una imagen.
    id_extension = e.sw.url.split("/")[2]
    pestana = e.contexto.new_page()
    pestana.goto(f"chrome-extension://{id_extension}/scanner.html?tab=0&motivo=grande")
    pestana.wait_for_selector("#pegar", state="visible")
    assert "demasiado grande" in pestana.locator("#explicacion").inner_text()


def soltar_imagen_rota(destino):
    """Suelta en `destino` (página o marco) un archivo .png que no es una imagen."""
    destino.evaluate(
        """() => { const dt = new DataTransfer();
                   dt.items.add(new File([new Uint8Array([137, 80, 78, 71, 1, 2, 3])], 'rota.png', { type: 'image/png' }));
                   document.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }"""
    )


def imagen_que_no_abre_en_respaldo(e):
    id_extension = e.sw.url.split("/")[2]
    pestana = e.contexto.new_page()
    pestana.goto(f"chrome-extension://{id_extension}/scanner.html?tab=0&motivo=sin-captura")
    pestana.wait_for_selector("#pegar")
    soltar_imagen_rota(pestana)
    pestana.wait_for_selector("#panel", timeout=5000)
    assert "No pude abrir esa imagen" in pestana.locator("#panel").inner_text()


if __name__ == "__main__":
    correr([pagina_interna, no_confirma, archivo_sin_permiso, overlay_tardio_se_quita, ventana_modal,
            captura_demasiado_grande, imagen_que_no_abre_en_respaldo])
