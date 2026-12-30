/** Move um item da posição `de` para `para`, sem alterar a lista original. */
export function moverItem<T>(lista: T[], de: number, para: number): T[] {
  if (de === para || de < 0 || para < 0 || de >= lista.length || para >= lista.length) return lista;
  const nova = lista.slice();
  nova.splice(para, 0, nova.splice(de, 1)[0]);
  return nova;
}

/** Posição de destino de quem está sendo arrastado: troca ao passar do meio da linha vizinha. */
export function posicaoArrastada(de: number, y: number, linhas: { top: number; height: number }[]): number {
  let para = de;
  linhas.forEach((linha, i) => {
    const meio = linha.top + linha.height / 2;
    if (i < de && y < meio) para = Math.min(para, i);
    if (i > de && y > meio) para = i;
  });
  return para;
}
