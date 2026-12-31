import { supabase } from '../../lib/supabase';

const TABELAS = ['entregas', 'rotas_planejadas', 'pedidos_fluxo'] as const;
const JUNTAR_MS = 700;

/** Chama `aoMudar` logo que uma entrega ou rota da empresa muda no banco. Devolve como parar de ouvir. */
export function ouvirOperacao(empresaId: string, aoMudar: () => void): () => void {
  let relogio = 0;
  // Uma rota de 20 paradas gera 20 avisos: busca uma vez só, quando param de chegar.
  const avisar = () => { window.clearTimeout(relogio); relogio = window.setTimeout(aoMudar, JUNTAR_MS); };
  let canal = supabase.channel(`operacao:${empresaId}:${crypto.randomUUID()}`);
  for (const table of TABELAS) canal = canal.on('postgres_changes', { event: '*', schema: 'public', table, filter: `empresa_id=eq.${empresaId}` }, avisar);
  canal.subscribe();
  return () => { window.clearTimeout(relogio); void supabase.removeChannel(canal); };
}
