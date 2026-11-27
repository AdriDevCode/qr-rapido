"""Capturas de la pestaña de respaldo (docs/capturas/respaldo-*.png). Para revisar a ojo."""
from comun import RAIZ, Entorno, recortar

SALIDA = RAIZ / "docs" / "capturas"

with Entorno() as e:
    page = e.abrir("quita-iframes.html")
    e.escanear(page)
    pestana = e.respaldo()
    pestana.wait_for_selector("#captura.lista")
    pestana.screenshot(path=SALIDA / "respaldo-1-captura.png")
    caja = pestana.locator("#captura").bounding_box()
    escala = caja["width"] / 1280
    recortar(pestana, caja["x"] + 30 * escala, caja["y"] + 30 * escala, 320 * escala, 320 * escala)
    pestana.wait_for_selector("#panel")
    pestana.screenshot(path=SALIDA / "respaldo-2-leido.png")
    id_extension = e.sw.url.split("/")[2]
    for motivo in ("sin-captura", "archivos"):
        p = e.contexto.new_page()
        p.goto(f"chrome-extension://{id_extension}/scanner.html?tab=0&motivo={motivo}")
        p.wait_for_selector("#pegar")
        p.screenshot(path=SALIDA / f"respaldo-3-{motivo}.png")
print("listo")
