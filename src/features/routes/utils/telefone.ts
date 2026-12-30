/** Arruma o número enquanto o gestor digita: 48988887777 → (48) 98888-7777. Outros países (+) ficam como digitados. */
export function formatarTelefoneDigitado(valor: string): string {
  const texto = valor.trimStart();
  if (texto.startsWith('+') && !'+55'.startsWith(texto.slice(0, 3))) return texto;
  if (texto === '+' || texto === '+5') return texto;
  let n = texto.replace(/\D/g, '');
  if (n.startsWith('55') && (n.length > 11 || texto.startsWith('+'))) n = n.slice(2);
  n = n.replace(/^0+/, '').slice(0, 11);
  if (n.length < 3) return n ? `(${n}` : '';
  const corte = n.length > 10 ? 7 : 6;
  return `(${n.slice(0, 2)}) ${n.slice(2, corte)}${n.length > corte ? `-${n.slice(corte)}` : ''}`;
}
