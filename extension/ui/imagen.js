// Píxeles para jsQR a partir de la captura, de un recorte o de un archivo pegado/arrastrado.

export function recortarImagen(fuente, rect) {
  const lienzo = new OffscreenCanvas(rect.ancho, rect.alto);
  const ctx = lienzo.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(fuente, rect.x, rect.y, rect.ancho, rect.alto, 0, 0, rect.ancho, rect.alto);
  const { data, width, height } = ctx.getImageData(0, 0, rect.ancho, rect.alto);
  return { data, width, height };
}

export async function imagenDesdeDataUrl(dataUrl) {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const bitmap = await createImageBitmap(img);
  return { bitmap, ancho: bitmap.width, alto: bitmap.height };
}

export async function imagenDesdeArchivo(archivo) {
  const bitmap = await createImageBitmap(archivo);
  try {
    return recortarImagen(bitmap, { x: 0, y: 0, ancho: bitmap.width, alto: bitmap.height });
  } finally {
    bitmap.close();
  }
}
