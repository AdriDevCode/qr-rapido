# Banco: QR Rápido contra la extensión anterior

Medido el 2026-11-27 en esta PC, con el Chromium de Playwright sin ventana.
Cada caso se lee 20 veces con cada lector; el tiempo es la mediana y «lee» es si dio el texto exacto.
QR Rápido: jsQR 1.4.0 con nuestra configuración (`extension/lib/decodificar.js`).
la extensión anterior: su ZXing en WASM con sus opciones (`tryHarder`, `tryRotate`, `tryInvert`, `tryDownscale`, todos los formatos).

## Lectura del mismo recorte

| Grupo | Caso | QR Rápido | | la extensión anterior | |
|---|---|---:|---|---:|---|
| normal | QR de 300 px | 3.7 ms | sí | 3.4 ms | sí |
| normal | QR de 600 px | 7.8 ms | sí | 9.6 ms | sí |
| normal | QR de 1200 px | 25.2 ms | sí | 25.5 ms | sí |
| normal | Módulo de 3 px (99 px) | 3.8 ms | sí | 0.9 ms | sí |
| difícil | Invertido | 5.7 ms | sí | 2.5 ms | sí |
| difícil | Gris 150 sobre 200 | 50.6 ms | sí | 2.9 ms | sí |
| difícil | Girado 15° | 3.2 ms | sí | 3.1 ms | sí |
| difícil | Desenfoque de 1 px | 2.7 ms | sí | 2.9 ms | sí |
| difícil | 10 % tapado | 56.3 ms | **NO** | 2.9 ms | **NO** |
| difícil | Sin margen blanco | 2.1 ms | sí | 2.1 ms | sí |
| difícil | Módulo de 1,5 px (50 px) | 10.5 ms | **NO** | 0.6 ms | sí |
| difícil | Sesgado (inclinación) | 3.5 ms | sí | 3.1 ms | sí |
| difícil | Denso: 1000 caracteres a 450 px | 184 ms | **NO** | 12.6 ms | sí |

Arranque del motor de la extensión anterior (cargar e instanciar el WASM de 1 MB): **14 ms**, en cada pestaña que abre.
QR Rápido no tiene ese paso: jsQR es JavaScript y se carga con el overlay.

## QR Rápido de punta a punta (con la extensión cargada)

10 escaneos de un QR de 300 px en una página:

- Botón → overlay con la captura a la vista: mediana **44 ms** (mín. 39, máx. 192).
- Soltar el recuadro → resultado en pantalla: mediana **14 ms** (mín. 12, máx. 28).

## Qué significa

- La lentitud de la extensión anterior no viene del lector: su ZXing lee el mismo recorte igual de rápido o más que jsQR, y
  arranca en unos milisegundos. Viene de su forma de trabajar: cada escaneo abre una pestaña nueva, carga 1,7 MB
  (WASM, fuentes, idiomas) y pasa la captura en base64 por `storage.local`, en disco. QR Rápido evita todo eso.
- ZXing es más robusto que jsQR en los casos difíciles: QR diminutos (módulo de 1,5 px) y QR muy densos.
  Con QR Rápido, esos se leen ampliando la página con Ctrl + rueda antes de recortar (el aviso lo dice).
- El tiempo de punta a punta de la extensión anterior no se midió aquí: Playwright no puede pulsar su botón. Se compara a ojo
  en la prueba con el autor (Tarea 9).

## Tamaño

- QR Rápido: **313 KB**.
- la extensión anterior: **1702 KB**.

## Criterios del diseño

- Botón → overlay < 300 ms: sí (44 ms).
- Soltar → resultado < 150 ms: sí (14 ms).
- Paquete < 400 KB: sí (313 KB).
- Lee todos los QR normales que lee la extensión anterior: sí.
