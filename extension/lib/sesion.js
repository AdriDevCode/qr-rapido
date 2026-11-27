// Guardar la captura en storage.session (en memoria). Si una pantalla grande en PNG supera el tope, se repite en JPEG.

export const claveSesion = (tabId) => `qr:${tabId}`;

export async function guardarCapturaConRespaldo({ capturar, guardar }) {
  let captura;
  try {
    captura = await capturar('png');
  } catch {
    await guardar(null);
    return { formato: null };
  }
  try {
    await guardar(captura);
    return { formato: 'png' };
  } catch (error) {
    if (!/quota/i.test(String(error?.message ?? error))) throw error;
  }
  await guardar(await capturar('jpeg'));
  return { formato: 'jpeg' };
}

// Chrome permite unas 2 capturas por segundo; abrir, cerrar y volver a abrir rápido supera el límite.
// Se espera una vez y se reintenta (lo mismo que hace la extensión anterior).
const ESPERA_LIMITE = 650;

export function capturarConReintento(capturar, esperar) {
  return async (formato) => {
    try {
      return await capturar(formato);
    } catch (error) {
      if (!/MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND/.test(String(error?.message ?? error))) throw error;
      await esperar(ESPERA_LIMITE);
      return capturar(formato);
    }
  };
}
