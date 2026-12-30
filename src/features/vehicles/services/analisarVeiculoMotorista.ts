import { supabase, isSupabaseConfigured } from '../../../lib/supabase';

export interface RespostaAnaliseVeiculo {
  sucesso: boolean;
  mensagem: string;
  codigo?: string;
  status_analise?: 'aprovado' | 'rejeitado';
  revisao?: number;
  revisao_esperada?: number;
  revisao_atual?: number;
}

export class ErroAnaliseVeiculo extends Error {
  readonly codigo?: string;
  constructor(message: string, codigo?: string) { super(message); this.name = 'ErroAnaliseVeiculo'; this.codigo = codigo; }
}

/** Só aceita decisão confirmada pelo servidor. */
export function lerRespostaAnalise(data: unknown): RespostaAnaliseVeiculo {
  const res = data as RespostaAnaliseVeiculo | null;
  if (res?.sucesso === true) return res;
  if (res?.codigo === 'REVISAO_DESATUALIZADA') {
    throw new ErroAnaliseVeiculo(
      'O cadastro ou evidências do veículo foram alterados durante a sua conferência. A página precisa ser atualizada para verificar a nova versão antes de decidir.', res.codigo
    );
  }
  throw new ErroAnaliseVeiculo(res?.mensagem || 'Falha ao processar análise do veículo.', res?.codigo);
}

export async function aprovarVeiculoMotorista(veiculoId: string, revisaoEsperada: number): Promise<RespostaAnaliseVeiculo> {
  if (!revisaoEsperada || revisaoEsperada < 1) throw new Error('A revisão visualizada do veículo é obrigatória para registrar a análise.');
  if (!isSupabaseConfigured) throw new Error('Supabase não configurado no ambiente.');
  const { data, error } = await supabase.rpc('analisar_veiculo_motorista', {
    p_veiculo_id: veiculoId, p_aprovar: true, p_revisao_esperada: revisaoEsperada,
  });
  if (error) throw new Error(error.message);
  return lerRespostaAnalise(data);
}
