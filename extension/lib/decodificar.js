// Lee un QR de una imagen RGBA {data, width, height} con jsQR, en hasta tres intentos baratos.
// Sin canvas: corre igual en Node (pruebas) que en las páginas de la extensión.

const LADO_PEQUENO = 200; // por debajo, se amplía ×2: jsQR falla con QR diminutos
const LADO_MAXIMO = 1500; // por encima, se reduce: jsQR es lento con imágenes enormes

export function escalarImagen(imagen, factor) {
  const ancho = Math.max(1, Math.round(imagen.width * factor));
  const alto = Math.max(1, Math.round(imagen.height * factor));
  const data = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y++) {
    const yo = Math.min(imagen.height - 1, Math.floor(y / factor));
    for (let x = 0; x < ancho; x++) {
      const xo = Math.min(imagen.width - 1, Math.floor(x / factor));
      const o = (yo * imagen.width + xo) * 4;
      const d = (y * ancho + x) * 4;
      data[d] = imagen.data[o];
      data[d + 1] = imagen.data[o + 1];
      data[d + 2] = imagen.data[o + 2];
      data[d + 3] = imagen.data[o + 3];
    }
  }
  return { data, width: ancho, height: alto };
}

export function estirarContraste(imagen) {
  const n = imagen.width * imagen.height;
  const gris = new Float32Array(n);
  let min = 255;
  let max = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const g = 0.299 * imagen.data[o] + 0.587 * imagen.data[o + 1] + 0.114 * imagen.data[o + 2];
    gris[i] = g;
    if (g < min) min = g;
    if (g > max) max = g;
  }
  const rango = max - min || 1;
  const data = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const v = ((gris[i] - min) / rango) * 255;
    const o = i * 4;
    data[o] = data[o + 1] = data[o + 2] = v;
    data[o + 3] = 255;
  }
  return { data, width: imagen.width, height: imagen.height };
}

// jsQR 1.4.0 revienta con inversionAttempts: 'onlyInvert' (no prepara la imagen invertida), así que se invierte aquí.
function invertirImagen(imagen) {
  const data = new Uint8ClampedArray(imagen.data.length);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255 - imagen.data[i];
    data[i + 1] = 255 - imagen.data[i + 1];
    data[i + 2] = 255 - imagen.data[i + 2];
    data[i + 3] = imagen.data[i + 3];
  }
  return { data, width: imagen.width, height: imagen.height };
}

function leer(jsQR, imagen, inversionAttempts) {
  const r = jsQR(imagen.data, imagen.width, imagen.height, { inversionAttempts });
  return r && r.data ? r.data : null;
}

export function decodificarQR(imagen, jsQR) {
  const lado = Math.max(imagen.width, imagen.height);
  const base =
    lado < LADO_PEQUENO ? escalarImagen(imagen, 2) : lado > LADO_MAXIMO ? escalarImagen(imagen, LADO_MAXIMO / lado) : imagen;

  let texto = leer(jsQR, base, 'dontInvert');
  if (texto) return { texto, intento: 1 };
  texto = leer(jsQR, invertirImagen(base), 'dontInvert');
  if (texto) return { texto, intento: 2 };

  const factor = Math.min(3, LADO_MAXIMO / lado);
  texto = leer(jsQR, estirarContraste(escalarImagen(imagen, factor)), 'attemptBoth');
  return texto ? { texto, intento: 3 } : null;
}
