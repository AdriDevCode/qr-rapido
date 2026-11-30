// Script mínimo que se inyecta en la página al pulsar el botón: solo pone (o quita) el marco del overlay.
// El overlay es una página de la extensión dentro de un iframe: la página no puede leer su contenido.
// Devuelve 'no-montado' si el overlay no se vería bien: algo queda siempre encima (pantalla completa, ventana
// modal) o hay zoom con dos dedos del touchpad (el overlay se ampliaría otra vez). Entonces el service worker abre
// la pestaña de respaldo, que muestra justo lo que hay en pantalla.
(() => {
  const SELECTOR = 'iframe[data-qr-rapido]';

  const existente = document.querySelector(SELECTOR);
  if (existente) {
    existente.remove();
    chrome.runtime.sendMessage({ tipo: 'cerrar' });
    return 'cerrado';
  }
  const zoomTouchpad = Math.abs((globalThis.visualViewport?.scale ?? 1) - 1) > 0.01;
  if (document.fullscreenElement || document.querySelector(':modal') || zoomTouchpad) return 'no-montado';

  const marco = document.createElement('iframe');
  marco.setAttribute('data-qr-rapido', '');
  marco.setAttribute('allow', 'clipboard-write'); // pegar va por el evento paste: leer el portapapeles no hace falta
  marco.setAttribute('title', 'QR Rápido');
  // En línea y con !important: gana a cualquier hoja de estilo de la página. Primero se borra todo (all: initial)
  // para que la página no pueda recortarlo, enmascararlo, girarlo ni encogerlo; después va lo propio.
  marco.style.setProperty('all', 'initial', 'important');
  const estilo = {
    position: 'fixed', inset: '0', top: '0', left: '0', width: '100vw', height: '100vh', 'max-width': 'none',
    'max-height': 'none', border: '0', margin: '0', padding: '0', 'z-index': '2147483647', display: 'block',
    visibility: 'visible', opacity: '1', background: 'transparent', 'color-scheme': 'normal', transform: 'none',
    filter: 'none', 'pointer-events': 'auto', 'clip-path': 'none', mask: 'none', scale: 'none', rotate: 'none',
    translate: 'none', zoom: '1', 'min-width': '0', 'min-height': '0', contain: 'none', outline: 'none',
    'box-sizing': 'border-box',
  };
  for (const [propiedad, valor] of Object.entries(estilo)) marco.style.setProperty(propiedad, valor, 'important');
  marco.addEventListener('load', () => marco.focus());
  marco.src = chrome.runtime.getURL('overlay.html');
  document.documentElement.appendChild(marco);

  if (!globalThis.__qrRapidoEscucha) {
    globalThis.__qrRapidoEscucha = true;
    chrome.runtime.onMessage.addListener((mensaje, _remitente, responder) => {
      if (mensaje.tipo !== 'quitar-overlay') return;
      const marcos = document.querySelectorAll(SELECTOR);
      marcos.forEach((m) => m.remove());
      responder(marcos.length > 0); // el service worker sabe si de verdad había un overlay
    });
  }
  return 'montado';
})();
