// Reglas que valen para toda la extensión: tamaño, cero red, nada en disco y jsQR sin tocar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';

const RAIZ = 'extension';

function archivos(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : [p];
  });
}
const todos = () => archivos(RAIZ);
const esVendor = (p) => relative(RAIZ, p).split(sep)[0] === 'vendor';
const esTexto = (p) => /\.(js|mjs|html|css|json|md)$/i.test(p);

test('la extensión pesa menos de 400 KB', () => {
  const total = todos().reduce((s, p) => s + statSync(p).size, 0);
  assert.ok(total < 409600, `pesa ${total} bytes`);
});

// Red, almacenamiento persistente y código dinámico. chrome.storage.session (en memoria) sí está permitido.
const PROHIBIDO = new RegExp([
  'fetch\\s*\\(', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'RTCPeerConnection', 'sendBeacon', 'importScripts',
  'connectNative', 'sendNativeMessage', 'localStorage', 'sessionStorage', 'indexedDB', 'document\\.cookie',
  'storage\\.local', 'storage\\.sync', '\\beval\\s*\\(', 'new\\s+Function', 'https?:\\/\\/',
].join('|'));

test('fuera de vendor/ no hay red, almacenamiento persistente ni código dinámico', () => {
  for (const p of todos().filter((p) => !esVendor(p) && esTexto(p) && !p.endsWith('.md'))) {
    const m = readFileSync(p, 'utf8').match(PROHIBIDO);
    assert.equal(m, null, `${p} contiene «${m?.[0]}»`);
  }
});

test('vendor/ tiene solo jsQR, su licencia y su LEEME', () => {
  assert.deepEqual(readdirSync(join(RAIZ, 'vendor')).sort(), ['LEEME.md', 'jsQR.LICENSE', 'jsQR.js']);
});

test('jsQR pasa la misma revisión que nuestro código', () => {
  // Se revisa el archivo entero con la lista completa. Lo único permitido es la dirección de un comentario que cita
  // el artículo de Wikipedia sobre el algoritmo de Bresenham.
  const codigo = readFileSync(join(RAIZ, 'vendor', 'jsQR.js'), 'utf8');
  const todo = new RegExp(PROHIBIDO.source.replace('https?:\\/\\/', "https?:\\/\\/[^\\s'\"]*"), 'g');
  assert.deepEqual(codigo.match(todo), ['http://en.wikipedia.org/wiki/Bresenham']);
});

test('jsQR coincide con la huella anotada en LEEME.md', () => {
  const huella = createHash('sha256').update(readFileSync(join(RAIZ, 'vendor', 'jsQR.js'))).digest('hex');
  const leeme = readFileSync(join(RAIZ, 'vendor', 'LEEME.md'), 'utf8');
  assert.ok(leeme.includes(huella), `LEEME.md no tiene ${huella}`);
});

test('ningún archivo de texto de la extensión tiene bytes nulos', () => {
  for (const p of todos().filter(esTexto)) assert.equal(readFileSync(p).includes(0), false, `${p} tiene un byte nulo`);
});
