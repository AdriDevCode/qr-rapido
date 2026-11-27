"""Ícono de QR Rápido: cuadrado redondeado azul oscuro con los tres cuadros de esquina de un QR."""
from pathlib import Path
from PIL import Image, ImageDraw

DESTINO = Path(__file__).resolve().parents[1] / "extension" / "icons"
LADO = 512
AZUL, BLANCO = (30, 58, 138, 255), (255, 255, 255, 255)

img = Image.new("RGBA", (LADO, LADO), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([0, 0, LADO - 1, LADO - 1], radius=110, fill=AZUL)

def cuadro_esquina(x, y, t):
    d.rectangle([x, y, x + t, y + t], fill=BLANCO)
    m = t // 7
    d.rectangle([x + m, y + m, x + t - m, y + t - m], fill=AZUL)
    d.rectangle([x + 2 * m, y + 2 * m, x + t - 2 * m, y + t - 2 * m], fill=BLANCO)

t, borde = 168, 76
cuadro_esquina(borde, borde, t)
cuadro_esquina(LADO - borde - t, borde, t)
cuadro_esquina(borde, LADO - borde - t, t)
# un cuadradito abajo a la derecha, para que se lea como QR
d.rectangle([LADO - borde - 96, LADO - borde - 96, LADO - borde, LADO - borde], fill=BLANCO)

for tam in (16, 48, 128):
    img.resize((tam, tam), Image.LANCZOS).save(DESTINO / f"icon{tam}.png")
print("íconos listos")
