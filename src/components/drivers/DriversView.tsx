import { useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { ApproveDialog } from '../../features/access-approvals/components/ApproveDialog';
import { ReasonDialog } from '../../features/access-approvals/components/ReasonDialog';
import { useAccessApprovals } from '../../features/access-approvals/hooks/useAccessApprovals';
import { montarEquipe } from '../../features/access-approvals/services/equipe';
import { MOTIVOS_PEDIDO, MOTIVOS_SUSPENSAO } from '../../features/vehicles/services/motivosRecusa';
import type { SolicitacaoAcessoItem } from '../../features/access-approvals/types/accessApproval';
import { VehicleReviewDialog } from '../../features/vehicles/components/VehicleReviewDialog';
import { BOTAO_CLARO, BOTAO_ESCURO, CARTAO } from '../routing/nova-rota/estilos';
import { DriverInviteShare } from './DriverInviteShare';
import { PendingDrivers } from './PendingDrivers';
import { TeamList } from './TeamList';

type Janela = { tipo: 'aprovar' | 'recusar' | 'suspender' | 'veiculo'; item: SolicitacaoAcessoItem };

export function DriversView() {
  const { solicitacoes, motoristas, carregando, erro, sucesso, setSucesso, carregarDados, aprovar, rejeitar, suspender, reativar } = useAccessApprovals();
  const [convite, setConvite] = useState(false);
  const [janela, setJanela] = useState<Janela | null>(null);
  const [falha, setFalha] = useState('');
  const equipe = useMemo(() => montarEquipe(motoristas, solicitacoes), [motoristas, solicitacoes]);
  const recusados = solicitacoes.filter(s => s.status === 'rejeitado');
  const abrir = (tipo: Janela['tipo']) => (item: SolicitacaoAcessoItem) => { setSucesso(null); setFalha(''); setJanela({ tipo, item }); };
  const fechar = () => setJanela(null);
  const item = janela?.item;

  return (
    <div className="flex flex-col gap-5 text-navy-800">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex-[1_1_200px]">
          <h1 className="text-[28px] font-extrabold tracking-tight">Motoristas</h1>
          <p className="mt-1 text-[15px] text-[#55657C]">Aprove quem quer entrar e veja quem está disponível.</p>
        </div>
        <button type="button" aria-expanded={convite} onClick={() => setConvite(c => !c)} className={BOTAO_ESCURO}>Convidar motorista</button>
      </header>
      {convite && <DriverInviteShare />}
      {sucesso && <p role="status" className="flex items-center gap-2 rounded-xl bg-[#E6F4EA] px-4 py-3 text-[14.5px] font-semibold text-[#14532D]"><CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />{sucesso}</p>}
      {falha && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[14.5px] font-semibold text-red-800">{falha}</p>}
      {erro ? (
        <p role="alert" className="flex flex-wrap items-center gap-x-3 rounded-xl bg-red-50 px-4 py-2 text-[14.5px] font-semibold text-red-800">{erro}
          <button type="button" onClick={() => void carregarDados()} className="min-h-11 font-bold underline underline-offset-4">Tentar novamente</button></p>
      ) : <>
        <PendingDrivers itens={solicitacoes} carregando={carregando} onAprovar={abrir('aprovar')} onRecusar={abrir('recusar')} onAnalisar={abrir('veiculo')} />
        <TeamList equipe={equipe} carregando={carregando} onVeiculo={abrir('veiculo')} onSuspender={abrir('suspender')}
          onReativar={async i => { setSucesso(null); setFalha(''); try { await reativar(i.membro_id ?? i.id); } catch (e) { setFalha((e as Error).message); } }} />
        {recusados.length > 0 && (
          <details className={`${CARTAO} px-4 sm:px-[22px]`}>
            <summary className="min-h-12 cursor-pointer py-3.5 text-[15px] font-bold">Pedidos recusados ({recusados.length})</summary>
            <ul>{recusados.map(r => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-[#EEF1F5] py-4">
                <span className="flex min-w-0 flex-[1_1_200px] flex-col gap-0.5"><strong>{r.usuario_nome}</strong>{r.motivo_decisao && <span className="text-sm text-[#55657C]">Motivo: {r.motivo_decisao}</span>}</span>
                {r.solicitacao_id && <button type="button" onClick={() => abrir('aprovar')(r)} className={BOTAO_CLARO}>Rever pedido</button>}
              </li>))}</ul>
          </details>
        )}
      </>}

      {janela?.tipo === 'aprovar' && <ApproveDialog pedido={item!} motoristas={motoristas} onFechar={fechar} onConfirmar={async dados => { await aprovar(dados); fechar(); }} />}
      {janela?.tipo === 'recusar' && <ReasonDialog titulo={`Recusar ${item!.usuario_nome}?`} confirmar="Recusar pedido" motivos={MOTIVOS_PEDIDO} exemplo="Toque em um motivo acima ou escreva aqui"
        texto="O motorista vê o motivo no app e pode corrigir e enviar um novo pedido." onFechar={fechar} onConfirmar={async motivo => { await rejeitar(item!.solicitacao_id ?? item!.id, motivo); fechar(); }} />}
      {janela?.tipo === 'suspender' && <ReasonDialog titulo={`Suspender ${item!.usuario_nome}?`} confirmar="Suspender acesso" motivos={MOTIVOS_SUSPENSAO} exemplo="Toque em um motivo acima ou escreva aqui"
        texto="Ele para de receber e de ver rotas no app imediatamente. Você pode liberar o acesso novamente quando quiser." onFechar={fechar} onConfirmar={async motivo => { await suspender(item!.membro_id ?? item!.id, motivo); fechar(); }} />}
      {janela?.tipo === 'veiculo' && <VehicleReviewDialog item={item!} onClose={fechar} onReviewed={mensagem => { fechar(); setSucesso(mensagem); void carregarDados(); }} />}
    </div>
  );
}
