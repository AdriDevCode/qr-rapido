"""PDF y video con un QR para las pruebas de la Tarea 9 (tests/e2e/fixtures, fuera de git).
Necesita los PNG de generar-fixtures.mjs."""
import pathlib
import subprocess

from PIL import Image

DIR = pathlib.Path(__file__).resolve().parent / "fixtures"
qr = Image.open(DIR / "qr-normal.png").convert("RGB")

# PDF de una hoja A4 (150 ppp) con el QR arriba a la izquierda, como una factura.
hoja = Image.new("RGB", (1240, 1754), "white")
hoja.paste(qr.resize((450, 450), Image.NEAREST), (120, 160))
hoja.save(DIR / "qr.pdf", resolution=150)

# Video de 20 s: el QR fijo en el centro de un fondo oscuro.
cuadro = Image.new("RGB", (1280, 720), (20, 20, 30))
cuadro.paste(qr, (490, 210))
cuadro.save(DIR / "cuadro-video.png")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-i", str(DIR / "cuadro-video.png"), "-t", "20",
                "-c:v", "libvpx-vp9", "-b:v", "1M", "-pix_fmt", "yuv420p", str(DIR / "qr-video.webm")], check=True)
print("PDF y video listos")
