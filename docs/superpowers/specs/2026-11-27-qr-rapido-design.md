# QR Rápido — diseño

Fecha: 2026-11-27. Proyecto nuevo en `D:\PROJECT\qr-rapido`.

## Por qué

El autor usa **la extensión anterior** (Chrome y Brave) para leer códigos QR que ve en la pantalla, y le resulta lenta.
La auditoría del 2026-11-27 (código leído en el disco) mostró que la extensión anterior es segura pero lenta por cinco causas:

1. En Windows no existe `BarcodeDetector` (medido: Chromium 156 / Win32 → `undefined`), así que siempre usa ZXing en WASM (1 MB).
2. Llama a ZXing con las opciones más caras: `tryHarder`, `tryRotate`, `tryInvert`, `tryDownscale`, hasta 32 símbolos, todos los formatos.
3. Corre ZXing aunque el detector nativo ya haya encontrado el código.
4. Cada escaneo abre una pestaña nueva que carga 1,8 MB (WASM, fuentes IBM Plex 250 KB, `i18n.js` 150 KB, `cropper.js` 77 KB).
5. La captura viaja como JPEG en base64 por `chrome.storage.local` (en disco) y se lee de vuelta.

QR Rápido hace lo que el autor usa de la extensión anterior, sin esos costes.

## Lo que eligió el autor

- **Solo códigos QR.** Nada de códigos de barras (EAN, Code128…). Motor: **jsQR**, sin WASM.
- **Formas de activarla:** recortar con el ratón sobre la pantalla; clic derecho sobre una imagen; pegar (Ctrl+V) o arrastrar una imagen.
  No quiso «un clic y busca en toda la pantalla».
- **Resultado:** mostrar el contenido con el dominio real, botones Copiar y Abrir, y **aviso de enlace sospechoso** antes de abrir.
- **Arquitectura: overlay sobre la página, con respaldo a una pestaña propia ligera** cuando Chrome no deja inyectar
  (visor de PDF, `chrome://`, Chrome Web Store, páginas internas).
- **PDF del disco:** los abre desde el disco y **activará «Permitir el acceso a URLs de archivo»** de la extensión en
  `chrome://extensions` (respuesta del 2026-11-27). Sin ese interruptor Chrome no deja capturar ni inyectar en `file://`:
  el propio código de la extensión anterior tiene un aviso para ese caso (`isAllowedFileSchemeAccess`).

## Objetivos

- Rápida, medido en esta PC: de soltar el recuadro a ver el resultado **< 150 ms** con un QR normal, y de pulsar el botón a ver el
  overlay **< 300 ms**. Comparado contra la extensión anterior con el mismo QR (ver «Pruebas»).
- Ligera: todo el paquete **< 400 KB** (jsQR pesa unos 250 KB de eso).
- Funciona en el Chrome y el Brave del autor, cargada como extensión descomprimida.
- En español.

## Lo que no hace (fuera de esta versión)

Códigos de barras 1D, varios QR a la vez en un mismo recorte, historial de escaneos, generador de QR, otros idiomas,
publicación en la Chrome Web Store, Firefox, móvil, interpretar Wi-Fi/vCard/eventos (se muestran como texto).

## Lo que la haría un fracaso aunque funcione

- Cualquier conexión de red. Ni telemetría, ni analytics, ni «buscar actualizaciones», ni descargar la imagen del clic derecho.
- Pedir `tabs`, `<all_urls>` o `host_permissions` en el manifiesto. (El acceso a `file://` llega solo por el interruptor que
  activa el autor, y aun así la extensión solo actúa cuando él la llama.)
- Inyectar algo en una página sin que el autor haya pulsado el botón, el atajo o el menú.
- Guardar capturas de pantalla en disco.
- Ser más lenta que la extensión anterior en algún caso común.
- Abrir un enlace sin que el autor pulse «Abrir».

## Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **A · Overlay sobre la página** | Lo más rápido: no abre pestaña ni carga nada pesado | Chrome no deja inyectar en el visor de PDF, `chrome://`, la tienda |
| **B · Todo dentro del popup de la extensión** | Mínimos permisos | El popup mide ~800×600 y se cierra al perder el foco: no permite recortar sobre la pantalla, que es lo que pidió |
| **C · Pestaña propia ligera** | Funciona en todas las páginas, PDF incluidos | Paga abrir pestaña y mover la captura: más lenta que A |
| **A + C** (elegido por el autor) | Instantánea casi siempre, nunca se queda sin escanear | Dos caminos que mantener |

