// Validación de los mensajes que recibe el service worker.

// Un mensaje vale si viene de esta extensión, desde una de sus páginas (el overlay o la pestaña de respaldo),
// dentro de una pestaña. Los scripts de contenido tienen la URL de la página, no la de la extensión.
export function esDeLaExtension(remitente, idExtension) {
  return (
    remitente?.id === idExtension &&
    typeof remitente.url === 'string' &&
    remitente.url.startsWith('chrome-extension://') &&
    Number.isInteger(remitente.tab?.id)
  );
}

const CLAVES_MEDICION = ['arranqueMs', 'resultadoMs'];
const MAXIMO_MS = 600000;

export function medicionValida(datos) {
  if (!datos || typeof datos !== 'object') return null;
  const valida = {};
  for (const clave of CLAVES_MEDICION) {
    if (!Object.hasOwn(datos, clave)) continue;
    const v = datos[clave];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > MAXIMO_MS) return null;
    valida[clave] = v;
  }
  return Object.keys(valida).length ? valida : null;
}
