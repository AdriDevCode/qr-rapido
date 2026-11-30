// QR Rápido — service worker.
// Captura la pestaña ANTES de dibujar nada, guarda la captura en storage.session (en memoria) y pone el overlay.
// Si el overlay no confirma en 500 ms, se usa la pestaña de respaldo.

import { esDeLaExtension, medicionValida } from './lib/mensajes.js';
import {
  capturarConReintento,
  claveSesion,
  guardarCapturaConRespaldo,
  necesitaPermisoArchivos,
} from './lib/sesion.js';

const confirmaciones = new Map(); // tabId → resolver de la espera
const enCurso = new Set(); // pestañas con un escaneo abriéndose (un doble clic no abre dos)
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

const esLaActiva = async (tab) => (await chrome.tabs.query({ active: true, windowId: tab.windowId }))[0]?.id === tab.id;

// captureVisibleTab captura lo que esté a la vista en la ventana: antes de cada intento se comprueba que siga
// siendo la pestaña donde se pidió el escaneo (entre reintentos el autor puede cambiar de pestaña).
async function capturarPestana(tab, formato) {
  if (!(await esLaActiva(tab))) throw new Error('La pestaña del escaneo ya no está a la vista.');
  const opciones = formato === 'jpeg' ? { format: 'jpeg', quality: 92 } : { format: 'png' };
  try {
    return await chrome.tabs.captureVisibleTab(tab.windowId, opciones);
  } catch (error) {
    // Se anota el motivo (en memoria de sesión) para poder diagnosticar por qué se abrió el respaldo.
    await chrome.storage.session.set({ ultimoErrorCaptura: String(error?.message ?? error).slice(0, 200) });
    throw error;
  }
}

async function anotarMedicion(datos) {
  const { mediciones = {} } = await chrome.storage.session.get('mediciones');
  await chrome.storage.session.set({ mediciones: { ...mediciones, ...datos } });
}

// Pestaña propia para cuando no se puede dibujar sobre la página: PDF, páginas internas, archivos sin permiso.
async function abrirRespaldo(tab, motivo) {
  await chrome.storage.session.set({ ultimoRespaldo: motivo });
  // Si el overlay llegó a ponerse pero no confirmó a tiempo, se quita: nunca las dos cosas a la vez.
  if (motivo === 'no-inyectable') await chrome.tabs.sendMessage(tab.id, { tipo: 'quitar-overlay' }).catch(() => {});
  const url = chrome.runtime.getURL(`scanner.html?tab=${tab.id}&motivo=${motivo}`);
  await chrome.tabs.create({ url, index: tab.index + 1 });
}

function esperarConfirmacion(tabId) {
  return new Promise((resolver) => {
    const confirmar = () => {
      clearTimeout(reloj);
      if (confirmaciones.get(tabId) === confirmar) confirmaciones.delete(tabId);
      resolver(true);
    };
    const reloj = setTimeout(() => {
      if (confirmaciones.get(tabId) === confirmar) confirmaciones.delete(tabId); // solo lo suyo
      resolver(false);
    }, self.qrRapido.esperaConfirmacionMs);
    confirmaciones.set(tabId, confirmar);
  });
}

async function cerrarOverlay(tabId) {
  await chrome.tabs.sendMessage(tabId, { tipo: 'quitar-overlay' }).catch(() => {});
  await chrome.storage.session.remove(claveSesion(tabId));
}

async function iniciarEscaneo(tab, opciones = {}) {
  if (enCurso.has(tab.id)) return; // doble clic mientras se abre: se ignora el segundo
  enCurso.add(tab.id);
  try {
    await escanear(tab, opciones);
  } finally {
    enCurso.delete(tab.id);
  }
}

async function escanear(tab, { rectInicial = null, aviso = null }) {
  const t0 = Date.now();
  const clave = claveSesion(tab.id);

  // Segundo pulso con el overlay abierto: se cierra. Si ya no estaba (la página navegó), se abre uno nuevo.
  const previo = (await chrome.storage.session.get(clave))[clave];
  if (previo?.confirmado) {
    const quitado = await chrome.tabs.sendMessage(tab.id, { tipo: 'quitar-overlay' }).catch(() => false);
    await chrome.storage.session.remove(clave);
    if (quitado) return;
  }
  if (necesitaPermisoArchivos(tab.url, await chrome.extension.isAllowedFileSchemeAccess())) {
    return abrirRespaldo(tab, 'archivos');
  }

  const { formato, motivo } = await guardarCapturaConRespaldo({
    capturar: capturarConReintento((f) => capturarPestana(tab, f), dormir),
    guardar: (captura) => chrome.storage.session.set({ [clave]: { captura, rectInicial, aviso, t0, confirmado: false } }),
  });
  if (!formato) {
    // Si el autor se fue a otra pestaña, no se hace nada: ni captura ni respaldo.
    if (!(await esLaActiva(tab))) return chrome.storage.session.remove(clave);
    return abrirRespaldo(tab, motivo); // 'sin-captura' o 'grande'
  }

  const confirmado = esperarConfirmacion(tab.id);
  let montaje;
  try {
    [montaje] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['inject.js'] });
  } catch {
    montaje = null;
  }
  if (montaje?.result !== 'montado') {
    confirmaciones.delete(tab.id);
    return abrirRespaldo(tab, 'no-inyectable');
  }
  if (!(await confirmado)) return abrirRespaldo(tab, 'no-inyectable');
}

