/** Espera as imagens da cópia impressa. Sem foto ou assinatura não há PDF; o mapa é complementar. */
export async function waitForReceiptPrintImages() {
  const images = document.querySelectorAll<HTMLImageElement>('.receipt-print-copy img');
  try {
    await Promise.all([document.fonts.ready, ...Array.from(images, image => image.dataset.complementar === undefined ? image.decode() : image.decode().catch(() => { image.hidden = true; }))]);
  } catch { throw new Error('Não foi possível carregar as evidências para o PDF. Tente novamente.'); }
}

/** Abre a janela de impressão do navegador, com o nome do cliente no arquivo. */
export function printReceipt(cliente: string) {
  const title = document.title;
  document.title = `Comprovante - ${cliente}`;
  try { window.print(); } finally { document.title = title; }
}
