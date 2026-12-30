import { useCallback, useEffect, useRef, useState } from 'react';
import { requireCompanyId } from '../../lib/company';
import { carregarEntregas, type DadosEntregas } from '../deliveries/carregarEntregas';
import { ouvirOperacao } from '../deliveries/ouvirOperacao';
import { carregarFrota, carregarPendenciasEquipe, type Frota, type PendenciaDaEquipe } from './carregarInicio';

const DESISTE_MS = 15_000;
const FROTA_MS = 8_000, ENTREGAS_MS = 15_000, EQUIPE_MS = 60_000;

function comLimite<T>(consulta: Promise<T>): Promise<T> {
  let relogio = 0;
  const limite = new Promise<never>((_, falhar) => { relogio = window.setTimeout(() => falhar(new Error('A consulta demorou demais.')), DESISTE_MS); });
  return Promise.race([consulta, limite]).finally(() => window.clearTimeout(relogio));
}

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
              // Consulta presa (computador voltou da suspensão) não pode travar as próximas.
              const dados = await comLimite(buscar(empresa));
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
    let pararDeOuvir = () => {};
    void requireCompanyId().then(id => {
      if (ativo) pararDeOuvir = ouvirOperacao(id, () => { void buscarEntregas(); void buscarFrota(); });
    }).catch(() => { /* os relógios continuam atualizando */ });
    return () => {
      ativo = false;
      relogios.forEach(r => window.clearInterval(r));
      document.removeEventListener('visibilitychange', aoVoltar);
      pararDeOuvir();
    };
  }, []);

  return { entregas, frota, equipe, erro, atualizar: useCallback(() => recarregar.current(), []) };
}
