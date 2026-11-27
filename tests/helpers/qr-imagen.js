// Pinta un QR como imagen RGBA {data, width, height} sin canvas, para probar la decodificación en Node.
import QRCode from 'qrcode';

export function imagenQR(texto, { modulo = 8, margen = 4, invertido = false, frente = 0, fondo = 255, tapar = 0 } = {}) {
  const { modules } = QRCode.create(texto, { errorCorrectionLevel: 'M' });
  const lado = (modules.size + margen * 2) * modulo;
  const data = new Uint8ClampedArray(lado * lado * 4);
  const [oscuro, claro] = invertido ? [fondo, frente] : [frente, fondo];
  const inicioTapado = lado * (1 - tapar);

  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const fila = Math.floor(y / modulo) - margen;
      const col = Math.floor(x / modulo) - margen;
      const dentro = fila >= 0 && col >= 0 && fila < modules.size && col < modules.size;
      const tapado = tapar > 0 && x >= inicioTapado && y >= inicioTapado;
      const v = dentro && !tapado && modules.get(fila, col) ? oscuro : claro;
      const i = (y * lado + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  return { data, width: lado, height: lado };
}
