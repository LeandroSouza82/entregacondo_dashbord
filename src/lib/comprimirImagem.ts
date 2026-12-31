const LADO_MAXIMO = 1600;

/** Reduz a imagem e devolve sempre JPEG. A regravação também remove dados ocultos da foto, como a localização. */
export async function comprimirImagem(arquivo: Blob): Promise<Blob> {
  const imagem = await createImageBitmap(arquivo);
  try {
    const escala = Math.min(1, LADO_MAXIMO / Math.max(imagem.width, imagem.height));
    const tela = document.createElement('canvas');
    tela.width = Math.max(1, Math.round(imagem.width * escala)); tela.height = Math.max(1, Math.round(imagem.height * escala));
    const desenho = tela.getContext('2d');
    if (!desenho) throw new Error('Imagem indisponível');
    desenho.fillStyle = '#ffffff'; desenho.fillRect(0, 0, tela.width, tela.height);
    desenho.drawImage(imagem, 0, 0, tela.width, tela.height);
    return await new Promise((ok, falha) => tela.toBlob(jpeg => jpeg ? ok(jpeg) : falha(new Error('Imagem indisponível')), 'image/jpeg', 0.82));
  } finally { imagem.close(); }
}
