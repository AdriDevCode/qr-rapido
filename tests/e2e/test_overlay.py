"""Tarea 4: el overlay aparece, confirma, se cierra, y sobrevive a una página hostil."""
import time

from comun import correr, esperar, pulsar_esc, recortar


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
    marco = e.overlay(page)
    marco.wait_for_selector("#captura", state="visible")
    pulsar_esc(marco)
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


def no_captura_otra_pestana(e):
    # Si la pestaña activa ya no es la del escaneo (el autor cambió de pestaña), no se captura nada.
    a = e.abrir("qr.html")
    b = e.abrir("oculta-iframes.html")
    b.bring_to_front()
    e.sw.evaluate(
        """async (url) => { const tab = (await chrome.tabs.query({})).find((t) => t.url === url);
                            await self.qrRapido.iniciarEscaneo(tab); }""",
        a.url,
    )
    time.sleep(0.6)
    assert e.overlays(a) == 0, "puso un overlay en una pestaña que no estaba a la vista"
    assert not [p for p in e.contexto.pages if "scanner.html" in p.url], "abrió el respaldo"
    assert not [k for k, v in e.sesion().items() if k.startswith("qr:") and v.get("tieneCaptura")], "guardó una captura"


def recarga_y_vuelve_a_abrir(e):
    # Con el overlay abierto, el autor recarga la página: el siguiente pulso debe abrir el overlay, no «cerrarlo».
    page = e.abrir("qr.html")
    e.escanear(page)
    e.overlay(page).wait_for_selector("#captura.lista")
    page.reload()
    page.wait_for_load_state("load")
    time.sleep(1.1)  # límite de capturas de Chrome
    e.escanear(page)
    e.overlay(page).wait_for_selector("#captura.lista")
    assert e.overlays(page) == 1


def doble_pulso_al_abrir(e):
    # Doble clic en el ícono: dos escaneos a la vez en la misma pestaña. Un solo overlay y ningún respaldo.
    page = e.abrir("qr.html")
    page.bring_to_front()
    e.sw.evaluate(
        """async (url) => { const tab = (await chrome.tabs.query({})).find((t) => t.url === url);
                            await Promise.all([self.qrRapido.iniciarEscaneo(tab), self.qrRapido.iniciarEscaneo(tab)]); }""",
        page.url,
    )
    time.sleep(1)
    assert e.overlays(page) == 1, f"overlays: {e.overlays(page)}"
    assert not [p for p in e.contexto.pages if "scanner.html" in p.url], "abrió una pestaña de respaldo"


def csp_bloquea_lo_externo(e):
    # La política del overlay bloquea imágenes, estilos y conexiones de fuera; la extensión no choca con ella.
    page = e.abrir("qr.html")
    infracciones = []
    e.escanear(page)
    marco = e.overlay(page)
    marco.wait_for_selector("#captura.lista")
    marco.evaluate("""() => { window.__csp = []; document.addEventListener('securitypolicyviolation',
                                (ev) => window.__csp.push(ev.violatedDirective)); }""")
    marco.evaluate("""() => { const i = new Image(); i.src = 'http://127.0.0.1:8782/fixtures/qr-normal.png';
                              document.body.append(i);
                              const l = document.createElement('link'); l.rel = 'stylesheet';
                              l.href = 'http://127.0.0.1:8782/paginas/nada.css'; document.head.append(l); }""")
    recortar(page, 30, 30, 320, 320)  # el uso normal no debe dar ninguna infracción propia
    marco.wait_for_selector("#panel")
    bloqueado = esperar(lambda: marco.evaluate("window.__csp.length >= 2 && window.__csp"), mensaje="no bloqueó lo externo")
    assert sorted(set(bloqueado)) == ["img-src", "style-src-elem"], bloqueado


def css_que_recorta(e):
    # Una página que recorta, enmascara, gira o encoge los iframes no puede tapar ni deformar el overlay.
    page = e.abrir("tapa-iframes.html")
    e.escanear(page)
    assert e.sesion().get("ultimoRespaldo") is None, "no debería necesitar el respaldo"
    marco = page.locator("iframe[data-qr-rapido]")
    assert marco.bounding_box() == {"x": 0, "y": 0, "width": 1280, "height": 720}, marco.bounding_box()
    estilo = page.evaluate(
        """() => { const s = getComputedStyle(document.querySelector('iframe[data-qr-rapido]'));
                   return [s.clipPath, s.maskImage, s.scale, s.rotate, s.translate, s.zoom, s.contain, s.filter]; }"""
    )
    assert estilo == ["none", "none", "none", "none", "none", "1", "none", "none"], estilo
    assert page.evaluate("document.querySelector('iframe[data-qr-rapido]').allow") == "clipboard-write"


if __name__ == "__main__":
    correr([overlay_aparece, segundo_pulso_cierra, esc_cierra, css_hostil, captura_no_queda_en_memoria,
            pagina_no_roba_captura, no_captura_otra_pestana,
            recarga_y_vuelve_a_abrir, doble_pulso_al_abrir, csp_bloquea_lo_externo,
            css_que_recorta])
