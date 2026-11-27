import { test } from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import { decodificarQR, escalarImagen, estirarContraste } from '../../extension/lib/decodificar.js';
import { imagenQR } from '../helpers/qr-imagen.js';

const URL_PRUEBA = 'https://www.universidad.example/';
const rojo = (img) => img.data.filter((_, i) => i % 4 === 0);

test('QR normal al primer intento', () => {
  assert.deepEqual(decodificarQR(imagenQR(URL_PRUEBA), jsQR), { texto: URL_PRUEBA, intento: 1 });
});
test('QR invertido al segundo intento', () => {
  assert.deepEqual(decodificarQR(imagenQR(URL_PRUEBA, { invertido: true }), jsQR), { texto: URL_PRUEBA, intento: 2 });
});
test('QR diminuto (módulo de 2 px) se lee gracias a la ampliación', () => {
  assert.equal(decodificarQR(imagenQR(URL_PRUEBA, { modulo: 2 }), jsQR)?.texto, URL_PRUEBA);
});
test('QR pálido (gris 150 sobre 200) se lee', () => {
  assert.equal(decodificarQR(imagenQR(URL_PRUEBA, { frente: 150, fondo: 200 }), jsQR)?.texto, URL_PRUEBA);
});
test('imagen enorme se reduce y se lee', () => {
  const img = imagenQR(URL_PRUEBA, { modulo: 80 });
  assert.ok(img.width > 2000);
  assert.equal(decodificarQR(img, jsQR)?.texto, URL_PRUEBA);
});
test('imagen sin QR devuelve null', () => {
  const vacia = { data: new Uint8ClampedArray(300 * 300 * 4).fill(255), width: 300, height: 300 };
  assert.equal(decodificarQR(vacia, jsQR), null);
});
test('texto largo (vCard de 1500 caracteres) completo', () => {
  const largo = 'BEGIN:VCARD\nNOTE:' + 'x'.repeat(1500) + '\nEND:VCARD';
  assert.equal(decodificarQR(imagenQR(largo, { modulo: 4 }), jsQR)?.texto, largo);
});
test('escalarImagen conserva la forma', () => {
  const img = imagenQR('a', { modulo: 2 });
  const doble = escalarImagen(img, 2);
  assert.equal(doble.width, img.width * 2);
  assert.equal(doble.height, img.height * 2);
  assert.equal(doble.data.length, doble.width * doble.height * 4);
});
test('estirarContraste lleva el gris de 0 a 255', () => {
  const t = estirarContraste(imagenQR('a', { frente: 100, fondo: 120 }));
  assert.equal(Math.min(...rojo(t)), 0);
  assert.equal(Math.max(...rojo(t)), 255);
});
