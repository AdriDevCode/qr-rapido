# QR Rápido

![QR Rápido: reads the QR codes on your screen instantly, offline](docs/portada.en.jpg)

<p align="center"><b>English</b> · <a href="README.md">Español</a></p>

Chrome extension that reads QR codes on your screen instantly, offline. It draws the crop box on top of the page,
without opening new tabs, and weighs 322 KB. Measured: 39 ms until the crop box appears and 14 ms until the result
(`docs/banco-resultados.md`).

The extension's interface is in Spanish. Below, each Spanish label appears with what it means.

## Install (Chrome and Brave)

1. Open `chrome://extensions` (in Brave, `brave://extensions`).
2. Turn on **Developer mode** (top right).
3. Download this repository (**Code → Download ZIP**, then extract it) or clone it. Click **Load unpacked** and choose
   its `extension` folder.
4. On the QR Rápido card, click **Details** and turn on **Allow access to file URLs**. Without it, it cannot read QR
   codes in files opened from your disk, such as a PDF invoice.
5. Optional: pin the icon to the toolbar (the pin in the extensions menu).

It does not update itself: when the code changes, go back to `chrome://extensions` and click the reload button on the
card.

## What it looks like

| Crop | Result | Suspicious link |
|---|---|---|
| ![The frozen screen with the box over the QR code](docs/capturas/claro-2-recortando.png) | ![The panel with the site, Copy and Open](docs/capturas/claro-3-enlace.png) | ![High-risk warning with the real site in bold](docs/capturas/claro-5-alto.png) |

Drag a box over the code and, when you let go, its content appears. If it is a link, the real site is in bold: in
`paypal.com.cuenta-segura.xyz` the site is `cuenta-segura.xyz`, not PayPal.

## Use

- **Button or `Alt+Q`:** the screen freezes and darkens. Drag a box over the QR code.
  Change the shortcut in `chrome://extensions/shortcuts` (in Brave, `brave://extensions/shortcuts`).
- **Right-click an image → «Leer QR de esta imagen»** (Read QR from this image): reads it without cropping.
- **`Ctrl+V` while the crop box is open:** reads a copied image, for example a screenshot taken with `Win+Shift+S`.
  You can also drag an image file onto it.
- **`Esc`** or right-click: exit.

The result shows the content with **Copiar** (Copy). If it is a link, it shows the real site in bold and warns you when
something looks like a scam: an IP address, letters from other alphabets that imitate normal ones, a shortened link,
an unencrypted connection, an «@» in the address, a program download, or a brand name placed in front of another site.
With high risk, **Abrir** (Open) asks for a second click. A code that tries to run something (`javascript:`…) can never
be opened.

Sometimes it cannot draw on top of the page: a PDF that does not allow it, Chrome's internal pages and the Web Store, a
full-screen video, an open pop-up dialog, or a page zoomed with two fingers on the touchpad. Then QR Rápido opens a tab
of its own with the capture, to crop there. If Chrome does not even allow a capture, it shows an area to paste an
image.

### If a QR code is not read

Crop tighter around the code or **zoom the page with Ctrl + wheel** and try again. jsQR, the reader it uses, needs about
6 pixels per module in very dense QR codes (with a lot of text).

## Privacy and permissions

- **Nothing leaves your computer.** There is no internet connection of any kind. On top of that, the browser blocks
  everything external in the extension's pages: connections, images, styles, fonts and forms (`default-src 'none'`).
  The tests check that nothing is requested from the internet.
- Permissions: `activeTab` (only the tab where you click, and only at that moment), `scripting` (to show the crop box),
  `contextMenus` (the right-click) and `storage` (in memory only). It does not ask to see your tabs or all sites.
- The capture lives in memory: it goes to the crop box and is deleted right away. It is never saved to disk, and there
  is no history.

## What it does not do

Product barcodes (EAN, Code128…), several QR codes at once, history, generating QR codes, other languages.

## Development

- Unit tests (65): `bun run test`.
- Browser tests (50, Playwright's Chromium, headless). First generate the test QR codes, PDF and video, which are not in
  git:
  ```
  node tests/e2e/generar-fixtures.mjs
  python tests/e2e/generar-medios.py
  ```
  then `python tests/e2e/test_overlay.py`, `test_lectura.py`, `test_respaldo.py`, `test_menu.py` and `test_tarea9.py`
  (PDF, video, Outlook and touchpad zoom). Each test has a 2-minute limit.
- Benchmark: `python bench/correr.py` (after `bun install`). It reads the same crops with jsQR and with ZXing
  (`zxing-wasm` from npm), measures the extension end to end and writes `docs/banco-resultados.md`.
- Screenshots to check by eye: `python tests/e2e/capturas.py` and `capturas_respaldo.py` → `docs/capturas/`.
- Design and plan, in Spanish: `docs/superpowers/` (at the end of the design, what changed after it was approved).
- **Decisions and fixes**, in Spanish: [`docs/decisiones.md`](docs/decisiones.md), and the original work log in
  [`docs/registro-de-trabajo.md`](docs/registro-de-trabajo.md).
- jsQR 1.4.0 (Apache-2.0) is copied into `extension/vendor/` with its hash; `bun run vendorizar` copies it again.

## License

[MIT](LICENSE). Includes jsQR 1.4.0 (Apache-2.0), with its license in `extension/vendor/jsQR.LICENSE`.
