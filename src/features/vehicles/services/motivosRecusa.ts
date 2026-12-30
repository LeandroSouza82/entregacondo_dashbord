/** O que a gestão pode mandar corrigir. As chaves são as mesmas do banco e do app. */
export type ItemRecusa = 'frente' | 'lado_direito' | 'lado_esquerdo' | 'traseira' | 'crlv' | 'dados';
export type ItensRecusados = Partial<Record<ItemRecusa, string>>;

const FOTO = ['Escura ou borrada', 'Ângulo errado', 'Veículo cortado', 'Placa não aparece', 'Não é o mesmo veículo'];
export const ITENS_RECUSA: { id: ItemRecusa; nome: string; motivos: string[] }[] = [
  { id: 'frente', nome: 'Foto da frente', motivos: FOTO },
  { id: 'lado_direito', nome: 'Foto do lado direito', motivos: FOTO },
  { id: 'lado_esquerdo', nome: 'Foto do lado esquerdo', motivos: FOTO },
  { id: 'traseira', nome: 'Foto da traseira', motivos: FOTO },
  { id: 'crlv', nome: 'Documento (CRLV)', motivos: ['Ilegível', 'Vencido', 'Placa diferente', 'Não é o CRLV'] },
  { id: 'dados', nome: 'Dados do veículo', motivos: ['Placa errada', 'Marca ou modelo errado', 'Compartimento errado'] },
];

/** Marca o motivo do item; tocar de novo no mesmo motivo desmarca. */
export function alternarMotivo(itens: ItensRecusados, item: ItemRecusa, motivo: string): ItensRecusados {
  const novo = { ...itens };
  if (novo[item] === motivo) delete novo[item]; else novo[item] = motivo;
  return novo;
}

/** Item a que o arquivo aberto pertence. Documento complementar e foto antiga, sem ângulo, não têm. */
export const itemDoDocumento = (d: { tipo_documento: string; angulo_foto?: string | null } | null) =>
  ITENS_RECUSA.find(i => i.id === (d?.angulo_foto ?? d?.tipo_documento));

export const MOTIVOS_PEDIDO = ['CNH ilegível', 'CNH vencida', 'Nome diferente da CNH', 'CPF diferente da CNH', 'Não trabalha com a empresa'];
export const MOTIVOS_SUSPENSAO = ['Veículo em manutenção', 'Documento vencido', 'Saiu da empresa'];
