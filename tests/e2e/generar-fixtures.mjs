// Genera los PNG de QR que usan las páginas de prueba (tests/e2e/fixtures, fuera de git).
import QRCode from 'qrcode';
import { mkdirSync } from 'node:fs';

const DIR = 'tests/e2e/fixtures';
mkdirSync(DIR, { recursive: true });
const URL_PRUEBA = 'https://www.universidad.example/';
const negro = { dark: '#000000ff', light: '#ffffffff' };

const fixtures = [
  ['qr-normal.png', URL_PRUEBA, { width: 300 }],
  ['qr-pequeno.png', URL_PRUEBA, { width: 90 }],
  ['qr-invertido.png', URL_PRUEBA, { width: 300, color: { dark: '#ffffffff', light: '#000000ff' } }],
  ['qr-largo.png', 'BEGIN:VCARD\nNOTE:' + 'x'.repeat(1000) + '\nEND:VCARD', { width: 640 }],
  ['qr-peligroso.png', 'javascript:alert(1)', { width: 300 }],
  ['qr-riesgo.png', 'https://paypal.com.cuenta-segura.xyz/', { width: 300 }],
  ['qr-denso.png', 'BEGIN:VCARD\nNOTE:' + 'x'.repeat(1000) + '\nEND:VCARD', { width: 450 }], // para el banco
  ['qr-outlook.png', 'https://outlook.office365.com/mail/', { width: 300 }],
];
for (const [nombre, texto, opciones] of fixtures) {
  await QRCode.toFile(`${DIR}/${nombre}`, texto, { margin: 4, color: negro, errorCorrectionLevel: 'M', ...opciones });
}
console.log(`${fixtures.length} QR de prueba en ${DIR}`);
