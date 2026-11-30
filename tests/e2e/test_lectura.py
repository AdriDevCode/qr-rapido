"""Tarea 5: recortar, leer y mostrar el resultado en el overlay."""
import time

from comun import correr_grupos, esperar, pulsar_esc, recortar

URL_WEB = "https://www.universidad.example/"
LARGO = "BEGIN:VCARD\nNOTE:" + "x" * 1000 + "\nEND:VCARD"


def leer(e, page, x, y, ancho, alto):
    """Abre el overlay, recorta y espera el panel. Devuelve el marco del overlay."""
    e.escanear(page)
    marco = e.overlay(page)
    marco.wait_for_selector("#captura", state="visible")
    recortar(page, x, y, ancho, alto)
    marco.wait_for_selector("#panel", state="visible", timeout=3000)
    return marco


def texto(marco, selector):
    return marco.locator(f"#panel {selector}").inner_text()


def lee_qr_normal(e):
    page = e.abrir("qr-varios.html")
    marco = leer(e, page, 30, 30, 320, 320)
    assert texto(marco, ".dominio") == "www.universidad.example", texto(marco, ".dominio")
    assert texto(marco, ".nivel") == "Sin señales de riesgo", texto(marco, ".nivel")
    medicion = esperar(lambda: e.sesion().get("mediciones", {}).get("resultadoMs"), mensaje="sin medición de lectura")
    print(f"       lectura: {medicion} ms")
    assert medicion < 150, f"leer tardó {medicion} ms"


def lee_pequeno_e_invertido(e):
    page = e.abrir("qr-varios.html")
    marco = leer(e, page, 390, 30, 110, 110)
    assert texto(marco, ".dominio") == "www.universidad.example", "pequeño: " + texto(marco, ".dominio")
    pulsar_esc(marco)
    esperar(lambda: e.overlays(page) == 0)
    marco = leer(e, page, 550, 30, 320, 320)
    assert texto(marco, ".dominio") == "www.universidad.example", "invertido: " + texto(marco, ".dominio")


def poner_zoom(e, page, factor):
    e.sw.evaluate(
        """async ([url, f]) => { const t = (await chrome.tabs.query({})).find((t) => t.url === url);
                                 await chrome.tabs.setZoom(t.id, f); }""",
        [page.url, factor],
    )
    time.sleep(0.3)


def zoom_125(e):
    page = e.abrir("qr-varios.html")
    page.bring_to_front()
    poner_zoom(e, page, 1.25)
    try:
        # Con zoom 1,25 el QR normal (40,40,300) queda en (50,50,375) en la ventana.
        marco = leer(e, page, 40, 40, 395, 395)
        assert texto(marco, ".dominio") == "www.universidad.example", texto(marco, ".dominio")
    finally:
        poner_zoom(e, page, 1)  # Chrome guarda el zoom por sitio: sin esto, las pruebas siguientes corren ampliadas


def captura_congelada(e):
    page = e.abrir("cambia.html")
    e.escanear(page)
    marco = e.overlay(page)
    marco.wait_for_selector("#captura", state="visible")
    page.evaluate("document.getElementById('qr').remove()")  # la página cambia: el QR ya no está
    recortar(page, 30, 30, 320, 320)
    marco.wait_for_selector("#panel", state="visible")
    assert texto(marco, ".dominio") == "www.universidad.example"


def recorte_lento(e):
    page = e.abrir("qr.html")
    e.escanear(page)
    marco = e.overlay(page)
    marco.wait_for_selector("#captura", state="visible")
    time.sleep(35)  # Chrome cierra el service worker tras ~30 s sin eventos
    recortar(page, 30, 30, 320, 320)
    marco.wait_for_selector("#panel", state="visible")
    assert texto(marco, ".dominio") == "www.universidad.example"


def clic_sin_arrastre(e):
    page = e.abrir("qr.html")
    errores = []
    page.on("console", lambda m: errores.append(m.text) if m.type == "error" else None)
    e.escanear(page)
    marco = e.overlay(page)
    marco.wait_for_selector("#captura", state="visible")
    page.mouse.click(200, 200)
    time.sleep(0.3)
    assert marco.locator("#panel").count() == 0, "un clic no debe leer nada"
    assert e.overlays(page) == 1, "un clic no debe cerrar el overlay"
    assert not [x for x in errores if "favicon" not in x], errores


def nada_que_leer(e):
    page = e.abrir("qr.html")
    marco = leer(e, page, 500, 300, 300, 200)
    assert "No se encontró un código QR" in marco.locator("#panel").inner_text()
    marco.locator('#panel button[data-accion="otra-vez"]').click()
    assert marco.locator("#panel").count() == 0, "«Recortar otra vez» debe volver al recorte"


def texto_largo(e):
    page = e.abrir("largo.html")
    marco = leer(e, page, 30, 30, 660, 660)
    caja = marco.locator("#panel").bounding_box()
    assert caja["y"] >= 0 and caja["y"] + caja["height"] <= 720, f"el panel se sale de la ventana: {caja}"
    marco.locator('#panel button[data-accion="copiar"]').click()
    copiado = esperar(lambda: page.evaluate("navigator.clipboard.readText()"), mensaje="no copió nada")
    copiado = copiado.replace("\r\n", "\n")  # el portapapeles de Windows guarda los saltos de línea como \r\n
    assert copiado == LARGO, f"copió {len(copiado)} caracteres"


