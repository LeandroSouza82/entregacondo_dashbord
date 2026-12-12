import { useState, useEffect, useCallback, useRef } from 'react';
import { correspondeAoFiltro, aguardandoAnalise, veiculoPendente, aprovadoSemVeiculo } from '../services/approvalFilters';
import type { SolicitacaoAcessoItem, MotoristaFrotaItem, FiltroStatusAcesso } from '../types/accessApproval';
import { obterSolicitacoesAcesso } from '../services/obterSolicitacoesAcesso';
import { aprovarSolicitacaoMotorista, type ParametrosAprovacao } from '../services/aprovarSolicitacaoMotorista';
import { rejeitarSolicitacaoAcesso } from '../services/rejeitarSolicitacaoAcesso';
import { suspenderAcessoMembro } from '../services/suspenderAcessoMembro';
import { reativarAcessoMembro } from '../services/reativarAcessoMembro';
import { supabase } from '../../../lib/supabase';
import { requireCompanyId } from '../../../lib/company';
import { vehicleReviewChanged } from '../../vehicles/hooks/useVehicleReviewNotifications';

export function useAccessApprovals() {
  const [solicitacoes, setSolicitacoes] = useState<SolicitacaoAcessoItem[]>([]);
  const [motoristasDisponiveis, setMotoristasDisponiveis] = useState<MotoristaFrotaItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [alertaSucesso, setAlertaSucesso] = useState<string | null>(null);

  const modoDemo = false;
  const alternarModoDemo = (_ativar: boolean) => {};

  // Filtros
  const [filtroStatus, setFiltroStatus] = useState<FiltroStatusAcesso>('pendente');
  const [buscaTexto, setBuscaTexto] = useState('');

  const leitura = useRef({ revisao: 0 });
  const carregarDados = useCallback(async () => {
    const revisaoLeitura = ++leitura.current.revisao;
    setCarregando(true);
    setErro(null);


    try {
      const res = await obterSolicitacoesAcesso();
      if (revisaoLeitura !== leitura.current.revisao) return;
      setSolicitacoes(res.solicitacoes);
      setMotoristasDisponiveis(res.motoristas);
    } catch (err) {
      if (revisaoLeitura !== leitura.current.revisao) return;
      const msg = err instanceof Error ? err.message : 'Falha ao carregar dados do servidor.';
      setErro(msg);
      setSolicitacoes([]);
      setMotoristasDisponiveis([]);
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
    setAlertaSucesso(res.mensagem || 'Condutor aprovado com sucesso.');
    await carregarDados();
  };

  // Ação de Rejeição
  const rejeitar = async (solicitacaoId: string, motivo: string) => {

    const res = await rejeitarSolicitacaoAcesso(solicitacaoId, motivo);
    setAlertaSucesso(res.mensagem || 'Solicitação rejeitada com sucesso.');
    await carregarDados();
  };

  // Ação de Suspensão
  const suspender = async (membroId: string, motivo: string) => {

    const res = await suspenderAcessoMembro(membroId, motivo);
    setAlertaSucesso(res.mensagem || 'Acesso suspenso preventivamente.');
    await carregarDados();
  };

  // Ação de Reativação
  const reativar = async (membroId: string) => {

    const res = await reativarAcessoMembro(membroId);
    setAlertaSucesso(res.mensagem || 'Acesso reativado com sucesso.');
    await carregarDados();
  };

  // Filtra lista de acordo com os filtros de status e busca
  const listaFiltrada = solicitacoes.filter((item) => {
    const atendeStatus = correspondeAoFiltro(item, filtroStatus);
    const busca = buscaTexto.toLowerCase().trim();
    const atendeBusca =
      !busca ||
      item.usuario_nome.toLowerCase().includes(busca) ||
      item.usuario_email.toLowerCase().includes(busca) ||
      (item.motorista_placa && item.motorista_placa.toLowerCase().includes(busca)) ||
      (item.veiculo_declarado?.placa && item.veiculo_declarado.placa.toLowerCase().includes(busca));

    return atendeStatus && atendeBusca;
  });

  const totalPendentes = solicitacoes.filter(aguardandoAnalise).length;
  const totalVeiculosPendentes = solicitacoes.filter(veiculoPendente).length;
  const totalSemVeiculo = solicitacoes.filter(aprovadoSemVeiculo).length;
  const totalAprovados = solicitacoes.filter((s) => s.status === 'aprovado').length;
  const totalSuspensos = solicitacoes.filter((s) => s.status === 'suspenso' || s.status === 'rejeitado').length;

  return {
    solicitacoes: listaFiltrada,
    todasSolicitacoes: solicitacoes,
    motoristasDisponiveis,
    carregando,
    erro,
    alertaSucesso,
    setAlertaSucesso,
    modoDemo,
    alternarModoDemo,
    filtroStatus,
    setFiltroStatus,
    buscaTexto,
    setBuscaTexto,
    totalPendentes,
    totalVeiculosPendentes,
    totalSemVeiculo,
    totalAprovados,
    totalSuspensos,
    carregarDados,
    aprovar,
    rejeitar,
    suspender,
    reativar,
  };
}
