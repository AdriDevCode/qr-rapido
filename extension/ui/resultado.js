// Panel con lo que trajo el QR. Todo el contenido del QR se escribe con textContent, nunca como HTML.

const NIVELES = { ninguno: 'Sin señales de riesgo', precaucion: 'Precaución', alto: 'Riesgo alto' };
const COPIADO_MS = 1500;

function el(etiqueta, clase, texto) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto !== undefined) nodo.textContent = texto;
  return nodo;
}

function boton(texto, accion, alPulsar, clase = '') {
  const b = el('button', clase, texto);
  b.type = 'button';
  b.dataset.accion = accion;
  b.addEventListener('click', alPulsar);
  return b;
}

function botonCopiar(texto, acciones) {
  const b = boton('Copiar', 'copiar', async () => {
    await acciones.copiar(texto);
    b.textContent = 'Copiado ✓';
    setTimeout(() => (b.textContent = 'Copiar'), COPIADO_MS);
  }, 'principal');
  return b;
}

function botonAbrir(analisis, acciones) {
  const b = boton('Abrir', 'abrir', () => {
    if (analisis.nivel === 'alto' && !b.dataset.confirmar) {
      b.dataset.confirmar = '1';
      b.textContent = '¿Abrir de todas formas?';
      b.classList.add('peligro');
      return;
    }
    acciones.abrir(analisis.url);
  });
  return b;
}

export function quitarPanel(contenedor) {
  contenedor.replaceChildren();
}

function armarPanel(contenedor, titulo, acciones) {
  quitarPanel(contenedor);
  const panel = el('section');
  panel.id = 'panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', titulo);
  const cerrar = boton('×', 'cerrar', acciones.cerrar, 'cerrar');
  cerrar.setAttribute('aria-label', 'Cerrar');
  cerrar.title = 'Cerrar (Esc)';
  panel.append(cerrar);
  contenedor.append(panel);
  return panel;
}

function filaBotones(...botones) {
  const fila = el('div', 'botones');
  fila.append(...botones);
  return fila;
}

// «paypal.com.cuenta-segura.xyz»: lo de delante en gris, el dominio real (el que manda) en negrita.
function tituloDominio(a) {
  const titulo = el('h2', 'dominio');
  const delante = a.dominio.slice(0, a.dominio.length - a.registrable.length);
  if (delante) titulo.append(el('span', 'sub', delante));
  titulo.append(el('span', 'real', a.registrable));
  return titulo;
}

function panelEnlace(panel, a, acciones) {
  const senales = el('ul', 'senales');
  for (const s of a.senales) senales.append(el('li', `senal senal-${s.nivel}`, s.texto));
  panel.append(
    el('p', 'etiqueta', 'Enlace a'),
    tituloDominio(a),
    el('p', 'contenido', a.url),
    el('p', `nivel nivel-${a.nivel}`, NIVELES[a.nivel]),
    senales,
    filaBotones(botonCopiar(a.url, acciones), botonAbrir(a, acciones), boton('Leer otro', 'otra-vez', acciones.otraVez)),
  );
}

export function mostrarResultado(contenedor, analisis, acciones) {
  if (!analisis) {
    const panel = armarPanel(contenedor, 'Sin código QR', acciones);
    panel.append(
      el('h2', '', 'No se encontró un código QR'),
      el('p', 'mensaje', 'Recorta más ajustado alrededor del código, o amplía la página con Ctrl + rueda del ratón y vuelve a intentarlo.'),
      filaBotones(boton('Recortar otra vez', 'otra-vez', acciones.otraVez, 'principal')),
    );
  } else if (analisis.tipo === 'enlace') {
    panelEnlace(armarPanel(contenedor, 'Enlace', acciones), analisis, acciones);
  } else if (analisis.tipo === 'peligroso') {
    const panel = armarPanel(contenedor, 'Código peligroso', acciones);
    panel.append(
      el('h2', '', 'Este código intenta ejecutar algo'),
      el('p', 'mensaje nivel-alto', 'No se abre: un QR no debería ejecutar nada en el navegador. Solo puedes copiarlo.'),
      el('pre', 'contenido', analisis.texto),
      filaBotones(botonCopiar(analisis.texto, acciones), boton('Leer otro', 'otra-vez', acciones.otraVez)),
    );
  } else {
    const panel = armarPanel(contenedor, 'Texto', acciones);
    panel.append(
      el('h2', '', 'Texto'),
      el('pre', 'contenido', analisis.texto),
      filaBotones(botonCopiar(analisis.texto, acciones), boton('Leer otro', 'otra-vez', acciones.otraVez)),
    );
  }
  contenedor.querySelector('.botones button')?.focus();
}

export const AVISO_IMAGEN_ROTA =
  'No pude abrir esa imagen: puede ser de un formato que Chrome no lee (como HEIC o SVG) o estar dañada. ' +
  'Prueba con una captura de pantalla (Win+Shift+S) y pégala con Ctrl+V.';

export function mostrarAviso(contenedor, texto, acciones) {
  const panel = armarPanel(contenedor, 'Aviso', acciones);
  panel.append(el('p', 'mensaje', texto), filaBotones(boton('Recortar', 'otra-vez', acciones.otraVez, 'principal')));
  contenedor.querySelector('.botones button')?.focus();
}
