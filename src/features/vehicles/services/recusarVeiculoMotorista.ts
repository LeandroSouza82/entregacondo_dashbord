import { supabase } from '../../../lib/supabase';
import { ErroAnaliseVeiculo, lerRespostaAnalise, type RespostaAnaliseVeiculo } from './analisarVeiculoMotorista';
import type { ItensRecusados } from './motivosRecusa';

export async function recusarVeiculoMotorista(veiculoId: string, revisao: number, itens: ItensRecusados, observacao: string): Promise<RespostaAnaliseVeiculo> {
  if (!Object.keys(itens).length && !observacao.trim()) throw new ErroAnaliseVeiculo('Toque no que precisa corrigir ou escreva o motivo.');
  const { data, error } = await supabase.rpc('recusar_veiculo_motorista', {
    p_veiculo_id: veiculoId, p_revisao_esperada: revisao, p_itens: itens, p_observacao: observacao.trim() || undefined,
  });
  if (error) throw new Error(error.message);
  return lerRespostaAnalise(data);
}
