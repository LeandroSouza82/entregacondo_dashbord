/** Lista de observações da Nova rota. O texto continua livre: cada opção é um trecho separado por vírgula. */
export const BALANCETE = 'Balancete';

export const GRUPOS_OBSERVACOES: { nome: string; itens: string[] }[] = [
  { nome: 'Documentos', itens: [BALANCETE, 'Boletos', 'Prestação de contas', 'Registro de ata', 'Edital de convocação', 'Convenção', 'Regimento interno', 'Circulares e avisos', 'Notificações e multas', 'Contratos', 'Notas fiscais', 'Procurações', 'Laudos e certificados', 'Apólice de seguro', 'Documentos diversos'] },
  { nome: 'Materiais', itens: ['Brindes', 'Chaves', 'Controles e tags', 'Placas e cartazes', 'Material de limpeza', 'Material de escritório'] },
  { nome: 'Na hora de entregar', itens: ['Interfonar antes', 'Portaria só até as 17h', 'Deixar com o zelador', 'Entregar ao síndico', 'Coletar assinatura', 'Trazer documento de volta', 'Cuidado com o cachorro'] },
];

export const semAcento = (texto: string) => texto.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

const trechos = (texto: string) => texto.split(',').map(t => t.trim()).filter(Boolean);
const mesmoItem = (trecho: string, item: string) => item === BALANCETE
  ? /^balancete( \d{2}\/\d{4})?$/i.test(trecho)
  : semAcento(trecho) === semAcento(item);

export const temObservacao = (texto: string, item: string) => trechos(texto).some(t => mesmoItem(t, item));

/** Liga ou desliga uma opção sem mexer no que o gestor escreveu. */
export function alternarObservacao(texto: string, item: string, mesBalancete: string): string {
  const atuais = trechos(texto);
  return (temObservacao(texto, item)
    ? atuais.filter(t => !mesmoItem(t, item))
    : [...atuais, item === BALANCETE ? `${BALANCETE} ${mesBalancete}` : item]).join(', ');
}

export const trocarMesBalancete = (texto: string, mes: string) =>
  trechos(texto).map(t => mesmoItem(t, BALANCETE) ? `${BALANCETE} ${mes}` : t).join(', ');

export const mesDoBalancete = (texto: string) =>
  trechos(texto).map(t => t.match(/^balancete (\d{2}\/\d{4})$/i)?.[1]).find(Boolean) ?? null;

/** Mês atual e os 12 anteriores, no formato 12/2026. */
export function mesesBalancete(hoje = new Date()): { valor: string; rotulo: string }[] {
  return Array.from({ length: 13 }, (_, i) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    const rotulo = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(d);
    return { valor: `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`, rotulo: rotulo.charAt(0).toLocaleUpperCase('pt-BR') + rotulo.slice(1) };
  });
}
