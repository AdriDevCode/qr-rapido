// Clasifica lo que trae un QR y, si es un enlace web, busca las trampas típicas de los QR de phishing.
// Todo es local: nada se consulta por internet. El mejor veredicto es «sin señales de riesgo», nunca «seguro».

const ESQUEMAS_PELIGROSOS = new Set(['javascript:', 'data:', 'file:', 'blob:', 'vbscript:']);

const ACORTADORES = new Set([
  'bit.ly', 'bitly.com', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'buff.ly', 'cutt.ly', 'rebrand.ly',
  'shorturl.at', 'tiny.cc', 'rb.gy', 't.ly', 'qrco.de', 's.id', 'v.gd', 'lnkd.in', 'linktr.ee', 'surl.li', 'me-qr.com',
]);

// Marca → sus dominios propios. La marca en un subdominio de OTRO dominio es la trampa;
// en el suyo (outlook.office.com, appleid.apple.com) es normal.
// Fuera a propósito: sharepoint.com, amazonaws.com y googleusercontent.com, donde cualquiera crea su subdominio
// (outlook-verify.sharepoint.com no es de Microsoft).
const MICROSOFT = ['microsoft.com', 'office.com', 'office365.com', 'live.com', 'outlook.com', 'microsoftonline.com',
  'onedrive.com', 'msn.com'];
const META = ['facebook.com', 'fb.com', 'facebookmail.com', 'instagram.com', 'whatsapp.com', 'whatsapp.net', 'meta.com'];
const MARCAS = {
  paypal: ['paypal.com', 'paypal.me'],
  google: ['google.com', 'google.com.ec', 'gmail.com', 'youtube.com'],
  microsoft: MICROSOFT, outlook: MICROSOFT, office: MICROSOFT,
  apple: ['apple.com', 'icloud.com'], icloud: ['apple.com', 'icloud.com'],
  amazon: ['amazon.com'],
  netflix: ['netflix.com'],
  facebook: META, instagram: META, whatsapp: META,
  pichincha: ['pichincha.com'],
  produbanco: ['produbanco.com', 'produbanco.com.ec'],
  bancoguayaquil: ['bancoguayaquil.com'],
  bancopacifico: ['bancodelpacifico.com'],
  universidad: ['universidad.example'],
};
// Dominios de la propia marca donde cualquiera crea su subdominio. Valen para el nombre del sitio
// (googleapis.com es de Google), nunca para lo que va delante (x-outlook.sharepoint.com no es de Microsoft).
const COMPARTIDOS = {
  google: ['googleapis.com', 'googleusercontent.com', 'googlevideo.com'],
  amazon: ['amazonaws.com'],
  microsoft: ['sharepoint.com'], outlook: ['sharepoint.com'], office: ['sharepoint.com'],
};
const SUBDOMINIOS_MAXIMOS = 2; // tres o más partes delante del dominio real ya es sospechoso
// Marcas cortas que forman palabras comunes («backoffice», «pineapple»): solo cuentan como palabra suelta.
const SOLO_PALABRA = new Set(['office', 'apple']);

// Sufijos de dos partes: con ellos, el dominio registrable son las tres últimas etiquetas.
const SUFIJOS_DOBLES = new Set([
  'com.ec', 'edu.ec', 'gob.ec', 'org.ec', 'net.ec', 'co.uk', 'com.br', 'com.ar', 'com.mx', 'com.co', 'com.pe', 'com.au',
]);

const DESCARGA_PELIGROSA = /\.(apk|xapk|exe|msi|bat|cmd|ps1|vbs|scr|jar|appx|msix|dmg|pkg|iso)$/i;

const TEXTOS = {
  ip: 'Usa una dirección IP en vez de un nombre de sitio: los sitios legítimos casi nunca lo hacen.',
  punycode: 'El nombre del sitio tiene letras de otros alfabetos que pueden imitar a las normales.',
  acortador: 'Es un enlace acortado: no se ve a qué sitio lleva de verdad hasta abrirlo.',
  'sin-cifrar': 'La conexión no está cifrada (http:): lo que escribas en ese sitio puede leerse por el camino.',
  credenciales: 'La dirección tiene un «@»: lo que va antes no es el sitio, el sitio real es lo que va después.',
  descarga: 'Descarga directamente un programa o una app: no lo instales si no lo esperabas.',
  subdominios: 'El nombre del sitio tiene muchas partes, un truco para esconder el sitio real.',
  marca: 'Usa el nombre de una marca o institución conocida delante de otro sitio que no es el suyo.',
  'marca-en-nombre':
    'El nombre del sitio mezcla una marca o institución conocida con otras palabras, pero no es su sitio oficial.',
};

const NIVEL_SENAL = {
  ip: 'alto', punycode: 'alto', acortador: 'precaucion', 'sin-cifrar': 'precaucion', credenciales: 'alto',
  descarga: 'alto', subdominios: 'precaucion', marca: 'alto', 'marca-en-nombre': 'alto',
};

