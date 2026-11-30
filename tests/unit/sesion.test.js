import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capturarConReintento, claveSesion, guardarCapturaConRespaldo, necesitaPermisoArchivos } from '../../extension/lib/sesion.js';

test('clave de sesión por pestaña', () => {
  assert.equal(claveSesion(42), 'qr:42');
});
test('PNG cuando cabe', async () => {
  const guardados = [];
  const r = await guardarCapturaConRespaldo({ capturar: async (f) => 'data:' + f, guardar: async (d) => { guardados.push(d); } });
  assert.deepEqual(guardados, ['data:png']);
  assert.equal(r.formato, 'png');
});
test('cuota superada → JPEG', async () => {
  const usados = [];
  let veces = 0;
  const r = await guardarCapturaConRespaldo({
    capturar: async (f) => { usados.push(f); return 'data:' + f; },
    guardar: async () => { if (veces++ === 0) throw new Error('Resource::kQuotaBytes quota exceeded'); },
  });
  assert.deepEqual(usados, ['png', 'jpeg']);
  assert.equal(r.formato, 'jpeg');
});
test('captura imposible → null guardado', async () => {
  const guardados = [];
  const r = await guardarCapturaConRespaldo({
    capturar: async () => { throw new Error('Cannot access contents of url "chrome://version/"'); },
    guardar: async (d) => { guardados.push(d); },
  });
  assert.deepEqual(guardados, [null]);
  assert.equal(r.formato, null);
});
test('otro error al guardar no se traga', async () => {
  await assert.rejects(
    guardarCapturaConRespaldo({ capturar: async (f) => 'data:' + f, guardar: async () => { throw new Error('otro'); } }),
    /otro/,
  );
});

test('límite de capturas por segundo → espera y reintenta una vez', async () => {
  const esperas = [];
  let veces = 0;
  const capturar = capturarConReintento(
    async (f) => {
      if (veces++ === 0) throw new Error('This request exceeds the MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND quota.');
      return 'data:' + f;
    },
    async (ms) => { esperas.push(ms); },
  );
  assert.equal(await capturar('png'), 'data:png');
  assert.deepEqual(esperas, [1000]); // medido: la ventana dura 1 s desde la primera captura
});
test('otro error de captura no se reintenta', async () => {
  const esperas = [];
  const capturar = capturarConReintento(async () => { throw new Error('Cannot access contents of url'); },
    async (ms) => { esperas.push(ms); });
  await assert.rejects(capturar('png'), /Cannot access/);
  assert.deepEqual(esperas, []);
});

test('un archivo local sin el permiso de archivos va al respaldo con su explicación', () => {
  assert.equal(necesitaPermisoArchivos('file:///C:/Users/x/factura.pdf', false), true);
  assert.equal(necesitaPermisoArchivos('file:///C:/Users/x/factura.pdf', true), false);
  assert.equal(necesitaPermisoArchivos('https://universidad.example/', false), false);
  assert.equal(necesitaPermisoArchivos(undefined, false), false);
});

test('si el límite sigue, reintenta hasta 3 veces y luego se rinde', async () => {
  const esperas = [];
  let veces = 0;
  const limite = () => new Error('This request exceeds the MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND quota.');
  const capturar = capturarConReintento(
    async (f) => { if (veces++ < 3) throw limite(); return 'data:' + f; },
    async (ms) => { esperas.push(ms); },
  );
  assert.equal(await capturar('png'), 'data:png');
  assert.deepEqual(esperas, [1000, 1000, 1000]);

  veces = 0;
  esperas.length = 0;
  const siempre = capturarConReintento(async () => { veces++; throw limite(); }, async (ms) => { esperas.push(ms); });
  await assert.rejects(siempre('png'), /MAX_CAPTURE/);
  assert.equal(veces, 4); // el intento y 3 reintentos
});

test('si ni el JPEG cabe, se guarda null y se dice por qué', async () => {
  const guardados = [];
  const r = await guardarCapturaConRespaldo({
    capturar: async (f) => 'data:' + f,
    guardar: async (d) => {
      if (d !== null) throw new Error('Resource::kQuotaBytes quota exceeded');
      guardados.push(d);
    },
  });
  assert.deepEqual(guardados, [null]);
  assert.deepEqual(r, { formato: null, motivo: 'grande' });
});
test('si la captura falla, el motivo es sin-captura', async () => {
  const r = await guardarCapturaConRespaldo({ capturar: async () => { throw new Error('x'); }, guardar: async () => {} });
  assert.deepEqual(r, { formato: null, motivo: 'sin-captura' });
});

test('un fallo pasajero al copiar la pantalla se reintenta tras una espera corta', async () => {
  const esperas = [];
  let veces = 0;
  const capturar = capturarConReintento(
    async (f) => { if (veces++ < 2) throw new Error('Failed to capture tab: image readback failed'); return 'data:' + f; },
    async (ms) => { esperas.push(ms); },
  );
  assert.equal(await capturar('png'), 'data:png');
  assert.deepEqual(esperas, [150, 150]);
});
