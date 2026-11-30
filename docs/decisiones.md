# QR Rápido — decisiones, arreglos y pendientes

Lo que se decidió durante la construcción (2026-11-27) y no está en el diseño aprobado. El registro de trabajo original,
paso a paso y con las pruebas de cada tarea, está en [registro-de-trabajo.md](registro-de-trabajo.md).

## Lo que eligió el autor

- **Solo códigos QR**, con jsQR, lo más ligero (nada de códigos de barras ni WASM).
- Activar con el botón o `Alt+Q` (era `Alt+Shift+Q` porque la extensión anterior usaba `Alt+Q`; cambiado el 2026-11-30 a pedido del
  autor, ya sin la extensión anterior), con clic derecho sobre una imagen y pegando o arrastrando una imagen.
- Resultado con el dominio real, Copiar, Abrir y aviso de enlace sospechoso.
- Overlay sobre la página, con una pestaña propia de respaldo cuando no se puede dibujar encima.
- PDF del disco: activa «Permitir el acceso a URLs de archivo».
- Construcción directa (sin subagentes por tarea) y fusión de la rama `v1` en `main`.

**Opción ofrecida y no tomada:** el lector ZXing lee cada recorte igual de rápido y es más robusto (QR
diminutos y muy densos). Cambiarlo costaría 1 MB más. No cambiar sin que el autor lo pida.

## Decisiones de Claude

Cada una con lo que cuesta si estuviera mal.

### Proyecto y pruebas

| Decisión | Por qué | Coste si estuviera mal |
|---|---|---|
| `core.autocrlf=false` en el repo | La huella SHA-256 de `vendor/jsQR.js` se comprueba sobre el archivo; con CRLF cambiaría | Ninguno |
| `bun run test` usa el patrón `tests/unit/*.test.js` | `node --test tests/unit/` falla en Node 24 | Se vería al instante |
| La prueba de red de jsQR permite una sola URL: la de un comentario sobre el algoritmo de Bresenham | Es un comentario, no código | Ninguno |
| Las pruebas e2e cargan una copia de la extensión con `host_permissions` | Playwright no puede pulsar el botón de la barra, que es lo que da `activeTab` | Lo de `activeTab` real se probó a mano (Tarea 9) |
| Esc se manda dentro del overlay (`pulsar_esc`) | El teclado de Playwright se colgaba en un marco que el propio Esc borra | No prueba el teclado de Playwright, que el autor no usa |
| Cada prueba e2e tiene un tope de 2 minutos | Una tanda se colgó en silencio una hora | Ninguno |
| La prueba de texto largo usa 1000 caracteres a 640 px | jsQR no lee QR muy densos y pequeños (eso va al banco) | — |
| El tiempo de punta a punta de la extensión anterior no se midió | No se puede pulsar su botón desde las pruebas | Se comparó a ojo |

### Lectura

| Decisión | Por qué | Coste si estuviera mal |
|---|---|---|
| El segundo intento invierte los píxeles en nuestro código | jsQR 1.4.0 falla con su opción `onlyInvert` | Ninguno: mismo efecto |
| El recorte usa una escala por eje (el diseño decía una sola) | Es exacto también si la captura no tiene la forma de la ventana | Ninguno |
| El tiempo de arranque se mide cuando la captura ya se ve | Medir antes sería optimista | Ninguno |

### Captura y overlay

| Decisión | Por qué | Coste si estuviera mal |
|---|---|---|
| CSP con `connect-src 'none'` (no estaba en el diseño) | El navegador bloquea la red aunque el código lo intentara | Ninguno |
| `web_accessible_resources` solo `overlay.html`, para `<all_urls>`, con dirección dinámica | Es obligatorio para poner el overlay en cualquier página; no da acceso a ninguna | — |
| Mientras el overlay está abierto, la página puede saber que usas QR Rápido | No se puede ocultar un marco que la página contiene; no puede leer la captura | La página sabe que usas la extensión en ese momento |
| Sin `frame-ancestors 'none'` | El overlay debe poder incrustarse en cualquier página | — |
| Hasta 3 reintentos de 1 s ante el límite de 2 capturas por segundo de Chrome | Medido: tras 2 capturas rechaza ~1 s; a veces más | Pulsar muchas veces seguidas puede tardar hasta 3 s |
| Se anota en memoria de sesión el motivo del último respaldo y del último fallo de captura | Para diagnosticar | Dos datos en memoria |
| Si el overlay no confirma en 500 ms y se usa el respaldo, se quita el overlay tardío | Nunca los dos a la vez | Ninguno |
| `esperaConfirmacionMs` se puede cambiar desde las pruebas | Para simular un overlay lento | Un ajuste más en el gancho de pruebas |
| En la pestaña de respaldo, × y Esc vuelven al recorte | Ahí no hay página debajo | Ninguno |

