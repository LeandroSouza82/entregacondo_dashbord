import { supabase } from '../../lib/supabase';
import { requireCompanyId } from '../../lib/company';
import { historyDateRange } from './attendanceHistory';

export interface RotaMedida { motoristaId: string; planejado: number; economizado: number }

/** Só rotas medidas pelas ruas. As estimativas antigas em linha reta ficam de fora. */
export async function carregarQuilometros(inicio: string, fim: string, sinal: AbortSignal): Promise<RotaMedida[]> {
  const periodo = historyDateRange(inicio, fim);
  const empresa = await requireCompanyId();
  const rotas: RotaMedida[] = [];
  for (let de = 0; ; de += 500) {
    const { data, error } = await supabase.from('rotas_planejadas')
      .select('motorista_id,distancia_original_km,distancia_otimizada_km')
      .eq('empresa_id', empresa).eq('metricas_fonte', 'mapbox_directions_planejamento')
      .gte('created_at', periodo.start).lt('created_at', periodo.end)
      .order('created_at').order('id').range(de, de + 499).abortSignal(sinal);
    if (error) throw error;
    for (const r of data || []) {
      const planejado = Number(r.distancia_otimizada_km) || 0;
      rotas.push({ motoristaId: r.motorista_id, planejado, economizado: Math.max(0, (Number(r.distancia_original_km) || 0) - planejado) });
    }
    if ((data || []).length < 500) return rotas;
  }
}
