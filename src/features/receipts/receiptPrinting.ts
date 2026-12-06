export async function waitForReceiptPrintImages() {
  const images = document.querySelectorAll<HTMLImageElement>('.receipt-print-copy img');
  try {await Promise.all([document.fonts.ready, ...Array.from(images, (image) => image.decode())]);}
  catch {throw new Error('Não foi possível carregar as evidências para o PDF. Tente novamente.');}
}
