# Banco: jsQR (QR Rápido) contra ZXing

Medido el 2026-11-30 en esta PC, con el Chromium de Playwright sin ventana.
Cada caso se lee 20 veces con cada lector; el tiempo es la mediana y «lee» es si dio el texto exacto.
QR Rápido: jsQR 1.4.0 con nuestra configuración (`extension/lib/decodificar.js`).
ZXing: `zxing-wasm` 3.1.2 de npm (WASM), solo QR y con sus intentos extra (`tryHarder`, `tryRotate`, `tryInvert`, `tryDownscale`).

## Lectura del mismo recorte

| Grupo | Caso | QR Rápido | | ZXing | |
|---|---|---:|---|---:|---|
| normal | QR de 300 px | 3.4 ms | sí | 0.7 ms | sí |
| normal | QR de 600 px | 7.5 ms | sí | 2.1 ms | sí |
| normal | QR de 1200 px | 26.4 ms | sí | 6.1 ms | sí |
| normal | Módulo de 3 px (99 px) | 3.9 ms | sí | 0.2 ms | sí |
| difícil | Invertido | 5.6 ms | sí | 0.6 ms | sí |
| difícil | Gris 150 sobre 200 | 49 ms | sí | 0.6 ms | sí |
| difícil | Girado 15° | 3.4 ms | sí | 0.6 ms | sí |
| difícil | Desenfoque de 1 px | 2.7 ms | sí | 0.6 ms | sí |
| difícil | 10 % tapado | 56.3 ms | **NO** | 0.7 ms | **NO** |
| difícil | Sin margen blanco | 2.5 ms | sí | 0.5 ms | **NO** |
| difícil | Módulo de 1,5 px (50 px) | 2.3 ms | sí | 0.2 ms | sí |
| difícil | Sesgado (inclinación) | 3.9 ms | sí | 0.6 ms | sí |
| difícil | Denso: 1000 caracteres a 450 px | 179.5 ms | **NO** | 2.8 ms | sí |

Arranque de ZXing (cargar e instanciar su WASM de 1041 KB): **13 ms**, una vez por página.
QR Rápido no tiene ese paso: jsQR es JavaScript y se carga con el overlay.

## QR Rápido de punta a punta (con la extensión cargada)

10 escaneos de un QR de 300 px en una página:

- Botón → overlay con la captura a la vista: mediana **40 ms** (mín. 36, máx. 233).
- Soltar el recuadro → resultado en pantalla: mediana **14 ms** (mín. 14, máx. 28).

## Qué significa

- Los dos lectores leen un QR normal en milisegundos; ZXing, varias veces más rápido. Aun así, lo que hace
  lenta o rápida una extensión de QR es su forma de trabajar (abrir una pestaña nueva, cargar archivos
  grandes, guardar la captura en disco), no el lector: QR Rápido tarda unos 14 ms desde que se suelta el
  recuadro hasta ver el resultado.
- En los casos difíciles, ZXing lee el QR muy denso que jsQR no lee; jsQR lee el QR sin margen blanco que
  ZXing no lee. Con QR Rápido, un QR denso se lee ampliando la página con Ctrl + rueda antes de recortar (el
  aviso lo dice).
- Usar ZXing sumaría su WASM al paquete y un arranque por página. Se eligió jsQR por ser más liviano
  (`docs/decisiones.md`).

## Tamaño

- QR Rápido: **322 KB**.
- El WASM de ZXing solo: **1041 KB**.

## Criterios del diseño

- Botón → overlay < 300 ms: sí (40 ms).
- Soltar → resultado < 150 ms: sí (14 ms).
- Paquete < 400 KB: sí (322 KB).
- Lee todos los QR normales que lee ZXing: sí.
