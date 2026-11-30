# QR Rápido

![QR Rápido: lee los códigos QR de tu pantalla al instante, sin internet](docs/portada.jpg)

Extensión de Chrome que lee códigos QR de la pantalla al instante, sin internet. Hecha para reemplazar a la extensión anterior, que
lee bien pero tarda: cada escaneo abría una pestaña nueva y cargaba 1,7 MB. QR Rápido dibuja el recorte encima de la
página y pesa 322 KB. Medido: 44 ms hasta ver el recorte y 14 ms hasta el resultado (`docs/banco-resultados.md`).

## Instalar (Chrome y Brave)

1. Abre `chrome://extensions` (en Brave, `brave://extensions`).
2. Activa **Modo de desarrollador** (arriba a la derecha).
3. Descarga este repositorio (botón **Code → Download ZIP**, y descomprímelo) o clónalo. Pulsa **Cargar descomprimida**
   y elige su carpeta `extension`.
4. En la tarjeta de QR Rápido, pulsa **Detalles** y activa **Permitir el acceso a URLs de archivo**. Sin esto no puede
   leer QR de archivos abiertos desde tu disco, como una factura en PDF.
5. Opcional: fija el ícono en la barra (el alfiler del menú de extensiones).

No se actualiza sola: si cambia el código, vuelve a `chrome://extensions` y pulsa el botón de recargar de la tarjeta.

## Cómo se ve

| Recortar | Resultado | Enlace sospechoso |
|---|---|---|
| ![La pantalla congelada con el recuadro sobre el QR](docs/capturas/claro-2-recortando.png) | ![El panel con el sitio, Copiar y Abrir](docs/capturas/claro-3-enlace.png) | ![Aviso de riesgo alto con el sitio real en negrita](docs/capturas/claro-5-alto.png) |

Arrastras un recuadro sobre el código y, al soltar, aparece lo que trae. Si es un enlace, el sitio real va en negrita:
en `paypal.com.cuenta-segura.xyz` el sitio es `cuenta-segura.xyz`, no PayPal.

## Usar

- **Botón o `Alt+Q`:** la pantalla se congela y se oscurece. Arrastra un recuadro sobre el QR.
  El atajo se cambia en `chrome://extensions/shortcuts` (en Brave, `brave://extensions/shortcuts`).
- **Clic derecho sobre una imagen → Leer QR de esta imagen:** lo lee sin recortar.
- **`Ctrl+V` con el recorte abierto:** lee una imagen copiada, por ejemplo una captura hecha con `Win+Shift+S`.
  También puedes arrastrar un archivo de imagen.
- **`Esc`** o clic derecho: salir.

El resultado muestra el contenido con **Copiar**. Si es un enlace, muestra el sitio real en negrita y avisa si algo
huele a engaño: dirección IP, letras de otros alfabetos que imitan a las normales, enlace acortado, conexión sin cifrar,
una «@» en la dirección, descarga de un programa o el nombre de una marca delante de otro sitio. Con riesgo alto,
**Abrir** pide un segundo clic. Un código que intenta ejecutar algo (`javascript:`…) nunca se puede abrir.

A veces no se puede dibujar encima de la página: un PDF que no lo permite, las páginas internas de Chrome y la tienda,
un video a pantalla completa, una ventana emergente abierta, o la página ampliada con dos dedos en el touchpad.
Entonces QR Rápido abre una pestaña propia con la captura para recortar. Si Chrome no deja ni capturar, muestra una
zona para pegar una imagen.

### Si un QR no se lee

Recorta más ajustado alrededor del código o **amplía la página con Ctrl + rueda** y vuelve a intentarlo. jsQR, el lector
que usa, necesita unos 6 píxeles por cuadrito en QR muy densos (con mucho texto) y no lee QR diminutos que la extensión anterior sí lee.

## Privacidad y permisos

- **Nada sale de tu computadora.** No hay conexión a internet de ningún tipo. Además, el navegador bloquea todo lo
  externo en las páginas de la extensión: conexiones, imágenes, estilos, fuentes y formularios (`default-src 'none'`).
  Las pruebas comprueban que no se pide nada a internet.
- Permisos: `activeTab` (solo la pestaña donde pulsas, y solo en ese momento), `scripting` (para poner el recorte),
  `contextMenus` (el clic derecho) y `storage` (solo en memoria). No pide ver tus pestañas ni todos los sitios.
- La captura vive en memoria: pasa al recorte y se borra en el acto. Nunca se guarda en disco ni hay historial.

## Qué no hace

Códigos de barras de productos (EAN, Code128…), varios QR a la vez, historial, generar QR, otros idiomas.

## Para desarrollar

- Pruebas unitarias (65): `bun run test`.
- Pruebas en el navegador (50, Chromium de Playwright sin ventana). Primero se generan los QR, el PDF y el video de
  prueba, que no van en git:
  ```
  node tests/e2e/generar-fixtures.mjs
  python tests/e2e/generar-medios.py
  ```
  y después `python tests/e2e/test_overlay.py`, `test_lectura.py`, `test_respaldo.py`, `test_menu.py` y `test_tarea9.py`
  (PDF, video, Outlook y zoom del touchpad). Cada prueba tiene un tope de 2 minutos.
- Banco contra ZXing: `node bench/preparar.mjs && python bench/correr.py`. Necesita la extensión anterior instalada en Chrome, porque
  copia su lector de ahí; si ya no está, los resultados medidos siguen en `docs/banco-resultados.md`.
- Capturas para revisar a ojo: `python tests/e2e/capturas.py` y `capturas_respaldo.py` → `docs/capturas/`.
- Diseño y plan: `docs/superpowers/` (al final del diseño, lo que cambió después de aprobarlo).
- **Decisiones y arreglos:** [`docs/decisiones.md`](docs/decisiones.md), y el registro de trabajo
  original en [`docs/registro-de-trabajo.md`](docs/registro-de-trabajo.md).
- jsQR 1.4.0 (Apache-2.0) va copiado en `extension/vendor/` con su huella; `bun run vendorizar` lo vuelve a copiar.

## Licencia

[MIT](LICENSE). Incluye jsQR 1.4.0 (Apache-2.0), con su licencia en `extension/vendor/jsQR.LICENSE`.
