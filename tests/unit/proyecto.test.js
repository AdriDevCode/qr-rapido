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

test('fuera de vendor/ no hay red ni almacenamiento en disco', () => {
  const prohibido = /fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts|storage\.local|storage\.sync|https?:\/\//;
  for (const p of todos().filter((p) => !esVendor(p) && esTexto(p) && !p.endsWith('.md'))) {
    const m = readFileSync(p, 'utf8').match(prohibido);
    assert.equal(m, null, `${p} contiene «${m?.[0]}»`);
  }
});

test('jsQR no hace red', () => {
  // Las líneas de comentario no cuentan: jsQR cita en uno el artículo de Wikipedia sobre el algoritmo de Bresenham.
  const codigo = readFileSync(join(RAIZ, 'vendor', 'jsQR.js'), 'utf8')
    .split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
  assert.equal(codigo.match(/fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts|https?:\/\//), null);
});

test('jsQR coincide con la huella anotada en LEEME.md', () => {
  const huella = createHash('sha256').update(readFileSync(join(RAIZ, 'vendor', 'jsQR.js'))).digest('hex');
  const leeme = readFileSync(join(RAIZ, 'vendor', 'LEEME.md'), 'utf8');
  assert.ok(leeme.includes(huella), `LEEME.md no tiene ${huella}`);
});