// La captura se entrega UNA vez, solo mientras se espera la confirmación de un escaneo que acaba de empezar,
// y se borra de storage.session en el mismo momento: después vive solo en la memoria del overlay.
async function responderOverlayListo(tabId) {
  const confirmar = confirmaciones.get(tabId);
  if (!confirmar) return null;
  confirmar(); // antes de cualquier espera: el temporizador ya no puede abrir el respaldo
  const clave = claveSesion(tabId);
  const datos = (await chrome.storage.session.get(clave))[clave];
  if (!datos?.captura) return null;
  await chrome.storage.session.set({ [clave]: { confirmado: true, t0: datos.t0 } });
  return { captura: datos.captura, rectInicial: datos.rectInicial, aviso: datos.aviso, t0: datos.t0 };
}

chrome.runtime.onMessage.addListener((mensaje, remitente, responder) => {
  // Solo esta extensión puede escribirle (no hay externally_connectable); además, siempre desde una pestaña.
  if (remitente.id !== chrome.runtime.id || !Number.isInteger(remitente.tab?.id)) return false;
  const tabId = remitente.tab.id;
  if (mensaje?.tipo === 'cerrar') {
    cerrarOverlay(tabId);
    return false;
  }
  // Lo demás solo desde páginas de la extensión, no desde el script inyectado en la página.
  if (!esDeLaExtension(remitente, chrome.runtime.id)) return false;
  if (mensaje.tipo === 'overlay-listo') {
    responderOverlayListo(tabId).then(responder);
    return true;
  }
  if (mensaje.tipo === 'medicion') {
    const medicion = medicionValida(mensaje.datos);
    if (medicion) anotarMedicion(medicion);
  }
  return false;
});

// --- Clic derecho sobre una imagen ---

const AVISO_RECORTAR = 'No pude ubicar esta imagen en la página: recórtala a mano.';
const AVISO_IFRAME = 'Esta imagen está dentro de un recuadro incrustado en la página y no puedo ubicarla: recórtala a mano.';

// Se ejecuta DENTRO de la página: busca la imagen, la trae a la vista si hace falta y devuelve su recuadro.
// Si la misma imagen aparece varias veces (versión para celular oculta, repetida más abajo), elige una que se
// vea: primero la que ya está a la vista, si no, la primera visible.
async function localizarImagen(srcUrl) {
  const visible = (i) => {
    const r = i.getBoundingClientRect();
    const s = getComputedStyle(i);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && Number(s.opacity) > 0;
  };
  const enVista = (i) => {
    const r = i.getBoundingClientRect();
    return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  };
  const candidatas = [...document.images].filter((i) => (i.currentSrc === srcUrl || i.src === srcUrl) && visible(i));
  const img = candidatas.find(enVista) ?? candidatas[0];
  if (!img) return null;
  let r = img.getBoundingClientRect();
  if (r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth) {
    img.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    await new Promise((listo) => requestAnimationFrame(() => requestAnimationFrame(listo))); // que se vuelva a pintar
    r = img.getBoundingClientRect();
  }
  const x = Math.max(0, r.left);
  const y = Math.max(0, r.top);
  const ancho = Math.min(innerWidth, r.right) - x;
  const alto = Math.min(innerHeight, r.bottom) - y;
  if (ancho < 8 || alto < 8) return null;
  return { rect: { x, y, ancho, alto }, ventana: { ancho: innerWidth, alto: innerHeight } };
}

async function leerImagen(info, tab) {
  // En un iframe de otro sitio, activeTab no deja entrar a buscar la imagen.
  if (info.frameId !== 0) return iniciarEscaneo(tab, { aviso: AVISO_IFRAME });
  let ubicada = null;
  try {
    const [resultado] = await chrome.scripting.executeScript({
      target: { tabId: tab.id, frameIds: [0] },
      func: localizarImagen,
      args: [info.srcUrl],
    });
    ubicada = resultado?.result ?? null;
  } catch {
    ubicada = null; // página donde no se puede entrar (PDF, internas): el respaldo se encarga
  }
  return iniciarEscaneo(tab, ubicada ? { rectInicial: ubicada.rect } : { aviso: AVISO_RECORTAR });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'qr-rapido-imagen', title: 'Leer QR de esta imagen', contexts: ['image'] });
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'qr-rapido-imagen' && tab) leerImagen(info, tab);
});

chrome.action.onClicked.addListener((tab) => iniciarEscaneo(tab));

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(claveSesion(tabId)));
// Al navegar, el overlay de esa pestaña desaparece con la página: se olvida su estado.
chrome.tabs.onUpdated.addListener((tabId, cambio) => {
  if (cambio.status === 'loading' && !enCurso.has(tabId)) chrome.storage.session.remove(claveSesion(tabId));
});

// Gancho para las pruebas en el navegador (Playwright no puede pulsar el botón de la barra).
// esperaConfirmacionMs: 500 ms dice el diseño; las pruebas lo bajan a 0 para simular un overlay que llega tarde.
self.qrRapido = { iniciarEscaneo, leerImagen, esperaConfirmacionMs: 500 };
