// Overlay de QR Rápido: página de la extensión dentro de un iframe que cubre la página.
// Muestra la captura congelada, deja recortar, lee el QR con jsQR y muestra el resultado. Nada sale del equipo.

import { decodificarQR } from './lib/decodificar.js';
import { calcularRecorte } from './lib/escala.js';
import { analizarContenido } from './lib/riesgo.js';
import { imagenDesdeArchivo, recortarImagen } from './ui/imagen.js';
import { crearSelector } from './ui/recorte.js';
import { mostrarAviso, mostrarResultado, quitarPanel } from './ui/resultado.js';

const capa = document.getElementById('capa');
const ayuda = document.getElementById('ayuda');
const raiz = document.getElementById('raiz');

const AVISO_NO_IMAGEN =
  'Lo que pegaste o arrastraste no es una imagen. Haz clic derecho en la imagen → «Leer QR de esta imagen», o cópiala y pégala aquí con Ctrl+V.';

let selector = null;
let bitmapListo = null; // promesa del ImageBitmap de la captura

const cerrar = () => chrome.runtime.sendMessage({ tipo: 'cerrar' });
const medir = (datos) => chrome.runtime.sendMessage({ tipo: 'medicion', datos });

async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return;
  } catch {
    // Sin permiso del portapapeles en este marco: el método antiguo funciona tras un clic.
  }
  const area = document.createElement('textarea');
  area.value = texto;
  area.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
  document.body.append(area);
  area.select();
  document.execCommand('copy');
  area.remove();
}

const acciones = {
  copiar: copiarTexto,
  abrir: (url) => {
    window.open(url, '_blank', 'noopener');
    cerrar();
  },
  otraVez: () => {
    quitarPanel(raiz);
    empezarRecorte();
  },
  cerrar,
};

function quitarSelector() {
  selector?.destruir();
  selector = null;
  ayuda.hidden = true;
}

function empezarRecorte() {
  quitarSelector();
  ayuda.hidden = false;
  selector = crearSelector(capa, leerRecorte, cerrar);
}

function mostrarLectura(pixeles, inicio) {
  const lectura = decodificarQR(pixeles, globalThis.jsQR);
  quitarSelector();
  mostrarResultado(raiz, lectura ? analizarContenido(lectura.texto) : null, acciones);
  requestAnimationFrame(() => medir({ resultadoMs: Math.round(performance.now() - inicio) }));
}

async function leerRecorte(rectCss) {
  const inicio = performance.now();
  const bitmap = await bitmapListo;
  const rect = calcularRecorte(rectCss, { ancho: innerWidth, alto: innerHeight }, { ancho: bitmap.width, alto: bitmap.height });
  if (!rect) return;
  mostrarLectura(recortarImagen(bitmap, rect), inicio);
}

async function leerArchivo(archivo) {
  const inicio = performance.now();
  mostrarLectura(await imagenDesdeArchivo(archivo), inicio);
}

function avisar(texto) {
  quitarSelector();
  mostrarAviso(raiz, texto, acciones);
}

function imagenDe(transferencia) {
  return [...(transferencia?.files ?? [])].find((f) => f.type.startsWith('image/'));
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') cerrar();
});
document.addEventListener('paste', (e) => {
  e.preventDefault();
  const archivo = imagenDe(e.clipboardData);
  if (archivo) leerArchivo(archivo);
  else avisar(AVISO_NO_IMAGEN);
});
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  e.preventDefault();
  const archivo = imagenDe(e.dataTransfer);
  if (archivo) leerArchivo(archivo);
  else avisar(AVISO_NO_IMAGEN);
});

const datos = await chrome.runtime.sendMessage({ tipo: 'overlay-listo' });
if (!datos?.captura) {
  // Sin captura no se cierra nada: una copia montada por otra página no debe poder cerrar el overlay de verdad.
  raiz.textContent = 'No hay captura. Pulsa otra vez el botón de QR Rápido.';
} else {
  // La imagen se crea ya con su captura: nunca hay un <img> vacío en la página.
  const imagen = document.createElement('img');
  imagen.id = 'captura';
  imagen.alt = '';
  imagen.src = datos.captura;
  await imagen.decode();
  document.body.prepend(imagen);
  imagen.classList.add('lista');
  bitmapListo = createImageBitmap(imagen);
  requestAnimationFrame(() => medir({ arranqueMs: Date.now() - datos.t0 }));

  if (datos.rectInicial) leerRecorte(datos.rectInicial);
  else if (datos.aviso) avisar(datos.aviso);
  else empezarRecorte();
}
