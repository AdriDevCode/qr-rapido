import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analizarContenido as a } from '../../extension/lib/riesgo.js';

const ids = (r) => r.senales.map((s) => s.id).sort();

test('enlace limpio', () => {
  const r = a('https://www.universidad.example/carreras');
  assert.equal(r.tipo, 'enlace');
  assert.equal(r.dominio, 'www.universidad.example');
  assert.equal(r.nivel, 'ninguno');
  assert.deepEqual(r.senales, []);
});
test('esquemas peligrosos disfrazados', () => {
  for (const t of ['javascript:alert(1)', 'JavaScript:alert(1)', '  javascript:alert(1)', 'java\nscript:alert(1)',
    'java\tscript:alert(1)', 'data:text/html,<b>x</b>', 'file:///C:/x.txt', 'vbscript:x', 'blob:https://a/b'])
    assert.equal(a(t).tipo, 'peligroso', JSON.stringify(t));
});
test('texto y dominio sin esquema son texto', () => {
  assert.equal(a('Hola mundo').tipo, 'texto');
  assert.equal(a('www.universidad.example').tipo, 'texto');
  assert.equal(a('WIFI:T:WPA;S:Aula;P:clave;;').tipo, 'texto');
});
test('IP en decimal y hexadecimal', () => {
  assert.deepEqual(ids(a('http://3232235777/login')), ['ip', 'sin-cifrar']);
  assert.deepEqual(ids(a('https://0xC0A80001/')), ['ip']);
  assert.equal(a('https://[::1]/').senales[0].id, 'ip');
});
test('punycode', () => {
  const r = a('https://\u0430pple.com/'); // «а» cirílica
  assert.ok(r.dominio.startsWith('xn--'), r.dominio);
  assert.deepEqual(ids(r), ['punycode']);
  assert.equal(r.nivel, 'alto');
});
test('acortador y http', () => {
  const r = a('http://bit.ly/abc');
  assert.deepEqual(ids(r), ['acortador', 'sin-cifrar']);
  assert.equal(r.nivel, 'precaucion');
});
test('credenciales en la dirección', () => {
  assert.deepEqual(ids(a('https://banco.com@otro.sitio/')), ['credenciales']);
});
test('descarga peligrosa', () => {
  assert.deepEqual(ids(a('https://ejemplo.com/factura.pdf.exe')), ['descarga']);
  assert.deepEqual(ids(a('https://ejemplo.com/app.APK')), ['descarga']);
});
test('marca en el subdominio', () => {
  assert.deepEqual(ids(a('https://paypal.com.cuenta-segura.xyz/')), ['marca']);
  assert.deepEqual(ids(a('https://login.universidad.com.ec.verifica.net/')), ['marca', 'subdominios']);
  assert.deepEqual(ids(a('https://www.paypal.com/')), []); // la marca es el dominio registrable
  assert.deepEqual(ids(a('https://sga.universidad.example/')), []); // sufijo edu.ec
});
test('demasiados subdominios', () => {
  assert.deepEqual(ids(a('https://a.b.c.d.ejemplo.com/')), ['subdominios']);
});
test('punto final y mayúsculas del dominio', () => {
  assert.equal(a('HTTPS://WWW.UNIVERSIDAD.EXAMPLE./').dominio, 'www.universidad.example');
});
test('cada señal trae su explicación en español', () => {
  const r = a('http://paypal.com.3232235777.bit.ly/x.exe');
  for (const s of r.senales) assert.ok(s.texto.length > 10, s.id);
});
test('acortador con subdominio', () => {
  assert.deepEqual(ids(a('https://www.bit.ly/abc')), ['acortador']);
  assert.deepEqual(ids(a('https://preview.tinyurl.com/abc')), ['acortador']);
  assert.deepEqual(ids(a('https://notbit.ly/abc')), []); // no es bit.ly
});
test('descarga disfrazada', () => {
  assert.deepEqual(ids(a('https://ejemplo.com/factura.ex%65')), ['descarga']); // %65 = e
  assert.deepEqual(ids(a('https://ejemplo.com/app.apk/')), ['descarga']);
  assert.deepEqual(ids(a('https://ejemplo.com/bajar?archivo=app.apk')), ['descarga']);
  assert.deepEqual(ids(a('https://ejemplo.com/bajar?f=%ZZ.apk')), ['descarga']); // escape roto no rompe
  assert.deepEqual(ids(a('https://ejemplo.com/aprende-exe-cel/')), []);
});
test('esquema raro es texto, sin botón Abrir posible', () => {
  assert.equal(a('intent://scan/#Intent;scheme=zxing;end').tipo, 'texto');
  assert.equal(a('ms-settings:privacy').tipo, 'texto');
});
test('separa el dominio real del resto del nombre', () => {
  assert.equal(a('https://paypal.com.cuenta-segura.xyz/').registrable, 'cuenta-segura.xyz');
  assert.equal(a('https://www.universidad.example/').registrable, 'universidad.example');
  assert.equal(a('https://bit.ly/x').registrable, 'bit.ly');
  assert.equal(a('http://3232235777/').registrable, '192.168.1.1'); // una IP no se parte
  assert.equal(a('https://[::1]/').registrable, '[::1]');
});
test('sitios propios de una marca no dan aviso de marca', () => {
  assert.deepEqual(ids(a('https://outlook.office.com/mail/')), []);
  assert.deepEqual(ids(a('https://outlook.office365.com/owa/?realm=universidad.example')), []);
  assert.deepEqual(ids(a('https://outlook.live.com/')), []);
  assert.deepEqual(ids(a('https://appleid.apple.com/')), []);
  assert.deepEqual(ids(a('https://login.microsoftonline.com/')), []);
});
test('la marca se busca como palabra, no dentro de otra', () => {
  assert.deepEqual(ids(a('https://backoffice.ejemplo.com/')), []);
  assert.deepEqual(ids(a('https://pineapple.example.com/')), []);
  assert.deepEqual(ids(a('https://paypal-login.cuenta.xyz/')), ['marca']);
  assert.deepEqual(ids(a('https://secure2-outlook.cuenta.xyz/')), ['marca']);
});
test('los subdominios se cuentan fuera del dominio real', () => {
  assert.deepEqual(ids(a('https://moodle.campus.universidad.example/')), []);
  assert.deepEqual(ids(a('https://a.b.c.d.ejemplo.com/')), ['subdominios']);
});
test('la marca pegada a otra palabra también cuenta, salvo office y apple', () => {
  assert.deepEqual(ids(a('https://paypalverify.sitio-malo.com/')), ['marca']);
  assert.deepEqual(ids(a('https://microsoftsoporte.sitio-malo.com/')), ['marca']);
  assert.deepEqual(ids(a('https://backoffice.ejemplo.com/')), []);
});
test('los dominios donde cualquiera crea su subdominio no libran del aviso', () => {
  assert.deepEqual(ids(a('https://outlook-verify.sharepoint.com/')), ['marca']);
  assert.deepEqual(ids(a('https://amazon-login.s3.amazonaws.com/')), ['marca']);
  assert.deepEqual(ids(a('https://google-docs.googleusercontent.com/')), ['marca']);
});
test('tres partes delante del dominio real ya avisan', () => {
  assert.deepEqual(ids(a('https://a.b.c.ejemplo.com/')), ['subdominios']);
  assert.deepEqual(ids(a('https://moodle.campus.universidad.example/')), []);
});
test('marca mezclada en el nombre del propio sitio', () => {
  assert.deepEqual(ids(a('https://paypal-verificacion.xyz/')), ['marca-en-nombre']);
  assert.deepEqual(ids(a('https://paypalverify.com/')), ['marca-en-nombre']);
  assert.deepEqual(ids(a('https://universidad-matricula.com/')), ['marca-en-nombre']);
  assert.equal(a('https://paypal-verificacion.xyz/').nivel, 'alto');
});
test('el nombre de la marca solo, o sus dominios propios, no avisan', () => {
  assert.deepEqual(ids(a('https://www.amazon.com.mx/')), []); // la marca con otro país
  assert.deepEqual(ids(a('https://www.paypal.de/')), []);
  assert.deepEqual(ids(a('https://storage.googleapis.com/archivo')), []);
  assert.deepEqual(ids(a('https://lh3.googleusercontent.com/foto')), []);
  assert.deepEqual(ids(a('https://mail.facebookmail.com/')), []);
  assert.deepEqual(ids(a('https://www.applebees.com/')), []); // apple solo cuenta como palabra suelta
  assert.deepEqual(ids(a('https://outlook.office365.com/')), []);
});
test('descargas disfrazadas con nulos o parámetros', () => {
  assert.deepEqual(ids(a('https://ejemplo.com/a.exe%00')), ['descarga']);
  assert.deepEqual(ids(a('https://ejemplo.com/a.exe%00.pdf')), ['descarga']);
  assert.deepEqual(ids(a('https://ejemplo.com/a.exe;x')), ['descarga']);
  assert.deepEqual(ids(a('https://ejemplo.com/a.exe%20')), ['descarga']);
  assert.deepEqual(ids(a('https://ejemplo.com/factura.pdf')), []);
});
