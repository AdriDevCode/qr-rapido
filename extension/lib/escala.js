// Pasa un recuadro dibujado en píxeles CSS de la ventana a píxeles de la captura.
// La escala se mide (ancho de la captura / ancho de la ventana), así cubre pantallas HiDPI y el zoom del navegador.

const MINIMO = 8; // píxeles de captura: menos que esto es un clic, no un recorte

export function calcularRecorte(rectCss, ventanaCss, captura) {
  const escala = captura.ancho / ventanaCss.ancho;
  const x0 = Math.min(rectCss.x, rectCss.x + rectCss.ancho);
  const y0 = Math.min(rectCss.y, rectCss.y + rectCss.alto);
  const x1 = Math.max(rectCss.x, rectCss.x + rectCss.ancho);
  const y1 = Math.max(rectCss.y, rectCss.y + rectCss.alto);

  const limitar = (v, max) => Math.min(Math.max(Math.round(v * escala), 0), max);
  const izq = limitar(x0, captura.ancho);
  const arr = limitar(y0, captura.alto);
  const der = limitar(x1, captura.ancho);
  const aba = limitar(y1, captura.alto);

  if (der - izq < MINIMO || aba - arr < MINIMO) return null;
  return { x: izq, y: arr, ancho: der - izq, alto: aba - arr };
}
