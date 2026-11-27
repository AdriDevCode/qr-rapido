// Copia el decodificador de la extensión anterior (ZXing en WASM) desde la extensión instalada, solo para medir en el banco.
// Nada de esto se publica: bench/otra/ y bench/zxing_reader.wasm están en .gitignore.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const carpeta = join(process.env.LOCALAPPDATA ?? '', 'Google', 'Chrome', 'User Data', 'Default', 'Extensions',
  '<id>', '2.7.0_0', 'vendor');
if (!existsSync(carpeta)) {
  console.error(`No encuentro la extensión anterior en ${carpeta}. ¿Se desinstaló? Los resultados anteriores siguen en docs/banco-resultados.md.`);
  process.exit(1);
}
mkdirSync('bench/otra', { recursive: true });
copyFileSync(join(carpeta, 'zxing-decoder.js'), 'bench/otra/zxing-decoder.js');
// zxing-decoder.js pide el .wasm junto a la página cuando no está dentro de una extensión.
copyFileSync(join(carpeta, 'zxing_reader.wasm'), 'bench/zxing_reader.wasm');
console.log('Decodificador de la extensión anterior copiado a bench/');
