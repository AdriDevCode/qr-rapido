// Banco: el mismo recorte, leído por QR Rápido (jsQR, nuestra configuración) y por ZXing (zxing-wasm de npm, en WASM,
// con sus intentos extra encendidos: tryHarder, tryRotate, tryInvert y tryDownscale).
// Cada caso se mide REPETICIONES veces con cada lector; se anota la mediana y si leyó el texto esperado.

import { decodificarQR } from '../extension/lib/decodificar.js';

const REPETICIONES = 20;
const URL_PRUEBA = 'https://www.universidad.example/';
const DENSO = 'BEGIN:VCARD\nNOTE:' + 'x'.repeat(1000) + '\nEND:VCARD';
const BORDE = 40; // blanco alrededor, como en un recorte de pantalla

async function cargar(ruta) {
  const img = new Image();
  img.src = ruta;
  await img.decode();
  return img;
}

// Dibuja la imagen del QR a `lado` píxeles sobre fondo blanco, con una transformación opcional.
function lienzo(img, lado, { transformar, filtro, recorte } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = lado + BORDE * 2;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingEnabled = true;
  if (filtro) ctx.filter = filtro;
  ctx.save();
  if (transformar) transformar(ctx, c.width);
  const [sx, sy, sw, sh] = recorte ?? [0, 0, img.naturalWidth, img.naturalHeight];
  ctx.drawImage(img, sx, sy, sw, sh, BORDE, BORDE, lado, lado);
  ctx.restore();
  return ctx;
}

function pixeles(ctx, cambiar) {
  const datos = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  if (cambiar) {
    for (let i = 0; i < datos.data.length; i += 4) {
      const v = cambiar(datos.data[i]);
      datos.data[i] = datos.data[i + 1] = datos.data[i + 2] = v;
    }
  }
  return datos;
}

function casos(normal, denso) {
  const girar = (grados) => (ctx, ancho) => {
    ctx.translate(ancho / 2, ancho / 2);
    ctx.rotate((grados * Math.PI) / 180);
    ctx.translate(-ancho / 2, -ancho / 2);
  };
  // qr-normal.png: 300 px con 4 módulos de margen de 33 → el margen mide 36 px.
  const margen = Math.round((4 * 300) / 33);
  return [
    { grupo: 'normal', nombre: 'QR de 300 px', esperado: URL_PRUEBA, img: pixeles(lienzo(normal, 300)) },
    { grupo: 'normal', nombre: 'QR de 600 px', esperado: URL_PRUEBA, img: pixeles(lienzo(normal, 600)) },
    { grupo: 'normal', nombre: 'QR de 1200 px', esperado: URL_PRUEBA, img: pixeles(lienzo(normal, 1200)) },
    { grupo: 'normal', nombre: 'Módulo de 3 px (99 px)', esperado: URL_PRUEBA, img: pixeles(lienzo(normal, 99)) },
    { grupo: 'difícil', nombre: 'Invertido', esperado: URL_PRUEBA, img: pixeles(lienzo(normal, 300), (v) => 255 - v) },
    { grupo: 'difícil', nombre: 'Gris 150 sobre 200', esperado: URL_PRUEBA,
      img: pixeles(lienzo(normal, 300), (v) => (v < 128 ? 150 : 200)) },
    { grupo: 'difícil', nombre: 'Girado 15°', esperado: URL_PRUEBA, img: pixeles(lienzo(normal, 300, { transformar: girar(15) })) },
    { grupo: 'difícil', nombre: 'Desenfoque de 1 px', esperado: URL_PRUEBA, img: pixeles(lienzo(normal, 300, { filtro: 'blur(1px)' })) },
    { grupo: 'difícil', nombre: '10 % tapado', esperado: URL_PRUEBA, img: (() => {
      const ctx = lienzo(normal, 300);
      const lado = Math.round(300 * Math.sqrt(0.1));
      ctx.fillStyle = '#fff';
      ctx.fillRect(BORDE + 300 - margen - lado, BORDE + 300 - margen - lado, lado, lado);
      return pixeles(ctx);
    })() },
    { grupo: 'difícil', nombre: 'Sin margen blanco', esperado: URL_PRUEBA,
      img: (() => { // solo los módulos, sin zona tranquila ni el borde blanco del recorte
        const ctx = lienzo(normal, 300, { recorte: [margen, margen, 300 - 2 * margen, 300 - 2 * margen] });
        return ctx.getImageData(BORDE, BORDE, 300, 300);
      })() },
    { grupo: 'difícil', nombre: 'Módulo de 1,5 px (50 px)', esperado: URL_PRUEBA, img: pixeles(lienzo(normal, 50)) },
    { grupo: 'difícil', nombre: 'Sesgado (inclinación)', esperado: URL_PRUEBA,
      img: pixeles(lienzo(normal, 300, { transformar: (ctx) => ctx.transform(1, 0.12, -0.08, 1, 20, -10) })) },
    { grupo: 'difícil', nombre: 'Denso: 1000 caracteres a 450 px', esperado: DENSO, img: pixeles(lienzo(denso, 450)) },
  ];
}

function mediana(valores) {
  const v = [...valores].sort((a, b) => a - b);
  return v[Math.floor(v.length / 2)];
}

function medir(leer, img, esperado) {
  const tiempos = [];
  let leyo = false;
  for (let i = 0; i < REPETICIONES; i++) {
    const t = performance.now();
    const texto = leer(img);
    tiempos.push(performance.now() - t);
    if (i === 0) leyo = texto === esperado;
  }
  return { ms: Math.round(mediana(tiempos) * 10) / 10, leyo };
}

async function medirAsync(leer, img, esperado) {
  const tiempos = [];
  let leyo = false;
  for (let i = 0; i < REPETICIONES; i++) {
    const t = performance.now();
    const texto = await leer(img);
    tiempos.push(performance.now() - t);
    if (i === 0) leyo = texto === esperado;
  }
  return { ms: Math.round(mediana(tiempos) * 10) / 10, leyo };
}

window.correrBanco = async () => {
  const [normal, denso] = await Promise.all([cargar('../tests/e2e/fixtures/qr-normal.png'), cargar('../tests/e2e/fixtures/qr-denso.png')]);

  // El .wasm se sirve desde node_modules; sin esto, zxing-wasm lo pediría a un CDN.
  const wasm = new URL('../node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', location.href).href;
  const t = performance.now();
  await globalThis.ZXingWASM.prepareZXingModule({
    overrides: { locateFile: (ruta, prefijo) => (ruta.endsWith('.wasm') ? wasm : prefijo + ruta) },
    fireImmediately: true,
  });
  const arranqueZXing = Math.round(performance.now() - t);

  const opcionesZXing = { formats: ['QRCode'], tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true };
  const leerNuestro = (img) => decodificarQR(img, globalThis.jsQR)?.texto ?? null;
  const leerZXing = async (img) => (await globalThis.ZXingWASM.readBarcodes(img, opcionesZXing)).find((r) => r.isValid)?.text ?? null;

  const filas = [];
  for (const caso of casos(normal, denso)) {
    const nuestro = medir(leerNuestro, caso.img, caso.esperado);
    const zxing = await medirAsync(leerZXing, caso.img, caso.esperado);
    filas.push({ grupo: caso.grupo, nombre: caso.nombre, nuestro, zxing });
  }
  document.getElementById('estado').textContent = 'Listo';
  return { arranqueZXing, repeticiones: REPETICIONES, filas };
};