### Panel y aviso de enlaces

| Decisión | Por qué | Coste si estuviera mal |
|---|---|---|
| Esquemas raros (`intent:`, `ms-settings:`) se muestran como texto | El texto nunca tiene «Abrir» | Revisarlo si algún día el texto tiene «Abrir» |
| El dominio real (registrable) va en negrita y lo de delante en gris | En `paypal.com.cuenta-segura.xyz` el sitio real es `cuenta-segura.xyz` | Ninguno |
| Cada marca tiene sus dominios propios; no se incluyen los compartidos (`sharepoint.com`, `amazonaws.com`, `googleusercontent.com`) | Outlook no da aviso falso, y `outlook-verify.sharepoint.com` sí | Una marca con un dominio propio no listado da un aviso de más |
| La marca cuenta aunque vaya pegada a otra palabra, salvo `office` y `apple` (solo como palabra suelta) | `paypalverify` es una trampa; `backoffice` y `pineapple` no | — |
| Aviso de subdominios con 3 partes o más delante del dominio real | `moodle.campus.universidad.example` no avisa | — |
| Aviso propio («recórtala a mano», «no es una imagen») | Pegar o arrastrar algo que no es imagen, o una imagen que no se encuentra | Ninguno |

### Clic derecho

| Decisión | Por qué | Coste si estuviera mal |
|---|---|---|
| Dentro de un iframe, o si la imagen no se encuentra, se pide recortar a mano | `activeTab` no deja entrar en iframes de otros sitios | — |
| La prueba del iframe simula el `frameId` | Playwright no abre el menú contextual | No se comprueba que Chrome lo mande (lo garantiza su API) |

## Arreglos que salieron de las revisiones

- **Revisión automática de seguridad:**
  - la captura se entrega una sola vez y se borra al instante;
  - una copia del overlay montada por la página no recibe la captura ni cierra el verdadero;
  - los mensajes y las mediciones se validan;
  - antes de cada captura se comprueba que la pestaña siga activa;
  - acortadores con subdominio y descargas disfrazadas (`.ex%65`, `app.apk/`, `?archivo=app.apk`);
  - pruebas de «cero red» más estrictas (jsQR revisado entero, `vendor/` con lista exacta).
- **Revisión final (independiente), 4 importantes:**
  1. Tras recargar con el overlay abierto, el botón no hacía nada.
  2. Un doble clic en el ícono hacía aparecer y desaparecer el overlay y abría respaldos con un mensaje falso.
  3. «Riesgo alto» falso en Outlook / Office 365 y en sitios institucionales con varios subdominios.
  4. Overlay tapado por un video a pantalla completa o una ventana modal: ahora va a la pestaña de respaldo.
- **Prueba del autor y de Claude (Tarea 9):** con el zoom de dos dedos del touchpad el overlay se ampliaba otra vez.
  Ahora va a la pestaña de respaldo. (La revisión final lo había dejado como «no juzgado»: resultó real.)

## Pendientes menores: resueltos el 2026-11-30

Los 6 detalles que la revisión final dejó para después, arreglados a pedido del autor («arregla los 6 detalles
pendientes»), cada uno con su prueba escrita antes y vista fallar:

