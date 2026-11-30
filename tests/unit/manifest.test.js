import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const m = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));

test('manifest v3 con los permisos justos', () => {
  assert.equal(m.manifest_version, 3);
  assert.deepEqual([...m.permissions].sort(), ['activeTab', 'contextMenus', 'scripting', 'storage']);
  assert.equal(m.host_permissions, undefined);
  assert.equal(m.optional_host_permissions, undefined);
  assert.equal(m.content_scripts, undefined);
});
test('atajo, CSP y recursos con dirección dinámica', () => {
  assert.equal(m.commands._execute_action.suggested_key.default, 'Alt+Q');
  assert.equal(m.action.default_title, 'QR Rápido (Alt+Q)');
  assert.equal(m.content_security_policy.extension_pages,
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'none'; " +
    "object-src 'none'; base-uri 'none'; form-action 'none'");
  assert.ok(m.web_accessible_resources.length > 0);
  assert.ok(m.web_accessible_resources.every((w) => w.use_dynamic_url === true));
});
test('nombre en español', () => {
  assert.equal(m.name, 'QR Rápido');
});
test('las páginas web solo pueden cargar overlay.html', () => {
  assert.deepEqual(m.web_accessible_resources.flatMap((w) => w.resources), ['overlay.html']);
});