def peligroso_sin_abrir(e):
    page = e.abrir("qr-varios.html")
    marco = leer(e, page, 30, 370, 320, 320)
    assert marco.locator('#panel button[data-accion="abrir"]').count() == 0, "un javascript: no debe tener Abrir"
    assert "javascript:alert(1)" in texto(marco, ".contenido")


def riesgo_alto_confirma(e):
    e.contexto.route("**/*cuenta-segura.xyz*", lambda ruta: ruta.abort())
    page = e.abrir("qr-varios.html")
    marco = leer(e, page, 390, 370, 320, 320)
    panel = marco.locator("#panel").inner_text().replace("\n", " | ")
    assert marco.locator("#panel .nivel").count() == 1, f"el panel no trae nivel: {panel[:160]}"
    assert texto(marco, ".nivel") == "Riesgo alto", texto(marco, ".nivel")
    assert texto(marco, ".dominio .real") == "cuenta-segura.xyz", "el dominio real no está resaltado"
    # Se cuentan las pestañas de Chrome: Playwright no registra las abiertas con noopener desde un marco de la extensión.
    pestanas = lambda: e.sw.evaluate("async () => (await chrome.tabs.query({})).map((t) => t.pendingUrl || t.url || '')")
    try:
        abrir = marco.locator('#panel button[data-accion="abrir"]')
        abrir.click()
        time.sleep(0.3)
        assert not [u for u in pestanas() if "cuenta-segura.xyz" in u], "el primer clic no debe abrir"
        assert abrir.inner_text() == "¿Abrir de todas formas?", abrir.inner_text()
        abrir.click()
        esperar(lambda: [u for u in pestanas() if "cuenta-segura.xyz" in u], mensaje="el segundo clic no abrió")
    finally:
        e.externas[:] = [u for u in e.externas if "cuenta-segura.xyz" not in u]  # navegación pedida y abortada


def pegar_imagen(e):
    page = e.abrir("qr.html")
    page.evaluate(
        """async () => { const blob = await (await fetch('../fixtures/qr-normal.png')).blob();
                         await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); }"""
    )
    e.escanear(page)
    marco = e.overlay(page)
    marco.wait_for_selector("#captura", state="visible")
    page.keyboard.press("Control+V")
    marco.wait_for_selector("#panel", state="visible")
    assert texto(marco, ".dominio") == "www.universidad.example"


def escala_150(e):
    page = e.abrir("qr-varios.html")
    marco = leer(e, page, 30, 30, 320, 320)
    assert texto(marco, ".dominio") == "www.universidad.example", texto(marco, ".dominio")


def imagen_que_no_abre(e):
    # Soltar un archivo que dice ser PNG pero no lo es: aviso claro, no silencio.
    from test_respaldo import soltar_imagen_rota
    page = e.abrir("qr.html")
    e.escanear(page)
    marco = e.overlay(page)
    marco.wait_for_selector("#captura.lista")
    soltar_imagen_rota(marco)
    marco.wait_for_selector("#panel", timeout=5000)
    assert "No pude abrir esa imagen" in marco.locator("#panel").inner_text()


def puntero_cancelado(e):
    # Si el sistema cancela el puntero a mitad de arrastre (una notificación, Alt+Tab), el recuadro desaparece
    # y el siguiente recorte funciona normal.
    page = e.abrir("qr.html")
    e.escanear(page)
    marco = e.overlay(page)
    marco.wait_for_selector("#captura.lista")
    page.mouse.move(30, 30)
    page.mouse.down()
    page.mouse.move(200, 200, steps=3)
    marco.evaluate("document.getElementById('capa').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }))")
    estado = marco.evaluate("""() => ({ recortando: document.body.classList.contains('recortando'),
                                        recuadro: !document.querySelector('.seleccion').hidden })""")
    assert estado == {"recortando": False, "recuadro": False}, estado
    page.mouse.move(250, 250)
    time.sleep(0.2)
    assert marco.evaluate("document.querySelector('.seleccion').hidden"), "el recuadro siguió al ratón tras la cancelación"
    page.mouse.up()
    time.sleep(0.2)
    assert marco.locator("#panel").count() == 0, "una cancelación no debe leer nada"
    recortar(page, 30, 30, 320, 320)
    marco.wait_for_selector("#panel")
    assert texto(marco, ".dominio") == "www.universidad.example"


if __name__ == "__main__":
    correr_grupos([
        ({}, [lee_qr_normal, lee_pequeno_e_invertido, zoom_125, captura_congelada, clic_sin_arrastre, nada_que_leer,
              texto_largo, peligroso_sin_abrir, riesgo_alto_confirma, pegar_imagen, imagen_que_no_abre, puntero_cancelado,
              recorte_lento]),
        ({"escala": 1.5}, [escala_150]),
    ])
