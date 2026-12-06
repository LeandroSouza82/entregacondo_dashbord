import { useEffect, useRef, useState } from 'react';
import { X, RotateCw } from 'lucide-react';
import type { SolicitacaoAcessoItem } from '../../access-approvals/types/accessApproval';
import { CartaoVeiculoDeclarado } from './CartaoVeiculoDeclarado';
import { ListaDocumentosVeiculo } from '../../vehicle-documents/components/ListaDocumentosVeiculo';
import { VisualizadorDocumento } from '../../vehicle-documents/components/VisualizadorDocumento';
import type { DocumentoVeiculoItem } from '../../vehicle-documents/types/vehicleDocument';
import { ErroAnaliseVeiculo } from '../services/analisarVeiculoMotorista';

interface Props {
  solicitacao: SolicitacaoAcessoItem;
  onConfirmar: (item: SolicitacaoAcessoItem, aprovar: boolean, motivo: string) => Promise<void>;
  onAtualizar: () => Promise<SolicitacaoAcessoItem>;
  onFechar: () => void;
}

export function ModalAnalisarVeiculo({ solicitacao, onConfirmar, onAtualizar, onFechar }: Props) {
  const [item, setItem] = useState(solicitacao);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [desatualizado, setDesatualizado] = useState(false);
  const [documento, setDocumento] = useState<DocumentoVeiculoItem | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => previous?.focus();
  }, []);

  async function decidir(aprovar: boolean) {
    if (ocupado || desatualizado) return;
    if (!aprovar && !motivo.trim()) { setErro('Informe o motivo da rejeição do veículo.'); return; }
    setOcupado(true); setErro(null);
    try { await onConfirmar(item, aprovar, motivo.trim()); }
    catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível registrar a decisão.');
      if (error instanceof ErroAnaliseVeiculo && error.codigo === 'REVISAO_DESATUALIZADA') setDesatualizado(true);
    } finally { setOcupado(false); }
  }

  async function atualizar() {
    if (ocupado) return;
    setOcupado(true); setErro(null);
    try { setItem(await onAtualizar()); setDesatualizado(false); setMotivo(''); }
    catch (error) { setDesatualizado(true); setErro(error instanceof Error ? error.message : 'Falha ao atualizar o cadastro.'); }
    finally { setOcupado(false); }
  }

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
    <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="vehicle-review-title" tabIndex={-1}
      className="max-h-[92vh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
      onKeyDown={event => {
        if (event.key === 'Escape' && !ocupado) { event.stopPropagation(); if (documento) setDocumento(null); else onFechar(); }
        if (event.key === 'Tab') {
          const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), textarea:not(:disabled), a[href], input:not(:disabled)')].filter(node => node.getClientRects().length > 0);
          const first = controls[0], last = controls.at(-1);
          if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        }
      }}>
      <header className="flex items-start justify-between gap-4">
        <div><h3 id="vehicle-review-title" className="text-lg font-bold">Analisar veículo</h3>
          <p className="text-sm text-slate-600">{item.usuario_nome} · {item.empresa_nome}</p>
          <p className="mt-1 text-sm">Vínculo do motorista: <strong>{item.status}</strong></p>
        </div>
        <button type="button" aria-label="Fechar análise do veículo" disabled={ocupado} onClick={onFechar} className="rounded-lg p-2 hover:bg-slate-100"><X size={20}/></button>
      </header>
      {item.motorista_veiculo && item.veiculo_declarado?.status_analise === 'pendente' && <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
        <p className="font-bold text-amber-900">Solicitação de alteração de veículo</p>
        <p className="mt-1 text-slate-700">Atual na frota: {item.motorista_veiculo} · {item.motorista_placa}</p>
        <p className="mt-1 text-slate-700">O veículo solicitado abaixo só substituirá o atual após sua aprovação.</p>
      </section>}
      <CartaoVeiculoDeclarado veiculo={item.veiculo_declarado}/>
      <p className="text-sm text-slate-600">Confira os dados, as quatro fotos e o CRLV desta revisão. A decisão altera somente a análise do veículo; os demais requisitos de acesso continuam sendo verificados.</p>
      <ListaDocumentosVeiculo documentos={item.documentos ?? []} onSelecionarDocumento={setDocumento}/>
      <label className="block text-sm font-semibold" htmlFor="vehicle-rejection-reason">Motivo da rejeição (obrigatório ao rejeitar)</label>
      <textarea id="vehicle-rejection-reason" value={motivo} onChange={event => setMotivo(event.target.value)} disabled={ocupado} rows={3} maxLength={2000} className="w-full rounded-lg border border-slate-300 p-3 text-sm"/>
      {erro && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={atualizar} disabled={ocupado} className="flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm"><RotateCw size={16}/>Atualizar dados</button>
        <button type="button" onClick={() => decidir(false)} disabled={ocupado || desatualizado} className="min-h-11 rounded-lg border border-red-300 px-4 text-sm font-bold text-red-800">Rejeitar veículo</button>
        <button type="button" onClick={() => decidir(true)} disabled={ocupado || desatualizado || !item.veiculo_declarado} className="min-h-11 rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white disabled:opacity-50">{ocupado ? 'Aguarde…' : 'Aprovar veículo'}</button>
      </div>
      <VisualizadorDocumento documento={documento} onFechar={() => setDocumento(null)}/>
    </div>
  </div>;
}
