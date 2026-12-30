import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';

export interface SinalDoMotorista { status: string | null; localizacaoEm: string | null | undefined; /** undefined: não deu para saber. */ avisosLigados?: boolean }

const ATUALIZAR_MS = 30_000;

/** Situação e última posição de cada motorista, renovadas enquanto a tela está aberta. */
export function useSinalDosMotoristas(empresaId: string): Record<string, SinalDoMotorista> {
  const [sinais, setSinais] = useState<Record<string, SinalDoMotorista>>({});
  useEffect(() => {
    if (!empresaId) return;
    let ativo = true;
    const buscar = async () => {
      if (document.visibilityState !== 'visible') return;
      const [{ data, error }, avisos] = await Promise.all([
        supabase.from('motoristas').select('id,status,localizacao_atualizada_em').eq('empresa_id', empresaId).eq('ativo', true),
        supabase.rpc('avisos_dos_motoristas', { p_empresa_id: empresaId }),
      ]);
      const ligados = new Map((avisos.data || []).map(a => [a.motorista_id, a.avisos_ligados]));
      if (ativo && !error) setSinais(Object.fromEntries((data || []).map(m => [m.id, { status: m.status, localizacaoEm: m.localizacao_atualizada_em, avisosLigados: ligados.get(m.id) }])));
    };
    void buscar();
    const relogio = window.setInterval(() => void buscar(), ATUALIZAR_MS);
    const aoVoltar = () => void buscar();
    document.addEventListener('visibilitychange', aoVoltar);
    return () => { ativo = false; window.clearInterval(relogio); document.removeEventListener('visibilitychange', aoVoltar); };
  }, [empresaId]);
  return sinais;
}