function leerUrl(texto) {
  try {
    return new URL(texto);
  } catch {
    return null;
  }
}

function dominioRegistrable(etiquetas) {
  const dos = etiquetas.slice(-2).join('.');
  return SUFIJOS_DOBLES.has(dos) ? etiquetas.slice(-3) : etiquetas.slice(-2);
}

function decodificar(texto) {
  try {
    return decodeURIComponent(texto);
  } catch {
    return texto;
  }
}

// Lo que el servidor toma como nombre del archivo: se decodifica (un «.ex%65» es un «.exe»), se corta en un nulo
// («a.exe%00.pdf» se guarda como a.exe) y en un «;» de parámetros, y se quitan espacios y barras del final.
function nombreDeArchivo(texto) {
  const limpio = decodificar(texto).split('\0')[0].replace(/[\s/]+$/, '');
  return limpio.split('/').pop().split(';')[0].trim();
}

// Se mira el final de la ruta y también cada valor de la consulta («?archivo=app.apk»).
function esDescargaPeligrosa(url) {
  const candidatos = [url.pathname, ...url.searchParams.values()];
  return candidatos.some((t) => DESCARGA_PELIGROSA.test(nombreDeArchivo(t)));
}

const esAcortador = (dominio) => [...ACORTADORES].some((s) => dominio === s || dominio.endsWith('.' + s));

// «paypal-login», «paypalverify» y «secure2-outlook» usan la marca; «backoffice» y «pineapple» no.
function usaMarcaAjena(subdominio, registrable) {
  const palabras = subdominio.flatMap((e) => e.split(/[-_\d]+/));
  return Object.entries(MARCAS).some(
    ([marca, propios]) =>
      !propios.includes(registrable) &&
      (SOLO_PALABRA.has(marca) ? palabras.includes(marca) : subdominio.some((e) => e.includes(marca))),
  );
}

// «paypal-verificacion.xyz» o «universidad-matricula.com»: la marca mezclada en el nombre de un sitio que no es suyo.
// El nombre solo de la marca con otro país (amazon.com.mx, paypal.de) no avisa.
function marcaEnElNombre(registrable) {
  const nombre = registrable[0];
  if (Object.hasOwn(MARCAS, nombre)) return false;
  const dominio = registrable.join('.');
  const palabras = nombre.split(/[-_\d]+/);
  return Object.entries(MARCAS).some(
    ([marca, propios]) =>
      !propios.includes(dominio) &&
      !(COMPARTIDOS[marca] ?? []).includes(dominio) &&
      (SOLO_PALABRA.has(marca) ? palabras.includes(marca) : nombre.includes(marca)),
  );
}

const esIp = (dominio) => /^\d{1,3}(\.\d{1,3}){3}$/.test(dominio) || dominio.startsWith('[');

function buscarSenales(url, dominio) {
  const ids = [];
  const etiquetas = dominio.split('.');
  const ip = esIp(dominio);

  if (ip) ids.push('ip');
  if (etiquetas.some((e) => e.startsWith('xn--'))) ids.push('punycode');
  if (esAcortador(dominio)) ids.push('acortador');
  if (url.protocol === 'http:') ids.push('sin-cifrar');
  if (url.username || url.password) ids.push('credenciales');
  if (esDescargaPeligrosa(url)) ids.push('descarga');
  if (!ip) {
    const registrable = dominioRegistrable(etiquetas);
    const subdominio = etiquetas.slice(0, etiquetas.length - registrable.length);
    if (subdominio.length > SUBDOMINIOS_MAXIMOS) ids.push('subdominios');
    if (usaMarcaAjena(subdominio, registrable.join('.'))) ids.push('marca');
    if (marcaEnElNombre(registrable)) ids.push('marca-en-nombre');
  }
  return ids.map((id) => ({ id, nivel: NIVEL_SENAL[id], texto: TEXTOS[id] }));
}

export function analizarContenido(texto) {
  const url = leerUrl(texto.trim());
  if (url && ESQUEMAS_PELIGROSOS.has(url.protocol)) return { tipo: 'peligroso', texto, esquema: url.protocol };
  if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) return { tipo: 'texto', texto };

  const dominio = url.hostname.replace(/\.$/, '');
  const senales = buscarSenales(url, dominio);
  const nivel = senales.some((s) => s.nivel === 'alto') ? 'alto' : senales.length ? 'precaucion' : 'ninguno';
  // El dominio real (registrable) es el que se resalta en el panel: en «paypal.com.cuenta-segura.xyz» es lo último.
  const registrable = esIp(dominio) ? dominio : dominioRegistrable(dominio.split('.')).join('.');
  return { tipo: 'enlace', url: url.href, dominio, registrable, nivel, senales };
}
