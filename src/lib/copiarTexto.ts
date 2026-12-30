/** Copia um texto. Alguns navegadores bloqueiam a cópia moderna; nesses, usa a seleção de texto. */
export async function copiarTexto(texto: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(texto);
    return;
  } catch { /* tenta pelo modo de seleção, logo abaixo */ }
  const foco = document.activeElement as HTMLElement | null;
  const campo = document.createElement('textarea');
  campo.value = texto;
  campo.readOnly = true;
  campo.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
  document.body.appendChild(campo);
  try {
    campo.select();
    campo.setSelectionRange(0, texto.length);
    if (!document.execCommand('copy')) throw new Error('Cópia bloqueada pelo navegador.');
  } finally {
    campo.remove();
    foco?.focus();
  }
}
