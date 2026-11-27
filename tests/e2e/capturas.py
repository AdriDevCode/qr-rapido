"""Capturas de cada estado del overlay, sobre una página clara y una oscura (docs/capturas/). Para revisar a ojo."""
import time

from comun import RAIZ, Entorno

SALIDA = RAIZ / "docs" / "capturas"
ESTADOS = {
    "precaucion": "http://bit.ly/curso-frances",
    "alto": "https://paypal.com.cuenta-segura.xyz/login",
    "peligroso": "javascript:alert(document.cookie)",
    "texto-largo": "BEGIN:VCARD\nFN:Ana Pérez\nNOTE:" + "Horario de atención de lunes a viernes. " * 30 + "\nEND:VCARD",
    "sin-qr": None,
}


def pintar(marco, contenido):
    marco.evaluate(
        """async (contenido) => {
            const m = await import('./ui/resultado.js');
            const r = await import('./lib/riesgo.js');
            document.getElementById('capa').hidden = true;
            document.getElementById('ayuda').hidden = true;
            const nada = { copiar() {}, abrir() {}, otraVez() {}, cerrar() {} };
            const analisis = contenido === null ? null : r.analizarContenido(contenido);
            m.mostrarResultado(document.getElementById('raiz'), analisis, nada);
        }""",
        contenido,
    )


def main():
    SALIDA.mkdir(parents=True, exist_ok=True)
    with Entorno() as e:
        for tema, pagina in (("claro", "qr-varios.html"), ("oscuro", "oscura.html")):
            page = e.abrir(pagina)
            page.emulate_media(color_scheme="dark" if tema == "oscuro" else "light")
            e.escanear(page)
            marco = e.overlay(page)
            marco.wait_for_selector("#captura.lista")
            page.screenshot(path=SALIDA / f"{tema}-1-ayuda.png")
            page.mouse.move(30, 30)
            page.mouse.down()
            page.mouse.move(350, 350, steps=5)
            page.screenshot(path=SALIDA / f"{tema}-2-recortando.png")
            page.mouse.up()
            marco.wait_for_selector("#panel")
            page.screenshot(path=SALIDA / f"{tema}-3-enlace.png")
            for i, (nombre, contenido) in enumerate(ESTADOS.items(), start=4):
                pintar(marco, contenido)
                if nombre == "alto":
                    marco.locator('#panel button[data-accion="abrir"]').click()
                page.screenshot(path=SALIDA / f"{tema}-{i}-{nombre}.png")
            e.limpiar()
            time.sleep(1.1)  # límite de capturas de Chrome
    print(f"capturas en {SALIDA}")


if __name__ == "__main__":
    main()
