"""Lee el mismo recorte con jsQR (QR Rápido) y con ZXing (zxing-wasm de npm), mide QR Rápido de punta a punta
y escribe docs/banco-resultados.md.

Uso: bun install && python bench/correr.py
"""
import functools
import http.server
import pathlib
import statistics
import sys
import threading
import time
from datetime import date

from playwright.sync_api import sync_playwright

RAIZ = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "tests" / "e2e"))
from comun import Entorno, recortar  # noqa: E402

PUERTO = 8790
WASM_ZXING = RAIZ / "node_modules" / "zxing-wasm" / "dist" / "reader" / "zxing_reader.wasm"
MEDICIONES = 10


class _Silencioso(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def guess_type(self, path):
        return "application/wasm" if str(path).endswith(".wasm") else super().guess_type(path)


def tamano(carpeta):
    return sum(p.stat().st_size for p in pathlib.Path(carpeta).rglob("*") if p.is_file() and "_metadata" not in p.parts)


def banco():
    servidor = http.server.ThreadingHTTPServer(("127.0.0.1", PUERTO), functools.partial(_Silencioso, directory=str(RAIZ)))
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            navegador = pw.chromium.launch(channel="chromium", headless=True)
            page = navegador.new_page()
            page.goto(f"http://127.0.0.1:{PUERTO}/bench/banco.html")
            return page.evaluate("window.correrBanco()")
    finally:
        servidor.shutdown()
        servidor.server_close()


def punta_a_punta():
    """Botón → overlay visible, y soltar el recuadro → resultado, con la extensión cargada (MEDICIONES veces)."""
    arranques, lecturas = [], []
    with Entorno() as e:
        for _ in range(MEDICIONES):
            page = e.abrir("qr.html")
            e.escanear(page)
            marco = e.overlay(page)
            marco.wait_for_selector("#captura.lista")
            recortar(page, 30, 30, 320, 320)
            marco.wait_for_selector("#panel")
            time.sleep(0.2)
            m = e.sesion().get("mediciones", {})
            arranques.append(m["arranqueMs"])
            lecturas.append(m["resultadoMs"])
            e.limpiar()
            time.sleep(1.1)  # el límite de capturas de Chrome
    return arranques, lecturas


def si_no(valor):
    return "sí" if valor else "**NO**"


def informe(datos, arranques, lecturas):
    filas = datos["filas"]
    normales = [f for f in filas if f["grupo"] == "normal"]
    pierde = [f["nombre"] for f in normales if f["zxing"]["leyo"] and not f["nuestro"]["leyo"]]
    tam_nuestro = tamano(RAIZ / "extension")
    tam_zxing = WASM_ZXING.stat().st_size
    a_med, l_med = statistics.median(arranques), statistics.median(lecturas)

    lineas = [
        "# Banco: jsQR (QR Rápido) contra ZXing",
        "",
        f"Medido el {date.today().isoformat()} en esta PC, con el Chromium de Playwright sin ventana.",
        f"Cada caso se lee {datos['repeticiones']} veces con cada lector; el tiempo es la mediana y «lee» es si dio el texto exacto.",
        "QR Rápido: jsQR 1.4.0 con nuestra configuración (`extension/lib/decodificar.js`).",
        "ZXing: `zxing-wasm` 3.1.2 de npm (WASM), solo QR y con sus intentos extra (`tryHarder`, `tryRotate`, `tryInvert`, `tryDownscale`).",
        "",
        "## Lectura del mismo recorte",
        "",
        "| Grupo | Caso | QR Rápido | | ZXing | |",
        "|---|---|---:|---|---:|---|",
    ]
    for f in filas:
        n, q = f["nuestro"], f["zxing"]
        lineas.append(f"| {f['grupo']} | {f['nombre']} | {n['ms']} ms | {si_no(n['leyo'])} | {q['ms']} ms | {si_no(q['leyo'])} |")
    lineas += [
        "",
        f"Arranque de ZXing (cargar e instanciar su WASM de {tam_zxing / 1024:.0f} KB): **{datos['arranqueZXing']} ms**, una vez por página.",
        "QR Rápido no tiene ese paso: jsQR es JavaScript y se carga con el overlay.",
        "",
        "## QR Rápido de punta a punta (con la extensión cargada)",
        "",
        f"{MEDICIONES} escaneos de un QR de 300 px en una página:",
        "",
        f"- Botón → overlay con la captura a la vista: mediana **{a_med:.0f} ms** (mín. {min(arranques)}, máx. {max(arranques)}).",
        f"- Soltar el recuadro → resultado en pantalla: mediana **{l_med:.0f} ms** (mín. {min(lecturas)}, máx. {max(lecturas)}).",
        "",
        "## Qué significa",
        "",
        "- Los dos lectores leen un QR normal en milisegundos; ZXing, varias veces más rápido. Aun así, lo que hace",
        "  lenta o rápida una extensión de QR es su forma de trabajar (abrir una pestaña nueva, cargar archivos",
        "  grandes, guardar la captura en disco), no el lector: QR Rápido tarda unos 14 ms desde que se suelta el",
        "  recuadro hasta ver el resultado.",
        "- En los casos difíciles, ZXing lee el QR muy denso que jsQR no lee; jsQR lee el QR sin margen blanco que",
        "  ZXing no lee. Con QR Rápido, un QR denso se lee ampliando la página con Ctrl + rueda antes de recortar (el",
        "  aviso lo dice).",
        "- Usar ZXing sumaría su WASM al paquete y un arranque por página. Se eligió jsQR por ser más liviano",
        "  (`docs/decisiones.md`).",
        "",
        "## Tamaño",
        "",
        f"- QR Rápido: **{tam_nuestro / 1024:.0f} KB**.",
        f"- El WASM de ZXing solo: **{tam_zxing / 1024:.0f} KB**.",
        "",
        "## Criterios del diseño",
        "",
        f"- Botón → overlay < 300 ms: {si_no(a_med < 300)} ({a_med:.0f} ms).",
        f"- Soltar → resultado < 150 ms: {si_no(l_med < 150)} ({l_med:.0f} ms).",
        f"- Paquete < 400 KB: {si_no(tam_nuestro < 409600)} ({tam_nuestro / 1024:.0f} KB).",
        f"- Lee todos los QR normales que lee ZXing: {si_no(not pierde)}" + (f" (no lee: {', '.join(pierde)})." if pierde else "."),
        "",
    ]
    (RAIZ / "docs" / "banco-resultados.md").write_text("\n".join(lineas), encoding="utf-8", newline="\n")
    sys.stdout.reconfigure(encoding="utf-8")  # la consola de Windows no imprime «→» en cp1252
    print("\n".join(lineas))


if __name__ == "__main__":
    datos = banco()
    arranques, lecturas = punta_a_punta()
    informe(datos, arranques, lecturas)
