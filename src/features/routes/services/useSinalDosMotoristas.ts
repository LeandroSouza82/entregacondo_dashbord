import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';

export interface SinalDoMotorista { status: string | null; localizacaoEm: string | null | undefined }

const ATUALIZAR_MS = 30_000;

/** Situação e última posição de cada motorista, renovadas enquanto a tela está aberta. */
export function useSinalDosMotoristas(empresaId: string): Record<string, SinalDoMotorista> {
  const [sinais, setSinais] = useState<Record<string, SinalDoMotorista>>({});
  useEffect(() => {
    if (!empresaId) return;
    let ativo = true;
    const buscar = async () => {
      if (document.visibilityState !== 'visible') return;
      const { data, error } = await supabase.from('motoristas').select('id,status,localizacao_atualizada_em').eq('empresa_id', empresaId).eq('ativo', true);
      if (ativo && !error) setSinais(Object.fromEntries((data || []).map(m => [m.id, { status: m.status, localizacaoEm: m.localizacao_atualizada_em }])));
    };
    void buscar();
    const relogio = window.setInterval(() => void buscar(), ATUALIZAR_MS);
    const aoVoltar = () => void buscar();
    document.addEventListener('visibilitychange', aoVoltar);
    return () => { ativo = false; window.clearInterval(relogio); document.removeEventListener('visibilitychange', aoVoltar); };
  }, [empresaId]);
  return sinais;
}
