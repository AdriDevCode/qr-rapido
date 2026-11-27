import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularRecorte } from '../../extension/lib/escala.js';

test('escala 1:1', () => {
  assert.deepEqual(calcularRecorte({ x: 10, y: 20, ancho: 100, alto: 50 }, { ancho: 1000, alto: 800 }, { ancho: 1000, alto: 800 }),
    { x: 10, y: 20, ancho: 100, alto: 50 });
});
test('pantalla al 150 %', () => {
  assert.deepEqual(calcularRecorte({ x: 10, y: 20, ancho: 100, alto: 50 }, { ancho: 1000, alto: 800 }, { ancho: 1500, alto: 1200 }),
    { x: 15, y: 30, ancho: 150, alto: 75 });
});
test('zoom del navegador 125 % con pantalla 150 % (escala medida, no supuesta)', () => {
  // ventana CSS 800 de ancho, captura 1500 → escala 1,875
  assert.deepEqual(calcularRecorte({ x: 0, y: 0, ancho: 80, alto: 80 }, { ancho: 800, alto: 640 }, { ancho: 1500, alto: 1200 }),
    { x: 0, y: 0, ancho: 150, alto: 150 });
});
test('arrastre hacia arriba a la izquierda se normaliza', () => {
  assert.deepEqual(calcularRecorte({ x: 110, y: 70, ancho: -100, alto: -50 }, { ancho: 1000, alto: 800 }, { ancho: 1000, alto: 800 }),
    { x: 10, y: 20, ancho: 100, alto: 50 });
});
test('se recorta a los bordes de la captura', () => {
  assert.deepEqual(calcularRecorte({ x: 950, y: 780, ancho: 200, alto: 200 }, { ancho: 1000, alto: 800 }, { ancho: 1000, alto: 800 }),
    { x: 950, y: 780, ancho: 50, alto: 20 });
});
test('un clic sin arrastre no es un recorte', () => {
  assert.equal(calcularRecorte({ x: 10, y: 10, ancho: 2, alto: 2 }, { ancho: 1000, alto: 800 }, { ancho: 1000, alto: 800 }), null);
});
test('si la captura no tiene la forma de la ventana, cada eje usa su escala', () => {
  // p. ej. la captura de una pantalla completa mostrada en una ventana más baja
  assert.deepEqual(calcularRecorte({ x: 100, y: 100, ancho: 100, alto: 100 }, { ancho: 1000, alto: 500 }, { ancho: 2000, alto: 1200 }),
    { x: 200, y: 240, ancho: 200, alto: 240 });
});
