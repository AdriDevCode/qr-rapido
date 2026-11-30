// Guardar la captura en storage.session (en memoria). Si una pantalla grande en PNG supera el tope, se repite en JPEG.

export const claveSesion = (tabId) => `qr:${tabId}`;

const esCuota = (error) => /quota/i.test(String(error?.message ?? error));

// Devuelve el formato guardado, o null con el motivo: 'sin-captura' (Chrome no dejó capturar) o 'grande' (la
// captura no cupo en la memoria de sesión ni en JPEG). Con null se abre la pestaña de respaldo, que lo explica.
export async function guardarCapturaConRespaldo({ capturar, guardar }) {
  let captura;
  try {
    captura = await capturar('png');
  } catch {
    await guardar(null);
    return { formato: null, motivo: 'sin-captura' };
  }
  try {
    await guardar(captura);
    return { formato: 'png' };
  } catch (error) {
    if (!esCuota(error)) throw error;
  }
  try {
    await guardar(await capturar('jpeg'));
    return { formato: 'jpeg' };
  } catch (error) {
    if (!esCuota(error)) throw error;
  }
  await guardar(null);
  return { formato: null, motivo: 'grande' };
}

// Chrome permite unas 2 capturas por segundo; abrir, cerrar y volver a abrir rápido supera el límite.
// Medido en Chromium: tras 2 capturas rechaza hasta 1 s después de la primera. En pruebas, a veces seguía
// rechazando tras esperar ese segundo (no se pudo reproducir midiendo), así que se reintenta hasta 3 veces.
const ESPERA_LIMITE = 1000;
// «image readback failed»: Chromium no pudo copiar la imagen de la pantalla en ese instante. Pasa solo y suelto.
const ESPERA_PASAJERO = 150;
const REINTENTOS = 3;
const mensaje = (error) => String(error?.message ?? error);
const esperaPara = (error) =>
  /MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND/.test(mensaje(error)) ? ESPERA_LIMITE
    : /image readback failed/i.test(mensaje(error)) ? ESPERA_PASAJERO
      : null;

export function capturarConReintento(capturar, esperar) {
  return async (formato) => {
    for (let intento = 0; ; intento++) {
      try {
        return await capturar(formato);
      } catch (error) {
        const espera = esperaPara(error);
        if (espera === null || intento === REINTENTOS) throw error;
        await esperar(espera);
      }
    }
  };
}

// Chrome no deja capturar ni dibujar en archivos abiertos desde el disco (file://) sin el interruptor
// «Permitir el acceso a URLs de archivo» de la extensión.
export const necesitaPermisoArchivos = (url, permitido) => typeof url === 'string' && url.startsWith('file:') && !permitido;
