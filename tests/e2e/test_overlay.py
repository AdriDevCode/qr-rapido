"""Tarea 4: el overlay aparece, confirma, se cierra, y sobrevive a una página hostil."""
import time

from comun import correr, esperar


def overlay_aparece(e):
    page = e.abrir("qr.html")
    e.escanear(page)
    assert e.overlays(page) == 1, f"no hay un overlay; sesión: {e.sesion()}"
    marco = page.locator("iframe[data-qr-rapido]").bounding_box()
    assert marco == {"x": 0, "y": 0, "width": 1280, "height": 720}, f"el overlay no cubre la ventana: {marco}"
    e.overlay(page).wait_for_selector("#captura", state="visible")
    medicion = esperar(lambda: e.sesion().get("mediciones", {}).get("arranqueMs"), mensaje="sin medición de arranque")
    print(f"       arranque: {medicion} ms")
    assert medicion < 300, f"el overlay tardó {medicion} ms"


def segundo_pulso_cierra(e):
    page = e.abrir("qr.html")
    tab = e.escanear(page)
    e.escanear(page)
    esperar(lambda: e.overlays(page) == 0, mensaje=f"el segundo pulso no cerró el overlay; sesión: {e.sesion()}")
    esperar(lambda: f"qr:{tab}" not in e.sesion(), mensaje="la sesión no se borró")


def esc_cierra(e):
    page = e.abrir("qr.html")
    e.escanear(page)
    e.overlay(page).wait_for_selector("#captura", state="visible")
    page.keyboard.press("Escape")
    esperar(lambda: e.overlays(page) == 0, mensaje="Esc no cerró el overlay")


def css_hostil(e):
    page = e.abrir("oculta-iframes.html")
    e.escanear(page)
    if e.sesion().get("ultimoRespaldo") == "no-inyectable":
        return  # no se pudo mostrar y cayó al respaldo: también vale
    estilo = page.evaluate(
        """() => { const s = getComputedStyle(document.querySelector('iframe[data-qr-rapido]'));
                   return [s.display, s.visibility, s.opacity, s.zIndex]; }"""
    )
    assert estilo == ["block", "visible", "1", "2147483647"], f"la página escondió el overlay: {estilo}"


def captura_no_queda_en_memoria(e):
    page = e.abrir("qr.html")
    tab = e.escanear(page)
    e.overlay(page).wait_for_selector("#captura.lista")
    registro = e.sesion()[f"qr:{tab}"]
    assert registro["tieneCaptura"] is False, "la captura sigue en storage.session después de entregarla"


def pagina_no_roba_captura(e):
    page = e.abrir("qr.html")
    e.escanear(page)
    e.overlay(page).wait_for_selector("#captura.lista")
    # La página copia la dirección del overlay y monta su propia copia, que pedirá la captura.
    page.evaluate(
        """() => { const src = document.querySelector('iframe[data-qr-rapido]').src;
                   const f = document.createElement('iframe'); f.id = 'copia'; f.src = src;
                   document.body.appendChild(f); }"""
    )
    copia = esperar(lambda: page.frame_locator("#copia").locator("body").count() and page.frames[-1])
    time.sleep(0.6)
    assert copia.locator("#captura.lista").count() == 0, "la copia montada por la página recibió la captura"
    assert e.overlays(page) == 1, "la copia de la página cerró el overlay de verdad"


if __name__ == "__main__":
    correr([overlay_aparece, segundo_pulso_cierra, esc_cierra, css_hostil, captura_no_queda_en_memoria,
            pagina_no_roba_captura])
