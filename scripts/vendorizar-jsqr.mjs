// Copia jsQR desde node_modules a extension/vendor y anota versión, licencia y huella SHA-256.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const origen = 'node_modules/jsqr';
const { version, license } = JSON.parse(readFileSync(`${origen}/package.json`, 'utf8'));
copyFileSync(`${origen}/dist/jsQR.js`, 'extension/vendor/jsQR.js');
copyFileSync(`${origen}/LICENSE`, 'extension/vendor/jsQR.LICENSE');

const huella = createHash('sha256').update(readFileSync('extension/vendor/jsQR.js')).digest('hex');
const hoy = new Date().toISOString().slice(0, 10);
writeFileSync('extension/vendor/LEEME.md', `# jsQR

- Versión: ${version}
- Licencia: ${license} (texto en \`jsQR.LICENSE\`)
- Origen: paquete \`jsqr\` de npm, archivo \`dist/jsQR.js\` sin cambios (proyecto cozmo/jsQR en GitHub)
- SHA-256: \`${huella}\`
- Copiado el ${hoy} con \`bun run vendorizar\`

No se edita a mano: si cambia, la prueba \`tests/unit/proyecto.test.js\` falla.
`);
console.log(`jsQR ${version} copiado, SHA-256 ${huella}`);
