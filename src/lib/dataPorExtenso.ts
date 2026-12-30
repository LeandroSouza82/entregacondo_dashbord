/** "domingo, 6 de dezembro" → "Domingo, 6 de dezembro" */
export function dataPorExtenso(date = new Date()) {
  const texto = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
  return texto.charAt(0).toLocaleUpperCase('pt-BR') + texto.slice(1);
}