| # | Lo que pasaba | Arreglo | Prueba |
|---|---|---|---|
| 1 | La CSP no tenía `default-src`: imágenes, estilos, fuentes y formularios externos no estaban bloqueados | `default-src 'none'`, con lo justo para lo propio (imágenes de la extensión y `data:`/`blob:` para la captura) | `csp_bloquea_lo_externo`: bloquea una imagen y una hoja de estilos de fuera, y el uso normal no da ninguna infracción |
| 2 | Una página podía recortar, enmascarar, girar o encoger el overlay; el marco delegaba `clipboard-read` sin usarlo | El iframe empieza con `all: initial` y fija `clip-path`, `mask`, `scale`, `rotate`, `translate`, `zoom`, `min-*`, `contain` y `outline`; solo `clipboard-write` | `css_que_recorta` (página `tapa-iframes.html`) |
| 3 | Sin aviso: una captura que no cabía ni en JPEG (el botón no hacía nada) y una imagen pegada que Chrome no abre (HEIC, SVG, dañada) | Pestaña de respaldo con el motivo «grande» y su explicación; aviso «No pude abrir esa imagen» en el overlay y en el respaldo | unitarias de `sesion.js`; `captura_demasiado_grande`, `imagen_que_no_abre`, `imagen_que_no_abre_en_respaldo` |
| 4 | `paypal-verificacion.xyz` no avisaba; `a.exe%00` y `a.exe;x` no contaban como descarga | Señal nueva «marca-en-nombre» (alto): la marca mezclada con otras palabras en el nombre del sitio. La marca sola con otro país (`amazon.com.mx`) y los dominios de la marca (`googleapis.com`, `facebookmail.com`) no avisan. El nombre del archivo se corta en un nulo, en un «;» y en espacios finales | 3 unitarias de `riesgo.js` |
| 5 | Clic derecho: con la imagen repetida u oculta podía elegir la copia equivocada; el aviso decía «otro sitio» aunque el iframe fuera del mismo | Se elige la copia que está a la vista, o la primera visible; aviso «dentro de un recuadro incrustado» | `imagen_repetida_elige_la_visible`, `aviso_iframe_neutro` |
| 6 | Si el sistema cancelaba el puntero a mitad de arrastre, el recuadro quedaba colgado | `pointercancel` y `lostpointercapture` lo descartan | `puntero_cancelado` |

De paso:
- se encontró y quitó de git `solo.tmp.py`, un script temporal de pruebas que se había colado en la Tarea 9 (ahora
  `*.tmp.py` está en `.gitignore`);
- una sustitución dejó un byte nulo real en `riesgo.js`: se cambió por el texto `'\0'`, y una prueba nueva rechaza
  bytes nulos en los archivos de la extensión.

**Ya no queda ningún pendiente menor.**

## Publicación en GitHub (2026-11-30)

El autor pidió publicarlo como **proyecto personal**, público y con licencia MIT:

- El historial se reescribió antes de subirlo para quitar las referencias a su trabajo: los QR y las pruebas usan
  ahora `www.universidad.example` (un dominio reservado para ejemplos) y las capturas viejas se quitaron de todos los
  commits y se volvieron a generar. El historial original quedó respaldado fuera del repositorio.
- La lista de marcas del aviso de enlaces ya no incluye una institución que no era una marca pública.
- Los commits llevan el correo anónimo de GitHub del autor, no su correo personal.
- `LICENSE` (MIT) y la licencia de jsQR (Apache-2.0) en `extension/vendor/jsQR.LICENSE`.
- Portada del README (`docs/portada.jpg`, 1280×640): ilustración con IA (Gemini, elegida por el autor entre dos) con el
  nombre y la frase puestos encima en HTML, porque la IA no escribe bien el texto. Debajo, tres capturas de la app.

Dos arreglos que salieron al repetir las pruebas antes de publicar:

| Lo que pasaba | Arreglo |
|---|---|
| La prueba de pantalla al 150 % nunca la midió bien: Playwright simulaba la escala solo en la página y no en el marco de la extensión (otro proceso), y la prueba pasaba porque el recorte salía más grande. Con el QR nuevo, ese recorte alcanzaba otro QR | La tanda al 150 % corre sin simulación, con la escala real del navegador (`--force-device-scale-factor`). Comprobado que ahora falla si se rompe la escala del recorte |
| Chromium a veces no puede copiar la pantalla («image readback failed») y se abría el respaldo con un mensaje que no correspondía | Se reintenta como el límite de capturas, con 150 ms de espera (prueba unitaria nueva) |

Además, la limpieza entre pruebas cierra también las pestañas que abre la extensión.

## Casos que la revisión final dejó sin juzgar

- QR densos o diminutos que jsQR no lee: elección de motor del autor (ver arriba).
- Una página maliciosa podría imitar el panel encima del overlay; no puede leer la pantalla.
- QR dibujados en un `<canvas>` o como fondo: se leen recortando.
- Pulsar el botón en la propia pestaña de respaldo abre otra igual: inocuo.
- El visor de PDF con el permiso real: probado por los dos caminos (overlay o respaldo) en la Tarea 9.

## Cómo quedó probado

65 pruebas unitarias y 50 en el navegador, en verde el 2026-11-30 (58 y 42 el 2026-11-27). El autor probó en su Chrome y su Brave
el botón, `Alt+Shift+Q`, el clic derecho y `Win+Shift+S` + `Ctrl+V`; el resto está en `tests/e2e/test_tarea9.py`.
Números: [banco-resultados.md](banco-resultados.md).
