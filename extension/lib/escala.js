// Pasa un recuadro dibujado en píxeles CSS de la ventana a píxeles de la captura.
// La escala se mide (captura / ventana), así cubre pantallas HiDPI y el zoom del navegador. Cada eje usa la suya:
// si la captura no tiene la forma de la ventana (se capturó a pantalla completa, o la ventana cambió de tamaño),
// se muestra estirada y el recuadro debe caer donde se ve.

const MINIMO = 8; // píxeles de captura: menos que esto es un clic, no un recorte

export function calcularRecorte(rectCss, ventanaCss, captura) {
  const escalaX = captura.ancho / ventanaCss.ancho;
  const escalaY = captura.alto / ventanaCss.alto;
  const x0 = Math.min(rectCss.x, rectCss.x + rectCss.ancho);
  const y0 = Math.min(rectCss.y, rectCss.y + rectCss.alto);
  const x1 = Math.max(rectCss.x, rectCss.x + rectCss.ancho);
  const y1 = Math.max(rectCss.y, rectCss.y + rectCss.alto);

  const limitar = (v, escala, max) => Math.min(Math.max(Math.round(v * escala), 0), max);
  const izq = limitar(x0, escalaX, captura.ancho);
  const arr = limitar(y0, escalaY, captura.alto);
  const der = limitar(x1, escalaX, captura.ancho);
  const aba = limitar(y1, escalaY, captura.alto);

  if (der - izq < MINIMO || aba - arr < MINIMO) return null;
  return { x: izq, y: arr, ancho: der - izq, alto: aba - arr };
}
