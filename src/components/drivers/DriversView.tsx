import { useState } from 'react';
import { RotateCw, Truck, UserPlus } from 'lucide-react';
import { useAccessApprovals } from '../../features/access-approvals/hooks/useAccessApprovals';
import type { SolicitacaoAcessoItem } from '../../features/access-approvals/types/accessApproval';
import { VehicleReviewDialog } from '../../features/vehicles/components/VehicleReviewDialog';

import { DriverInviteShare } from './DriverInviteShare';

export function DriversView() {
  const [inviteOpen,setInviteOpen]=useState(false);
  const { todasSolicitacoes, motoristasDisponiveis, carregando, erro, carregarDados } = useAccessApprovals();
  const [review, setReview] = useState<SolicitacaoAcessoItem | null>(null);
  const [success, setSuccess] = useState('');
  const pending = [...new Map(todasSolicitacoes.filter(item => item.veiculo_declarado?.status_analise === 'pendente')
    .map(item => [item.veiculo_declarado!.id, item])).values()];
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-xl font-bold text-navy-900">Motoristas</h1>
        <p className="mt-1 text-sm text-slate-600">Confira os pedidos de alteração antes de atualizar o veículo da frota.</p></div>
      <div className="flex flex-wrap gap-2"><button type="button" aria-expanded={inviteOpen} onClick={()=>setInviteOpen((open)=>!open)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F1B2D] px-4 text-sm font-bold text-white"><UserPlus size={16}/>Convidar motorista</button>
      <button type="button" onClick={() => { void carregarDados(); }} disabled={carregando}
        className="flex min-h-11 items-center gap-2 rounded-xl border bg-white px-4 text-sm font-semibold disabled:opacity-50"><RotateCw size={16}/>Atualizar</button></div>
    </header>
    {inviteOpen && <DriverInviteShare/>}
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{erro}</p>}
    {success && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">{success}</p>}
    {carregando && <p role="status" className="text-sm text-slate-600">Conferindo motoristas e veículos…</p>}
    {!erro && <section aria-label="Veículos aguardando análise" className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-5">
      <h2 className="font-bold text-slate-900">Veículos para analisar <span className="ml-2 rounded-full bg-amber-200 px-2 py-0.5 text-sm">{pending.length}</span></h2>
      {!carregando && pending.length === 0 && <p className="text-sm text-slate-600">Nenhuma alteração de veículo aguardando análise.</p>}
      {pending.map(item => <article key={item.veiculo_declarado!.id} data-vehicle-change className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-white p-4">
        <div className="min-w-0 space-y-1 text-sm">
          <h3 className="font-bold text-slate-900">{item.usuario_nome}</h3>
          <p className="font-semibold text-amber-900">{item.motorista_vinculado_id ? 'Solicitou alteração de veículo' : 'Enviou um veículo para análise'}</p>
          {item.motorista_veiculo && <p className="break-words text-slate-600">Atual na frota: {item.motorista_veiculo} · {item.motorista_placa}</p>}
          <p className="break-words text-slate-800">Solicitado: {item.veiculo_declarado!.marca} {item.veiculo_declarado!.modelo} · {item.veiculo_declarado!.placa}</p>
        </div>
        <button type="button" onClick={() => { setSuccess(''); setReview(item); }} className="min-h-11 rounded-xl bg-orange-700 px-4 text-sm font-bold text-white">Analisar solicitação</button>
      </article>)}
    </section>}
    {!erro && <section aria-label="Frota da empresa" className="space-y-3 rounded-2xl border border-gray-300 bg-white p-5">
      <h2 className="flex items-center gap-2 font-bold text-slate-900"><Truck size={18}/>Frota da empresa</h2>
      <ul className="divide-y divide-slate-100">{motoristasDisponiveis.map(driver => <li key={driver.id} data-fleet-driver className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
        <div><strong className="text-slate-900">{driver.nome}</strong><p className="text-slate-600">{driver.veiculo_modelo} · {driver.veiculo_placa}</p></div>
        <span className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-700">{driver.ativo ? driver.status?.replaceAll('_', ' ') : 'Inativo'}</span>
      </li>)}</ul>
      {!carregando && motoristasDisponiveis.length === 0 && <p className="text-sm text-slate-600">Nenhum motorista cadastrado nesta empresa.</p>}
    </section>}
    {review && <VehicleReviewDialog item={review} onClose={() => setReview(null)} onReviewed={message => {
      setReview(null); setSuccess(message); void carregarDados();
    }}/>} 
  </div>;
}