B se descartó porque no permite el recorte sobre la pantalla.
El límite del PDF está documentado en el foro de chromium-extensions: el visor de PDF es un componente privilegiado y los
content scripts no entran.

## Cómo funciona

### Permisos (`manifest.json`, MV3)

`activeTab`, `scripting`, `contextMenus`, `storage`. Nada más: sin `tabs`, sin `host_permissions`, sin `content_scripts` declarados.
`storage` se usa **solo** con `chrome.storage.session` (en memoria, se borra al cerrar el navegador). Nunca `storage.local`.
CSP de las páginas de la extensión: `script-src 'self'; object-src 'self'` (sin `wasm-unsafe-eval`).
`web_accessible_resources`: solo `overlay.html` (y lo que cargue), con `use_dynamic_url: true`.

### Activar: botón, atajo `Alt+Shift+Q` o clic derecho

`Alt+Q` lo usa la extensión anterior; si el autor la quita, puede cambiar el atajo en `chrome://extensions/shortcuts`.

1. El service worker toma la captura de la pestaña visible con `chrome.tabs.captureVisibleTab` **antes** de dibujar nada, para que
   el overlay no salga en la captura. Formato: PNG; si la medición muestra que PNG rompe el objetivo de < 300 ms (pantallas 1440p/4K
   con escala), JPEG calidad 92. La guarda en `chrome.storage.session` bajo la pestaña (tope de unos 10 MB: otra razón para JPEG
   si hace falta).
2. Inyecta con `chrome.scripting.executeScript` un script mínimo que solo añade el marco del overlay (abajo).
3. **El éxito se confirma, no se supone:** el overlay avisa al service worker cuando está listo. Si no avisa en 500 ms, o la
   inyección dio error → respaldo: abre `scanner.html` en una pestaña nueva junto a la actual. Si también falló la captura
   (`chrome://`, la tienda), la pestaña abre vacía, lista para pegar o arrastrar.
4. En una página `file://` sin el interruptor de archivos activado, la pestaña de respaldo explica cómo activarlo, con el enlace a
   `chrome://extensions/?id=<id>`.

Un PDF servido por http(s) puede ir por el overlay si Chrome deja inyectar en el documento que contiene el visor: está bien, la
captura ya tiene los píxeles del PDF. El respaldo es para cuando no se puede.

### Overlay: un marco propio de la extensión sobre la página

- El script inyectado añade un `<iframe>` a pantalla completa que carga `overlay.html` de la extensión
  (`web_accessible_resources` con `use_dynamic_url: true`, para que una página no pueda detectar la extensión por una dirección fija).
- **Muestra la captura congelada**, oscurecida, no la página en vivo: con un video, un carrusel o un GIF, lo que se recuadra es
  exactamente lo que se lee. La página no puede leer el contenido del marco (otro origen), así que la captura no queda a su alcance.
- La captura vive en el marco (leída de `storage.session`), no en la memoria del service worker, que Chrome cierra tras ~30 s sin
  eventos. Recortar despacio no pierde nada.
- Cursor en cruz; arrastrar dibuja el recuadro; al soltar se decodifica ahí mismo y el panel de resultado aparece en el marco.
- Esc o clic derecho cancela y quita el marco. Ctrl+V con el overlay abierto escanea la imagen del portapapeles; soltar un archivo
  de imagen arrastrado, también.
- Sin fuentes web (fuentes del sistema). jsQR se carga en el marco (contexto de la extensión), nunca en la página.

### Decodificar (módulo compartido por el overlay y la pestaña de respaldo)

- Recorta la captura con un `canvas` según el recuadro. La escala se mide, no se supone:
  `escala = anchoCaptura / anchoVentanaCSS` (cubre pantallas HiDPI y el zoom del navegador).
- jsQR 1.4.0 (Apache-2.0), copiado localmente desde npm con su SHA-256 anotado. Sin segundo motor: el autor eligió solo QR y lo
  más ligero. Intentos, en orden, parando en el primero que lee:
  1. `inversionAttempts: "dontInvert"`;
  2. `"onlyInvert"` (QR blanco sobre negro);
  3. ampliado ×3 y con el contraste estirado (para QR pequeños o pálidos).
- Si el recorte es pequeño (lado < 200 px) se amplía ×2 ya desde el primer intento; si es grande (lado > 1500 px), se reduce.
- Devuelve el texto o «no se encontró un QR», con una pista: recortar más ajustado o ampliar la página con Ctrl+rueda.

