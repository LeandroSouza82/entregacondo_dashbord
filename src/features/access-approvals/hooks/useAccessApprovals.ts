import { useState, useEffect, useCallback, useRef } from 'react';
import type { SolicitacaoAcessoItem, MotoristaFrotaItem } from '../types/accessApproval';
import { obterSolicitacoesAcesso } from '../services/obterSolicitacoesAcesso';
import { aprovarSolicitacaoMotorista, type ParametrosAprovacao } from '../services/aprovarSolicitacaoMotorista';
import { rejeitarSolicitacaoAcesso } from '../services/rejeitarSolicitacaoAcesso';
import { suspenderAcessoMembro } from '../services/suspenderAcessoMembro';
import { reativarAcessoMembro } from '../services/reativarAcessoMembro';
import { supabase } from '../../../lib/supabase';
import { requireCompanyId } from '../../../lib/company';
import { notifyVehicleReviewChanged, vehicleReviewChanged } from '../../vehicles/hooks/useVehicleReviewNotifications';

export function useAccessApprovals() {
  const [solicitacoes, setSolicitacoes] = useState<SolicitacaoAcessoItem[]>([]);
  const [motoristas, setMotoristas] = useState<MotoristaFrotaItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  const leitura = useRef({ revisao: 0 });
  const carregarDados = useCallback(async () => {
    const revisaoLeitura = ++leitura.current.revisao;
    setCarregando(true);
    setErro(null);
    try {
      const res = await obterSolicitacoesAcesso();
      if (revisaoLeitura !== leitura.current.revisao) return;
      setSolicitacoes(res.solicitacoes);
      setMotoristas(res.motoristas);
    } catch (err) {
      if (revisaoLeitura !== leitura.current.revisao) return;
      const msg = err instanceof Error ? err.message : 'Falha ao carregar dados do servidor.';
      setErro(msg);
      setSolicitacoes([]);
      setMotoristas([]);
    } finally {
      if (revisaoLeitura === leitura.current.revisao) setCarregando(false);
    }
  }, []);

  useEffect(() => {
    const controle = leitura.current;
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let debounce: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => { if (active) void carregarDados(); }, 150);
    };
    void carregarDados();
    void requireCompanyId().then(company => {
      if (!active) return;
      channel = supabase.channel('vehicle-review-list:' + company);
      for (const table of ['veiculos_motoristas', 'veiculos_documentos', 'motoristas']) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: 'empresa_id=eq.' + company }, refresh);
      }
      channel.subscribe(status => { if (status === 'SUBSCRIBED') refresh(); });
    }).catch(() => { /* The main query displays authorization errors. */ });
    const foreground = () => { if (document.visibilityState !== 'hidden') refresh(); };
    const timer = window.setInterval(foreground, 30_000);
    window.addEventListener('focus', foreground);
    window.addEventListener(vehicleReviewChanged, refresh);
    return () => {
      active = false; controle.revisao++;
      clearTimeout(debounce); window.clearInterval(timer);
      window.removeEventListener('focus', foreground);
      window.removeEventListener(vehicleReviewChanged, refresh);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [carregarDados]);

  // Ação de Aprovação
  const aprovar = async (params: ParametrosAprovacao) => {
    const res = await aprovarSolicitacaoMotorista(params);
    setSucesso(res.mensagem || 'Condutor aprovado com sucesso.');
    notifyVehicleReviewChanged(); // o aviso do menu muda na hora
    await carregarDados();
  };

  // Ação de Rejeição
  const rejeitar = async (solicitacaoId: string, motivo: string) => {
    const res = await rejeitarSolicitacaoAcesso(solicitacaoId, motivo);
    setSucesso(res.mensagem || 'Solicitação rejeitada com sucesso.');
    notifyVehicleReviewChanged(); // o aviso do menu muda na hora
    await carregarDados();
  };

  // Ação de Suspensão
  const suspender = async (membroId: string, motivo: string) => {
    const res = await suspenderAcessoMembro(membroId, motivo);
    setSucesso(res.mensagem || 'Acesso suspenso preventivamente.');
    await carregarDados();
  };

  // Ação de Reativação
  const reativar = async (membroId: string) => {
    const res = await reativarAcessoMembro(membroId);
    setSucesso(res.mensagem || 'Acesso reativado com sucesso.');
    await carregarDados();
  };

  return { solicitacoes, motoristas, carregando, erro, sucesso, setSucesso, carregarDados, aprovar, rejeitar, suspender, reativar };
}
