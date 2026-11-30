// Recuadro que se dibuja arrastrando el ratón. Clic derecho cancela. Un arrastre de menos de 8 px no cuenta.
// Si el sistema cancela el puntero a mitad de arrastre (Alt+Tab, una notificación), el recuadro se descarta.

const MINIMO_CSS = 8;

export function crearSelector(contenedor, alSoltar, alCancelar) {
  const recuadro = document.createElement('div');
  recuadro.className = 'seleccion';
  recuadro.hidden = true;
  contenedor.append(recuadro);
  let inicio = null;

  const pintar = (x, y) => {
    recuadro.style.left = `${Math.min(inicio.x, x)}px`;
    recuadro.style.top = `${Math.min(inicio.y, y)}px`;
    recuadro.style.width = `${Math.abs(x - inicio.x)}px`;
    recuadro.style.height = `${Math.abs(y - inicio.y)}px`;
  };
  const abajo = (e) => {
    if (e.button !== 0) return;
    inicio = { x: e.clientX, y: e.clientY };
    contenedor.setPointerCapture(e.pointerId);
    pintar(e.clientX, e.clientY);
    recuadro.hidden = false;
    document.body.classList.add('recortando');
  };
  const mover = (e) => {
    if (inicio) pintar(e.clientX, e.clientY);
  };
  const arriba = (e) => {
    if (!inicio) return;
    const rect = { x: inicio.x, y: inicio.y, ancho: e.clientX - inicio.x, alto: e.clientY - inicio.y };
    inicio = null;
    recuadro.hidden = true;
    document.body.classList.remove('recortando');
    if (Math.abs(rect.ancho) < MINIMO_CSS || Math.abs(rect.alto) < MINIMO_CSS) return;
    alSoltar(rect);
  };
  const descartar = () => {
    if (!inicio) return;
    inicio = null;
    recuadro.hidden = true;
    document.body.classList.remove('recortando');
  };
  const menu = (e) => {
    e.preventDefault();
    alCancelar();
  };

  contenedor.addEventListener('pointerdown', abajo);
  contenedor.addEventListener('pointermove', mover);
  contenedor.addEventListener('pointerup', arriba);
  contenedor.addEventListener('contextmenu', menu);
  contenedor.addEventListener('pointercancel', descartar);
  contenedor.addEventListener('lostpointercapture', descartar);
  contenedor.hidden = false;

  return {
    destruir() {
      contenedor.removeEventListener('pointerdown', abajo);
      contenedor.removeEventListener('pointermove', mover);
      contenedor.removeEventListener('pointerup', arriba);
      contenedor.removeEventListener('contextmenu', menu);
      contenedor.removeEventListener('pointercancel', descartar);
      contenedor.removeEventListener('lostpointercapture', descartar);
      document.body.classList.remove('recortando');
      contenedor.hidden = true;
      recuadro.remove();
    },
  };
}