### Clic derecho sobre una imagen

Menú «Leer QR de esta imagen» (`contexts: ["image"]`). Sin red, y en este orden: se inyecta un script que busca el elemento por
`srcUrl` y lo desplaza a la vista si hace falta; se esperan dos cuadros para que la página se vuelva a pintar; se captura; y se
recorta al rectángulo de la imagen como si el autor lo hubiera dibujado. Se muestra el resultado en el overlay.
Límites aceptados, con su mensaje («Recórtalo a mano con Alt+Shift+Q»):
- la imagen está dentro de un iframe de otro dominio (anuncios, embebidos), donde `activeTab` no deja inyectar;
- la imagen se ve tan pequeña que no se lee.

### Pegar y arrastrar

Funcionan los archivos de imagen arrastrados desde el disco y las imágenes pegadas con Ctrl+V (por ejemplo tras Win+Shift+S o
«Copiar imagen»). Si se arrastra una imagen desde otra página y llega solo su dirección (`text/uri-list`), no se descarga
(sería red): el mensaje dice «Haz clic derecho en la imagen → Leer QR de esta imagen, o cópiala y pégala con Ctrl+V».

### Pestaña de respaldo (`scanner.html`)

Muestra la captura a pantalla completa para recortar igual que en el overlay, o un área para pegar/arrastrar si no hay captura.
Mismo panel de resultado y mismo módulo de decodificación. Al cerrar la pestaña o el overlay, la captura se borra de
`storage.session`.

### Panel de resultado

- **Enlace web:** el dominio real grande y resaltado, la dirección completa debajo, el aviso si lo hay, y botones Copiar y Abrir.
  Abrir abre una pestaña nueva (`noopener`). Con aviso de riesgo alto, Abrir pide una confirmación.
- **Esquemas peligrosos** (`javascript:`, `data:`, `file:`, `blob:`, `vbscript:`): se muestran como texto y Abrir no aparece.
- **Cualquier otro contenido:** el texto completo con Copiar.
- **Sin QR:** «No se encontró un código QR» y la opción de volver a recortar.

### Aviso de enlace sospechoso (local, propio)

Reglas propias, escritas desde cero (el `linkcheck.js` de la extensión anterior no tiene licencia abierta). Se apoyan en `new URL()`, que ya
convierte IPs en decimal o hexadecimal a la forma normal y los dominios con letras no latinas a `xn--`:

- dirección IP en vez de dominio;
- dominio en `xn--` (letras que imitan a las latinas);
- acortador conocido (lista corta: bit.ly, tinyurl.com, t.co, goo.gl, cutt.ly, is.gd, rb.gy, ow.ly, shorturl.at, qrco.de…);
- `http:` sin cifrar;
- usuario o `@` dentro de la dirección (`https://banco.com@otro.sitio/`);
- archivo descargable peligroso al final de la ruta (`.apk`, `.exe`, `.msi`, `.bat`, `.ps1`, `.scr`, `.jar`…);
- dominio con demasiados subdominios, o con el nombre de una marca conocida en un subdominio (`paypal.com.cuenta-segura.xyz`).

Niveles: sin señales («sin señales de riesgo», nunca «seguro»), precaución, alto. Cada señal se explica en una línea.

## Pruebas

- **Unitarias** (Node, `node --test`, sin dependencias): las reglas del aviso de enlaces y el cálculo del recorte y la escala.
- **Rendimiento:** una página local de banco que decodifica el mismo recorte con jsQR (nuestra configuración) y con el ZXing WASM
  de la extensión anterior con sus opciones (copiado de la carpeta instalada, solo para medir). Más el cronómetro de extremo a extremo dentro de
  la extensión (marcas de tiempo en el service worker y el overlay).
- **Lectura:** con el mismo juego de imágenes, QR Rápido debe leer **todos** los QR normales que lee la extensión anterior (nítidos, de tamaño
  razonable, con margen). En los difíciles (diminutos, con perspectiva fuerte, dañados) puede fallar, pero siempre con la pista
  de qué hacer. Se anota cuántos lee cada una.
