# QR Rápido

Extensión de Chrome que lee códigos QR de la pantalla al instante, sin internet. Hecha para reemplazar a la extensión anterior, que
lee bien pero tarda: cada escaneo abría una pestaña nueva y cargaba 1,7 MB. QR Rápido dibuja el recorte encima de la
página y pesa 313 KB. Medido: 40 ms hasta ver el recorte y 14 ms hasta el resultado (`docs/banco-resultados.md`).

## Instalar (Chrome y Brave)

1. Abre `chrome://extensions` (en Brave, `brave://extensions`).
2. Activa **Modo de desarrollador** (arriba a la derecha).
3. Pulsa **Cargar descomprimida** y elige la carpeta `D:\PROJECT\qr-rapido\extension`.
4. En la tarjeta de QR Rápido, pulsa **Detalles** y activa **Permitir el acceso a URLs de archivo**. Sin esto no puede
   leer QR de archivos abiertos desde tu disco, como una factura en PDF.
5. Opcional: fija el ícono en la barra (el alfiler del menú de extensiones).

No se actualiza sola: si cambia el código, vuelve a `chrome://extensions` y pulsa el botón de recargar de la tarjeta.

## Usar

- **Botón o `Alt+Shift+Q`:** la pantalla se congela y se oscurece. Arrastra un recuadro sobre el QR.
  El atajo se cambia en `chrome://extensions/shortcuts` (la extensión anterior usa `Alt+Q`; si la quitas, puedes usar ese).
- **Clic derecho sobre una imagen → Leer QR de esta imagen:** lo lee sin recortar.
- **`Ctrl+V` con el recorte abierto:** lee una imagen copiada, por ejemplo una captura hecha con `Win+Shift+S`.
  También puedes arrastrar un archivo de imagen.
- **`Esc`** o clic derecho: salir.

El resultado muestra el contenido con **Copiar**. Si es un enlace, muestra el sitio real en negrita y avisa si algo
huele a engaño: dirección IP, letras de otros alfabetos que imitan a las normales, enlace acortado, conexión sin cifrar,
una «@» en la dirección, descarga de un programa o el nombre de una marca delante de otro sitio. Con riesgo alto,
**Abrir** pide un segundo clic. Un código que intenta ejecutar algo (`javascript:`…) nunca se puede abrir.

En el visor de PDF de Chrome, en sus páginas internas y en la tienda no se puede dibujar encima: QR Rápido abre una
pestaña propia con la captura para recortar, o una zona para pegar una imagen.

### Si un QR no se lee

Recorta más ajustado alrededor del código o **amplía la página con Ctrl + rueda** y vuelve a intentarlo. jsQR, el lector
que usa, necesita unos 6 píxeles por cuadrito en QR muy densos (con mucho texto) y no lee QR diminutos que la extensión anterior sí lee.

## Privacidad y permisos

- **Nada sale de tu computadora.** No hay conexión a internet de ningún tipo; el navegador además la bloquea
  (`connect-src 'none'`).
- Permisos: `activeTab` (solo la pestaña donde pulsas, y solo en ese momento), `scripting` (para poner el recorte),
  `contextMenus` (el clic derecho) y `storage` (solo en memoria). No pide ver tus pestañas ni todos los sitios.
- La captura vive en memoria: pasa al recorte y se borra en el acto. Nunca se guarda en disco ni hay historial.

## Qué no hace

Códigos de barras de productos (EAN, Code128…), varios QR a la vez, historial, generar QR, otros idiomas.

## Para desarrollar

- Pruebas: `bun run test` (Node) y `python tests/e2e/test_overlay.py`, `test_lectura.py`, `test_respaldo.py`,
  `test_menu.py` (Chromium de Playwright, sin ventana). Antes: `node tests/e2e/generar-fixtures.mjs`.
- Banco contra ZXing: `node bench/preparar.mjs && python bench/correr.py` (necesita la extensión anterior instalada en Chrome).
- Capturas para revisar a ojo: `python tests/e2e/capturas.py` y `capturas_respaldo.py` → `docs/capturas/`.
- Diseño y plan: `docs/superpowers/`.
- jsQR 1.4.0 (Apache-2.0) va copiado en `extension/vendor/` con su huella; `bun run vendorizar` lo vuelve a copiar.
