"""Corre el banco contra la extensión anterior y mide QR Rápido de punta a punta; escribe docs/banco-resultados.md.

Uso: node bench/preparar.mjs && python bench/correr.py
"""
import functools
import http.server
import os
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
OTRA = pathlib.Path(os.environ.get("LOCALAPPDATA", "")) / "Google/Chrome/User Data/Default/Extensions/<id>/2.7.0_0"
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
    pierde = [f["nombre"] for f in normales if f["otra"]["leyo"] and not f["nuestro"]["leyo"]]
    tam_nuestro = tamano(RAIZ / "extension")
    tam_otra = tamano(OTRA) if OTRA.exists() else None
    a_med, l_med = statistics.median(arranques), statistics.median(lecturas)

    lineas = [
        "# Banco: QR Rápido contra la extensión anterior",
        "",
        f"Medido el {date.today().isoformat()} en esta PC, con el Chromium de Playwright sin ventana.",
        f"Cada caso se lee {datos['repeticiones']} veces con cada lector; el tiempo es la mediana y «lee» es si dio el texto exacto.",
        "QR Rápido: jsQR 1.4.0 con nuestra configuración (`extension/lib/decodificar.js`).",
        "la extensión anterior: su ZXing en WASM con sus opciones (`tryHarder`, `tryRotate`, `tryInvert`, `tryDownscale`, todos los formatos).",
        "",
        "## Lectura del mismo recorte",
        "",
        "| Grupo | Caso | QR Rápido | | la extensión anterior | |",
        "|---|---|---:|---|---:|---|",
    ]
    for f in filas:
        n, q = f["nuestro"], f["otra"]
        lineas.append(f"| {f['grupo']} | {f['nombre']} | {n['ms']} ms | {si_no(n['leyo'])} | {q['ms']} ms | {si_no(q['leyo'])} |")
    lineas += [
        "",
        f"Arranque del motor de la extensión anterior (cargar e instanciar el WASM de 1 MB): **{datos['arranqueZXing']} ms**, en cada pestaña que abre.",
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
        "- La lentitud de la extensión anterior no viene del lector: su ZXing lee el mismo recorte igual de rápido o más que jsQR, y",
        "  arranca en unos milisegundos. Viene de su forma de trabajar: cada escaneo abre una pestaña nueva, carga 1,7 MB",
        "  (WASM, fuentes, idiomas) y pasa la captura en base64 por `storage.local`, en disco. QR Rápido evita todo eso.",
        "- ZXing es más robusto que jsQR en los casos difíciles: QR diminutos (módulo de 1,5 px) y QR muy densos.",
        "  Con QR Rápido, esos se leen ampliando la página con Ctrl + rueda antes de recortar (el aviso lo dice).",
        "- El tiempo de punta a punta de la extensión anterior no se midió aquí: Playwright no puede pulsar su botón. Se compara a ojo",
        "  en la prueba con el autor (Tarea 9).",
        "",
        "## Tamaño",
        "",
        f"- QR Rápido: **{tam_nuestro / 1024:.0f} KB**.",
        f"- la extensión anterior: **{tam_otra / 1024:.0f} KB**." if tam_otra else "- la extensión anterior: no está instalada; no se midió.",
        "",
        "## Criterios del diseño",
        "",
        f"- Botón → overlay < 300 ms: {si_no(a_med < 300)} ({a_med:.0f} ms).",
        f"- Soltar → resultado < 150 ms: {si_no(l_med < 150)} ({l_med:.0f} ms).",
        f"- Paquete < 400 KB: {si_no(tam_nuestro < 409600)} ({tam_nuestro / 1024:.0f} KB).",
        f"- Lee todos los QR normales que lee la extensión anterior: {si_no(not pierde)}" + (f" (no lee: {', '.join(pierde)})." if pierde else "."),
        "",
    ]
    (RAIZ / "docs" / "banco-resultados.md").write_text("\n".join(lineas), encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")  # la consola de Windows no imprime «→» en cp1252
    print("\n".join(lineas))


if __name__ == "__main__":
    datos = banco()
    arranques, lecturas = punta_a_punta()
    informe(datos, arranques, lecturas)