- **En el navegador real** (Chrome y Brave del autor, o Chromium con la extensión cargada): QR grande, pequeño, invertido,
  inclinado, dentro de una imagen de una página, en un video o GIF (la captura congelada), en un PDF del disco con el interruptor
  activado y sin él (mensaje), en un PDF de la web (overlay o respaldo, los dos valen), en `chrome://extensions` (respaldo vacío),
  imagen dentro de un iframe de otro dominio (mensaje), recorte lento de más de 30 s, con escala de Windows distinta de 100 % y
  con zoom del navegador.
- No hay generador de QR instalado (ni `segno` ni `qrcode` de Python, ni `qrcode` de Node): las imágenes de prueba se generan con
  uno que se instale para eso o se toman de las pruebas del propio jsQR.

## Decisiones de Claude, no del autor (tras la revisión del diseño)

Un revisor leyó la primera versión sin contexto y señaló ocho puntos. Estos los resolvió Claude; el autor puede cambiarlos:

1. El overlay muestra la **captura congelada** dentro de un marco de la extensión, no la página en vivo (video, GIF, carrusel).
2. La captura vive en `storage.session` y en el marco, no en la memoria del service worker, que Chrome cierra a los ~30 s.
3. La inyección se da por buena solo si el overlay confirma en 500 ms; si no, respaldo.
4. Un PDF de la web puede ir por el overlay si Chrome lo deja: los dos caminos valen.
5. PNG por defecto; JPEG 92 si la medición lo pide.
6. Sin segundo motor; un tercer intento de jsQR ampliado y con contraste. Umbral: leer todos los QR normales que lee la extensión anterior.
7. Arrastrar desde otra página no descarga la imagen: mensaje con la alternativa.
8. Clic derecho en una imagen dentro de un iframe de otro dominio: mensaje «recórtalo a mano».

Además: nombre «QR Rápido», carpeta `D:\PROJECT\qr-rapido`, atajo `Alt+Shift+Q`, solo en español.

## Lo que queda al constructor

Estructura de archivos, estilos del overlay y del panel, ícono, textos exactos, cómo se mide el tiempo, y cómo se automatizan
las pruebas en el navegador.

## Cambios después de la aprobación

Lo de arriba es el diseño tal como se aprobó. Esto cambió al construirlo, probarlo y revisarlo; el detalle y el
porqué de cada punto están en [docs/decisiones.md](../../decisiones.md).

- **Escala del recorte:** una por eje (`captura.ancho / ventana.ancho` y `captura.alto / ventana.alto`), no una sola.
- **CSP:** `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'none';
  object-src 'none'; base-uri 'none'; form-action 'none'` (desde el 2026-11-30).
- **`web_accessible_resources`:** solo `overlay.html`.
- **La pestaña de respaldo se abre también** con un video a pantalla completa, con una ventana modal abierta
  (`<dialog>` con `showModal()`) y con el zoom de dos dedos del touchpad (`visualViewport.scale ≠ 1`). En esos casos el
  overlay quedaría tapado o se vería ampliado dos veces. `inject.js` devuelve `'no-montado'` y el service worker abre el
  respaldo al instante.
- **La captura:** se entrega al overlay una sola vez y se borra de `storage.session` en ese momento. Antes de cada
  captura se comprueba que la pestaña siga activa. Ante el límite de 2 capturas por segundo de Chrome se reintenta hasta
  3 veces, con 1 s entre intentos.
- **Recargar y doble clic:** al recargar la página se olvida el estado del overlay (`tabs.onUpdated`), y un segundo
  pulso mientras el overlay se abre se ignora.
- **Mensajes:** el service worker solo acepta los del overlay y del respaldo, y valida las mediciones.
- **Aviso de enlaces:** cada marca tiene sus dominios propios (Outlook / Office 365 no dan aviso falso), y los
  subdominios se cuentan delante del dominio real (3 o más avisan). El panel muestra el dominio real en negrita.
- **Clic derecho:** si la imagen no se encuentra, el overlay pide recortarla a mano, igual que dentro de un iframe.
  Si la misma imagen está varias veces, se elige la que está a la vista (2026-11-30).
- **Atajo:** `Alt+Q` desde el 2026-11-30 (la extensión anterior, que lo usaba, ya no está).
- **Banco:** desde el 2026-11-30 compara jsQR con `zxing-wasm` de npm (`bench/correr.py`), sin depender de otra extensión.
- **2026-11-30:** el iframe empieza con `all: initial`; nueva señal «marca-en-nombre» (`paypal-verificacion.xyz`); la
  captura demasiado grande abre el respaldo con el motivo `grande`; una imagen que Chrome no abre da un aviso; un
  puntero cancelado descarta el recorte.
