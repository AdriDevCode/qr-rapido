// QR Rápido — service worker.
// Captura la pestaña ANTES de dibujar nada, guarda la captura en storage.session (en memoria) y pone el overlay.
// Si el overlay no confirma en 500 ms, se usa la pestaña de respaldo.

import { esDeLaExtension, medicionValida } from './lib/mensajes.js';
import { capturarConReintento, claveSesion, guardarCapturaConRespaldo } from './lib/sesion.js';

const ESPERA_CONFIRMACION = 500;
const confirmaciones = new Map(); // tabId → resolver de la espera
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

function capturarPestana(windowId, formato) {
  const opciones = formato === 'jpeg' ? { format: 'jpeg', quality: 92 } : { format: 'png' };
  return chrome.tabs.captureVisibleTab(windowId, opciones);
}

async function anotarMedicion(datos) {
  const { mediciones = {} } = await chrome.storage.session.get('mediciones');
  await chrome.storage.session.set({ mediciones: { ...mediciones, ...datos } });
}

async function abrirRespaldo(tab, motivo) {
  await chrome.storage.session.set({ ultimoRespaldo: motivo });
  console.warn('[QR Rápido] respaldo', motivo);
}

function esperarConfirmacion(tabId) {
  return new Promise((resolver) => {
    const reloj = setTimeout(() => {
      confirmaciones.delete(tabId);
      resolver(false);
    }, ESPERA_CONFIRMACION);
    confirmaciones.set(tabId, () => {
      clearTimeout(reloj);
      confirmaciones.delete(tabId);
      resolver(true);
    });
  });
}

async function cerrarOverlay(tabId) {
  await chrome.tabs.sendMessage(tabId, { tipo: 'quitar-overlay' }).catch(() => {});
  await chrome.storage.session.remove(claveSesion(tabId));
}

async function iniciarEscaneo(tab, { rectInicial = null, aviso = null } = {}) {
  const t0 = Date.now();
  const clave = claveSesion(tab.id);

  // Segundo pulso con el overlay abierto: se cierra.
  const previo = (await chrome.storage.session.get(clave))[clave];
  if (previo?.confirmado) {
    await cerrarOverlay(tab.id);
    return;
  }

  const { formato } = await guardarCapturaConRespaldo({
    capturar: capturarConReintento((f) => capturarPestana(tab.windowId, f), dormir),
    guardar: (captura) => chrome.storage.session.set({ [clave]: { captura, rectInicial, aviso, t0, confirmado: false } }),
  });
  if (!formato) return abrirRespaldo(tab, 'sin-captura');

  const confirmado = esperarConfirmacion(tab.id);
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['inject.js'] });
  } catch {
    confirmaciones.get(tab.id)?.();
    return abrirRespaldo(tab, 'no-inyectable');
  }
  if (!(await confirmado)) return abrirRespaldo(tab, 'no-inyectable');
}

// La captura se entrega UNA vez, solo mientras se espera la confirmación de un escaneo que acaba de empezar,
// y se borra de storage.session en el mismo momento: después vive solo en la memoria del overlay.
async function responderOverlayListo(tabId) {
  const confirmar = confirmaciones.get(tabId);
  if (!confirmar) return null;
  const clave = claveSesion(tabId);
  const datos = (await chrome.storage.session.get(clave))[clave];
  if (!datos?.captura) return null;
  await chrome.storage.session.set({ [clave]: { confirmado: true, t0: datos.t0 } });
  confirmar();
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

chrome.action.onClicked.addListener((tab) => iniciarEscaneo(tab));

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(claveSesion(tabId)));

// Gancho para las pruebas en el navegador (Playwright no puede pulsar el botón de la barra).
self.qrRapido = { iniciarEscaneo };
