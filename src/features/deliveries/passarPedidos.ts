/** Regras puras de passar pedidos de um motorista para outro (sem React nem Supabase). */
import { statusGroup } from './deliveryList.ts';

interface PedidoLigavel { id: string; coleta_origem_id: string | null }
interface PedidoAberto extends PedidoLigavel { status: string; motorista_id: string | null; chegada_em: string | null }

/** Dá para tirar do motorista até ele chegar no endereço. */
export const podePassar = (e: Omit<PedidoAberto, 'id' | 'coleta_origem_id'>) => statusGroup(e.status) === 'a_caminho' && Boolean(e.motorista_id) && !e.chegada_em;

/** Marca ou desmarca um pedido. A coleta e as entregas que dependem dela andam sempre juntas. */
export function alternarComLigadas(escolhidas: string[], id: string, pedidos: PedidoLigavel[]): string[] {
  const coleta = pedidos.find(p => p.id === id)?.coleta_origem_id ?? id;
  const grupo = [id, ...pedidos.filter(p => p.id === coleta || p.coleta_origem_id === coleta).map(p => p.id)];
  return escolhidas.includes(id) ? escolhidas.filter(x => !grupo.includes(x)) : [...new Set([...escolhidas, ...grupo])];
}
