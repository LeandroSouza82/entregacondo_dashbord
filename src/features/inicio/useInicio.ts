import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { requireCompanyId } from '../../lib/company';
import { carregarEntregas, type DadosEntregas } from '../deliveries/carregarEntregas';
import { carregarFrota, carregarPendenciasEquipe, type Frota, type PendenciaDaEquipe } from './carregarInicio';

const FROTA_MS = 8_000, ENTREGAS_MS = 15_000, EQUIPE_MS = 60_000;

/** Dados do Início, atualizados sozinhos enquanto a tela está visível. */
export function useInicio() {
  const [entregas, setEntregas] = useState<DadosEntregas | null>(null);
  const [frota, setFrota] = useState<Frota | null>(null);
  const [equipe, setEquipe] = useState<PendenciaDaEquipe[]>([]);
  const [erro, setErro] = useState(false);
  const recarregar = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let ativo = true, empresa = '';
    const falhas = new Set<string>();
    /** Uma consulta por vez de cada tipo; se pedirem outra no meio, ela roda logo depois. */
    function tarefa<T>(nome: string, buscar: (empresa: string) => Promise<T>, guardar: (dados: T) => void) {
      let atual: Promise<void> | null = null, denovo = false;
      const rodar = (): Promise<void> => {
        if (atual) { denovo = true; return atual; }
        atual = (async () => {
          do {
            denovo = false;
            try {
              empresa ||= await requireCompanyId();
              const dados = await buscar(empresa);
              if (!ativo) return;
              guardar(dados);
              falhas.delete(nome);
            } catch (e) {
              console.warn(`[useInicio] Falha ao carregar ${nome}:`, e);
              falhas.add(nome);
            }
            if (ativo) setErro(falhas.size > 0);
          } while (denovo && ativo);
        })().finally(() => { atual = null; });
        return atual;
      };
      return rodar;
    }
    const buscarEntregas = tarefa('entregas', id => carregarEntregas('7d', '', id), setEntregas);
    const buscarFrota = tarefa('frota', carregarFrota, setFrota);
    const buscarEquipe = tarefa('equipe', carregarPendenciasEquipe, setEquipe);
    const tudo = async () => { await Promise.all([buscarEntregas(), buscarFrota(), buscarEquipe()]); };
    recarregar.current = tudo;
    void tudo();

    const visivel = (acao: () => unknown) => () => { if (document.visibilityState === 'visible') void acao(); };
    const relogios = [
      window.setInterval(visivel(buscarFrota), FROTA_MS),
      window.setInterval(visivel(buscarEntregas), ENTREGAS_MS),
      window.setInterval(visivel(buscarEquipe), EQUIPE_MS),
    ];
    const aoVoltar = visivel(tudo);
    document.addEventListener('visibilitychange', aoVoltar);
    const canal = supabase.channel('realtime_fleet_overview')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'motoristas' }, visivel(buscarFrota)).subscribe();
    return () => {
      ativo = false;
      relogios.forEach(r => window.clearInterval(r));
      document.removeEventListener('visibilitychange', aoVoltar);
      void supabase.removeChannel(canal);
    };
  }, []);

  return { entregas, frota, equipe, erro, atualizar: useCallback(() => recarregar.current(), []) };
}
