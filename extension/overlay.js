// Overlay de QR Rápido (página de la extensión dentro de un iframe que cubre la página).
// Muestra la captura congelada; la Tarea 5 añade el recorte, la lectura y el panel.

const imagen = document.getElementById('captura');

function cerrar() {
  chrome.runtime.sendMessage({ tipo: 'cerrar' });
}

document.addEventListener('keydown', (evento) => {
  if (evento.key === 'Escape') cerrar();
});

const datos = await chrome.runtime.sendMessage({ tipo: 'overlay-listo' });
if (!datos?.captura) {
  cerrar();
} else {
  imagen.src = datos.captura;
  await imagen.decode();
  imagen.classList.add('lista');
  requestAnimationFrame(() => {
    chrome.runtime.sendMessage({ tipo: 'medicion', datos: { arranqueMs: Date.now() - datos.t0 } });
  });
}
