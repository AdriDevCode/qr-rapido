// Pestaña de respaldo de QR Rápido: para PDF, páginas internas y archivos locales, donde no se puede dibujar encima.
// Muestra la captura (si la hay) para recortar, o una zona para pegar o arrastrar una imagen.

import { decodificarQR } from './lib/decodificar.js';
import { calcularRecorte } from './lib/escala.js';
import { analizarContenido } from './lib/riesgo.js';
import { claveSesion } from './lib/sesion.js';
import { imagenDesdeArchivo, recortarImagen } from './ui/imagen.js';
import { copiarTexto } from './ui/portapapeles.js';
import { crearSelector } from './ui/recorte.js';
import { AVISO_IMAGEN_ROTA, mostrarAviso, mostrarResultado, quitarPanel } from './ui/resultado.js';

const EXPLICACIONES = {
  'no-inyectable':
    'En esta página no se puede dibujar encima (por ejemplo, un PDF, un video a pantalla completa o una ventana emergente), así que la captura se abrió aquí. Arrastra un recuadro sobre el código QR.',
  'sin-captura':
    'Chrome no deja capturar esta página: sus páginas internas y la tienda están protegidas. Haz una captura con Win+Shift+S y pégala aquí con Ctrl+V, o arrastra aquí una imagen.',
  grande:
    'La pantalla es demasiado grande para guardarla en la memoria de la extensión, ni siquiera comprimida. Haz una captura con Win+Shift+S y pégala aquí con Ctrl+V, o reduce un poco la ventana y vuelve a intentarlo.',
  archivos:
    'Para leer códigos QR de archivos abiertos desde tu disco (como un PDF), activa «Permitir el acceso a URLs de archivo» en los ajustes de QR Rápido. Solo hace falta una vez. Mientras tanto, puedes pegar aquí una captura con Ctrl+V.',
};
const AVISO_NO_IMAGEN =
  'Lo que pegaste o arrastraste no es una imagen. Haz clic derecho en la imagen → «Copiar imagen» y pégala aquí con Ctrl+V.';

const zona = document.getElementById('zona');
const raiz = document.getElementById('raiz');
const parametros = new URLSearchParams(location.search);
const motivo = parametros.get('motivo');
const tabId = Number(parametros.get('tab'));

let selector = null;
let bitmap = null;
let imagen = null;
let capa = null;

const acciones = {
  copiar: copiarTexto,
  abrir: (url) => window.open(url, '_blank', 'noopener'),
  otraVez: () => volver(),
  cerrar: () => volver(),
};

function volver() {
  quitarPanel(raiz);
  if (bitmap) empezarRecorte();
}

function mostrarLectura(pixeles) {
  const lectura = decodificarQR(pixeles, globalThis.jsQR);
  selector?.destruir();
  selector = null;
  mostrarResultado(raiz, lectura ? analizarContenido(lectura.texto) : null, acciones);
}

// El recuadro llega en píxeles de la ventana; se pasa a la imagen tal como se ve (puede estar reducida).
function leerRecorte(rectVentana) {
  const caja = imagen.getBoundingClientRect();
  const rectImagen = { x: rectVentana.x - caja.left, y: rectVentana.y - caja.top, ancho: rectVentana.ancho, alto: rectVentana.alto };
  const rect = calcularRecorte(rectImagen, { ancho: caja.width, alto: caja.height }, { ancho: bitmap.width, alto: bitmap.height });
  if (rect) mostrarLectura(recortarImagen(bitmap, rect));
}

function empezarRecorte() {
  selector?.destruir();
  selector = crearSelector(capa, leerRecorte, () => {});
}

async function leerArchivo(archivo) {
  let pixeles;
  try {
    pixeles = await imagenDesdeArchivo(archivo);
  } catch {
    return mostrarAviso(raiz, AVISO_IMAGEN_ROTA, acciones); // HEIC, SVG o un archivo dañado
  }
  mostrarLectura(pixeles);
}

async function mostrarCaptura(captura) {
  imagen = document.createElement('img');
  imagen.id = 'captura';
  imagen.alt = 'Captura de la página';
  imagen.src = captura;
  await imagen.decode();
  bitmap = await createImageBitmap(imagen);
  const lienzo = document.createElement('div');
  lienzo.className = 'lienzo';
  capa = document.createElement('div');
  capa.id = 'capa';
  lienzo.append(imagen, capa);
  zona.append(lienzo);
  imagen.classList.add('lista');
  empezarRecorte();
}

function mostrarZonaPegar() {
  const pegar = document.createElement('div');
  pegar.id = 'pegar';
  pegar.textContent = 'Pega una imagen con Ctrl+V o arrástrala aquí';
  zona.append(pegar);
  document.addEventListener('dragenter', () => pegar.classList.add('encima'));
  document.addEventListener('dragleave', () => pegar.classList.remove('encima'));
}

const imagenDe = (transferencia) => [...(transferencia?.files ?? [])].find((f) => f.type.startsWith('image/'));

document.addEventListener('paste', (e) => {
  e.preventDefault();
  const archivo = imagenDe(e.clipboardData);
  if (archivo) leerArchivo(archivo);
  else mostrarAviso(raiz, AVISO_NO_IMAGEN, acciones);
});
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  e.preventDefault();
  document.getElementById('pegar')?.classList.remove('encima');
  const archivo = imagenDe(e.dataTransfer);
  if (archivo) leerArchivo(archivo);
  else mostrarAviso(raiz, AVISO_NO_IMAGEN, acciones);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') volver();
});

document.body.dataset.motivo = motivo ?? '';
document.getElementById('explicacion').textContent = EXPLICACIONES[motivo] ?? EXPLICACIONES['sin-captura'];
if (motivo === 'archivos') {
  document.getElementById('acciones-permiso').hidden = false;
  document.getElementById('permitir').addEventListener('click', () => {
    chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
  });
}

// La captura pasa de storage.session a la memoria de esta pestaña y se borra de allí en el acto.
let captura = null;
if (Number.isInteger(tabId)) {
  const clave = claveSesion(tabId);
  captura = (await chrome.storage.session.get(clave))[clave]?.captura ?? null;
  await chrome.storage.session.remove(clave);
}
if (captura) await mostrarCaptura(captura);
else mostrarZonaPegar();
