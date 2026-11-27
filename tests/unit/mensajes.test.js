import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esDeLaExtension, medicionValida } from '../../extension/lib/mensajes.js';

const ID = 'abcdefghijklmnopabcdefghijklmnop';

test('solo se aceptan mensajes de páginas de la propia extensión', () => {
  assert.equal(esDeLaExtension({ id: ID, url: `chrome-extension://${ID}/overlay.html`, tab: { id: 1 } }, ID), true);
  assert.equal(esDeLaExtension({ id: ID, url: 'chrome-extension://otro-id-dinamico/overlay.html', tab: { id: 1 } }, ID), true);
  assert.equal(esDeLaExtension({ id: ID, url: 'https://pagina.com/', tab: { id: 1 } }, ID), false); // script de contenido
  assert.equal(esDeLaExtension({ id: 'otra', url: `chrome-extension://otra/overlay.html`, tab: { id: 1 } }, ID), false);
  assert.equal(esDeLaExtension({ id: ID, url: `chrome-extension://${ID}/overlay.html` }, ID), false); // sin pestaña
});

test('la medición solo acepta números razonables y claves conocidas', () => {
  assert.deepEqual(medicionValida({ arranqueMs: 187 }), { arranqueMs: 187 });
  assert.deepEqual(medicionValida({ resultadoMs: 12.4, otra: 'x' }), { resultadoMs: 12.4 });
  assert.equal(medicionValida({ arranqueMs: -1 }), null);
  assert.equal(medicionValida({ arranqueMs: '10' }), null);
  assert.equal(medicionValida({ arranqueMs: Infinity }), null);
  assert.equal(medicionValida({ resultadoMs: 600001 }), null);
  assert.equal(medicionValida(null), null);
  assert.equal(medicionValida({ __proto__: { arranqueMs: 1 } }), null);
});
