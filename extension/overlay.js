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
  // Sin captura no se cierra nada: una copia montada por otra página no debe poder cerrar el overlay de verdad.
  document.getElementById('raiz').textContent = 'No hay captura. Pulsa otra vez el botón de QR Rápido.';
} else {
  imagen.src = datos.captura;
  await imagen.decode();
  imagen.classList.add('lista');
  requestAnimationFrame(() => {
    chrome.runtime.sendMessage({ tipo: 'medicion', datos: { arranqueMs: Date.now() - datos.t0 } });
  });
}
