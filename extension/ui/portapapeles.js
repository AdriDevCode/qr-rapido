// Copiar al portapapeles. Si el marco no tiene permiso, el método antiguo funciona tras un clic.
export async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return;
  } catch {
    // sigue abajo
  }
  const area = document.createElement('textarea');
  area.value = texto;
  area.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
  document.body.append(area);
  area.select();
  document.execCommand('copy');
  area.remove();
}
