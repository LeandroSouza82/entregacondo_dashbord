import { AlertTriangle } from 'lucide-react';
import { aguardandoAnalise, faltaCnh } from '../../features/access-approvals/services/approvalFilters';
import type { SolicitacaoAcessoItem } from '../../features/access-approvals/types/accessApproval';
import { BOTAO_ATENCAO, BOTAO_CLARO } from '../routing/nova-rota/estilos';

interface Props { itens: SolicitacaoAcessoItem[]; carregando: boolean; onAprovar: (i: SolicitacaoAcessoItem) => void; onRecusar: (i: SolicitacaoAcessoItem) => void; onAnalisar: (i: SolicitacaoAcessoItem) => void }

/** Quem espera uma resposta: pedidos de entrada e veículos novos de quem já está na equipe. */
export function PendingDrivers({ itens, carregando, onAprovar, onRecusar, onAnalisar }: Props) {
  const fila = itens.filter(aguardandoAnalise), incompletos = itens.filter(faltaCnh);
  return (
    <section aria-label="Aguardando você" className="rounded-2xl border border-[#F1DFC0] bg-[#FFFBF1] px-4 pb-1.5 pt-5 sm:px-[22px]">
      <h2 className="mb-3 text-[17px] font-extrabold">Aguardando você ({fila.length})</h2>
      {!fila.length && <p className="pb-4 text-[15px] text-[#55657C]">{carregando ? 'Conferindo os pedidos...' : 'Ninguém esperando a sua resposta.'}</p>}
      {fila.map(item => {
        const v = item.veiculo_declarado, entrando = item.status === 'pendente', docs = item.documentos?.length ?? 0;
        const veiculo = v && `${v.marca} ${v.modelo} · ${v.placa}`;
        const trocando = !!item.motorista_veiculo && item.motorista_placa !== 'SEM-PLACA'; // SEM-PLACA: aprovado sem moto cadastrada
        return (
          <article key={item.id} {...(entrando ? { 'data-pedido': item.id } : { 'data-vehicle-change': item.id })} className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-[#F1DFC0] py-4">
            <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-0.5">
              <h3 className="text-[15.5px] font-bold">{item.usuario_nome} {entrando ? 'quer entrar na equipe' : trocando ? 'quer trocar de veículo' : v?.analisado_em ? 'corrigiu o veículo e enviou de novo' : 'enviou o veículo para você aprovar'}</h3>
              {!entrando && trocando && <p className="text-sm text-[#55657C]">Atual na frota: {item.motorista_veiculo} · {item.motorista_placa}</p>}
              <p className="text-sm text-[#55657C]">{!veiculo ? 'Ainda não enviou o veículo.' : entrando ? `${veiculo}. ${docs ? 'Documentos enviados.' : 'Faltam os documentos.'}` : trocando ? `Solicitado: ${veiculo}` : veiculo}</p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {!entrando ? <button type="button" onClick={() => onAnalisar(item)} className={BOTAO_ATENCAO}><AlertTriangle aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />Analisar solicitação</button> : item.solicitacao_id ? <>
                <button type="button" onClick={() => onRecusar(item)} aria-label={`Recusar ${item.usuario_nome}`} className={BOTAO_CLARO}>Recusar</button>
                <button type="button" onClick={() => onAprovar(item)} aria-label={`Conferir e aprovar ${item.usuario_nome}`} className={BOTAO_ATENCAO}><AlertTriangle aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />Conferir e aprovar</button>
              </> : <span className="text-sm text-[#55657C]">Peça para ele refazer o pedido pelo app.</span>}
            </div>
          </article>
        );
      })}
      {incompletos.map(i => <p key={i.id} data-falta-cnh={i.id} className="border-t border-[#F1DFC0] py-3.5 text-sm text-[#55657C]"><strong>{i.usuario_nome}</strong> começou o cadastro, mas ainda não mandou a foto da CNH.</p>)}
    </section>
  );
}
