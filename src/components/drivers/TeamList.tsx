import { useState } from 'react';
import type { MembroDaEquipe, TomEquipe } from '../../features/access-approvals/services/equipe';
import type { SolicitacaoAcessoItem } from '../../features/access-approvals/types/accessApproval';
import { DriverIdentity } from '../../features/access-approvals/components/DriverIdentity';
import { VisualizadorDocumento } from '../../features/vehicle-documents/components/VisualizadorDocumento';
import type { DocumentoParaVer } from '../../features/vehicle-documents/types/vehicleDocument';
import { normalizeCustomerWhatsApp } from '../../features/routes/services/customerContact';
import { WhatsAppButton } from '../deliveries/WhatsAppButton';
import { formatarTelefone } from '../routing/SavedContactsPicker';
import { BOTAO_CLARO, CARTAO } from '../routing/nova-rota/estilos';

const TOM: Record<TomEquipe, string> = { livre: 'bg-[#E6F4EA] text-[#14532D]', rota: 'bg-navy-100 text-navy-700', atencao: 'bg-[#FDEFC8] text-[#7A4A06]', parado: 'bg-slate-100 text-slate-600' };
const iniciais = (nome: string) => { const p = nome.split(/\s+/).filter(Boolean); return (p.length > 1 ? p[0][0] + p[p.length - 1][0] : nome.slice(0, 2)).toUpperCase(); };
const numero = (t: string) => { try { return normalizeCustomerWhatsApp(t); } catch { return ''; } };

interface Props { equipe: MembroDaEquipe[]; carregando: boolean; onVeiculo: (i: SolicitacaoAcessoItem) => void; onSuspender: (i: SolicitacaoAcessoItem) => void; onReativar: (i: SolicitacaoAcessoItem) => Promise<void> }

export function TeamList({ equipe, carregando, onVeiculo, onSuspender, onReativar }: Props) {
  const [aberto, setAberto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [cnh, setCnh] = useState<DocumentoParaVer | null>(null);
  return (
    <section aria-label="Sua equipe" className={`${CARTAO} px-4 pb-1 pt-5 sm:px-[22px]`}>
      <h2 className="mb-2 text-[17px] font-extrabold">Sua equipe</h2>
      {!equipe.length && <p className="pb-4 text-[15px] text-[#55657C]">{carregando ? 'Carregando a equipe...' : 'Você ainda não tem motoristas. Toque em Convidar motorista.'}</p>}
      <ul>
        {equipe.map(m => {
          const detalhes = aberto === m.id, telefone = numero(m.telefone), item = m.item;
          return (
            <li key={m.id} data-fleet-driver={m.id} className="border-t border-[#EEF1F5] py-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
                <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy-100 text-sm font-extrabold text-navy-700">{iniciais(m.nome)}</span>
                <span className="flex min-w-0 flex-[1_1_160px] flex-col gap-0.5"><strong className="text-[15.5px]">{m.nome}</strong><span className="text-sm text-[#55657C]">{m.veiculo}</span></span>
                <span className={`rounded-full px-3 py-1.5 text-[13.5px] font-bold ${TOM[m.tom]}`}>{m.situacao}</span>
                <button type="button" aria-expanded={detalhes} aria-label={`${detalhes ? 'Fechar' : 'Ver'} detalhes de ${m.nome}`} onClick={() => setAberto(detalhes ? '' : m.id)} className={`${BOTAO_CLARO} ml-auto`}>{detalhes ? 'Fechar' : 'Ver detalhes'}</button>
              </div>
              {detalhes && (
                <div className="mt-3.5 flex flex-col gap-3 rounded-xl bg-[#F4F6F9] p-4 text-[14.5px]">
                  {m.aviso && <p className="font-semibold text-[#7A4A06]">{m.aviso}</p>}
                  <p>Celular: {telefone ? formatarTelefone(telefone) : m.telefone || 'não informado'}{m.email && <><br />E-mail: <span className="break-all">{m.email}</span></>}</p>
                  {item?.identificacao && <DriverIdentity dados={item.identificacao} onVerCnh={setCnh} />}
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                    {telefone && <WhatsAppButton nome={m.nome} link={`https://wa.me/${telefone}`} texto="Falar no WhatsApp" />}
                    {item?.veiculo_declarado && <button type="button" onClick={() => onVeiculo(item)} className={BOTAO_CLARO}>Ver veículo e documentos</button>}
                    {item?.status === 'aprovado' && <button type="button" onClick={() => onSuspender(item)} className={`${BOTAO_CLARO} !text-red-800`}>Suspender acesso</button>}
                    {item?.status === 'suspenso' && <button type="button" disabled={ocupado} onClick={() => { setOcupado(true); void onReativar(item).finally(() => setOcupado(false)); }} className={BOTAO_CLARO}>Liberar acesso novamente</button>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <VisualizadorDocumento documento={cnh} onFechar={() => setCnh(null)} />
    </section>
  );
}
