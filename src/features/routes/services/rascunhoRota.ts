import type { PontoParada } from '../../../types/logistics';
import type { PontoPartidaItem } from './routeOptimization';
import type { DraftRule } from './routeRules';

const STORAGE_KEY_ROTA_RASCUNHO = 'ec_draft_current_route';

export interface RotaRascunho {
  motoristaAtivo: string;
  entregasDaRota: PontoParada[];
  observacaoTexto: string;
  otimizarAutomatico: boolean;
  pontoPartida?: PontoPartidaItem;
  pontoPartidaTexto?: string;
  timestamp: number;
  condicoesNovoPedido?: DraftRule;
  saidaPrevista?: string;
}

export function obterRascunhoRota(): RotaRascunho | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_ROTA_RASCUNHO);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.entregasDaRota)) {
      return parsed;
    }
  } catch (e) {
    console.warn('[rascunhoRota] Falha ao recuperar rascunho da rota:', e);
  }
  return null;
}

export function salvarRascunhoRota(rascunho: RotaRascunho): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY_ROTA_RASCUNHO, JSON.stringify(rascunho));
  } catch (e) {
    console.warn('[rascunhoRota] Falha ao salvar rascunho da rota:', e);
  }
}

export function limparRascunhoRota(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(STORAGE_KEY_ROTA_RASCUNHO);
  } catch (e) {
    console.warn('[rascunhoRota] Falha ao limpar rascunho da rota:', e);
  }
}

/** Põe a parada no rascunho da Nova rota. A mesma nova tentativa não entra duas vezes. */
export function adicionarTentativaAoRascunho(parada: PontoParada): void {
  const atual = obterRascunhoRota();
  if (atual?.entregasDaRota.some(p => p.novaTentativaDe === parada.novaTentativaDe)) return;
  salvarRascunhoRota({
    ...(atual ?? { motoristaAtivo: '', observacaoTexto: '', otimizarAutomatico: true }),
    entregasDaRota: [...(atual?.entregasDaRota ?? []), { ...parada, sequencia: (atual?.entregasDaRota.length ?? 0) + 1 }],
    timestamp: Date.now(),
  });
}

/** O problema foi resolvido de outro jeito: a parada não deve sair de novo na próxima rota. */
export function removerTentativaDoRascunho(entregaId: string): void {
  const atual = obterRascunhoRota();
  if (!atual?.entregasDaRota.some(p => p.novaTentativaDe === entregaId)) return;
  const entregasDaRota = atual.entregasDaRota.filter(p => p.novaTentativaDe !== entregaId);
  if (entregasDaRota.length || atual.observacaoTexto.trim()) salvarRascunhoRota({ ...atual, entregasDaRota, timestamp: Date.now() });
  else limparRascunhoRota();
}
