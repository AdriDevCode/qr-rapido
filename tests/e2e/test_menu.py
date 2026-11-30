"""Tarea 7: clic derecho sobre una imagen → leer su QR sin recortar."""
from comun import correr, esperar

QR = "http://127.0.0.1:8781/fixtures/qr-normal.png"


def panel(e, page):
    marco = e.overlay(page)
    marco.wait_for_selector("#panel", state="visible")
    return marco


def imagen_visible(e):
    page = e.abrir("qr.html")
    e.menu_imagen(page, QR)
    marco = panel(e, page)
    assert marco.locator("#panel .dominio").inner_text() == "www.universidad.example"


def imagen_fuera_de_vista(e):
    page = e.abrir("imagen-abajo.html")
    assert page.evaluate("scrollY") == 0
    e.menu_imagen(page, QR)
    marco = panel(e, page)
    assert page.evaluate("scrollY") > 0, "no se desplazó hasta la imagen"
    assert marco.locator("#panel .dominio").inner_text() == "www.universidad.example"


def imagen_en_iframe(e):
    page = e.abrir("qr.html")
    e.menu_imagen(page, QR, frame_id=3)
    marco = panel(e, page)
    texto = marco.locator("#panel").inner_text()
    assert "recórtala a mano" in texto, texto
    marco.locator('#panel button[data-accion="otra-vez"]').click()
    esperar(lambda: marco.locator("#panel").count() == 0 and not marco.evaluate("document.getElementById('capa').hidden"),
            mensaje="«Recortar» no abrió el recorte")


def imagen_no_encontrada(e):
    page = e.abrir("qr.html")
    e.menu_imagen(page, "http://127.0.0.1:8781/fixtures/no-existe.png")
    marco = panel(e, page)
    assert "recórtala a mano" in marco.locator("#panel").inner_text()


def imagen_repetida_elige_la_visible(e):
    # La misma imagen tres veces: oculta, fuera de la vista y a la vista. Se lee la que se ve, sin desplazar.
    page = e.abrir("imagen-repetida.html")
    e.menu_imagen(page, QR)
    marco = panel(e, page)
    assert page.evaluate("scrollY") == 0, "se desplazó a otra copia de la imagen"
    assert marco.locator("#panel .dominio").inner_text() == "www.universidad.example"


def aviso_iframe_neutro(e):
    page = e.abrir("qr.html")
    e.menu_imagen(page, QR, frame_id=3)
    texto = panel(e, page).locator("#panel").inner_text()
    assert "otro sitio" not in texto, texto
    assert "recórtala a mano" in texto


if __name__ == "__main__":
    correr([imagen_visible, imagen_fuera_de_vista, imagen_en_iframe, imagen_no_encontrada,
            imagen_repetida_elige_la_visible, aviso_iframe_neutro])
