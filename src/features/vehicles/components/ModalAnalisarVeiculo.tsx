import { useEffect, useRef, useState } from 'react';
import { X, RotateCw } from 'lucide-react';
import type { SolicitacaoAcessoItem } from '../../access-approvals/types/accessApproval';
import { CartaoVeiculoDeclarado } from './CartaoVeiculoDeclarado';
import { ListaDocumentosVeiculo } from '../../vehicle-documents/components/ListaDocumentosVeiculo';
import { VisualizadorDocumento } from '../../vehicle-documents/components/VisualizadorDocumento';
import type { DocumentoVeiculoItem } from '../../vehicle-documents/types/vehicleDocument';
import { MotivoChips } from '../../../components/common/MotivoChips';
import { ErroAnaliseVeiculo } from '../services/analisarVeiculoMotorista';
import { alternarMotivo, itemDoDocumento, type ItensRecusados } from '../services/motivosRecusa';
import { trocandoVeiculo } from '../../access-approvals/services/approvalFilters';
import { VehicleRefusalForm } from './VehicleRefusalForm';

interface Props {
  solicitacao: SolicitacaoAcessoItem;
  onConfirmar: (item: SolicitacaoAcessoItem, recusa: { itens: ItensRecusados; observacao: string } | null) => Promise<void>;
  onAtualizar: () => Promise<SolicitacaoAcessoItem>;
  onFechar: () => void;
}

export function ModalAnalisarVeiculo({ solicitacao, onConfirmar, onAtualizar, onFechar }: Props) {
  const [item, setItem] = useState(solicitacao);
  const [recusando, setRecusando] = useState(false);
  const [itens, setItens] = useState<ItensRecusados>({});
  const [observacao, setObservacao] = useState('');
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
    if (!aprovar && !Object.keys(itens).length && !observacao.trim()) { setErro('Toque no que precisa corrigir ou escreva o motivo.'); return; }
    setOcupado(true); setErro(null);
    try { await onConfirmar(item, aprovar ? null : { itens, observacao }); }
    catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível registrar a decisão.');
      if (error instanceof ErroAnaliseVeiculo && error.codigo === 'REVISAO_DESATUALIZADA') setDesatualizado(true);
    } finally { setOcupado(false); }
  }

  async function atualizar() {
    if (ocupado) return;
    setOcupado(true); setErro(null);
    try { setItem(await onAtualizar()); setDesatualizado(false); setRecusando(false); setItens({}); setObservacao(''); }
    catch (error) { setDesatualizado(true); setErro(error instanceof Error ? error.message : 'Falha ao atualizar o cadastro.'); }
    finally { setOcupado(false); }
  }

  const arquivo = itemDoDocumento(documento);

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
      {trocandoVeiculo(item) && item.veiculo_declarado?.status_analise === 'pendente' && <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
        <p className="font-bold text-amber-900">Solicitação de alteração de veículo</p>
        <p className="mt-1 text-slate-700">Atual na frota: {item.motorista_veiculo} · {item.motorista_placa}</p>
        <p className="mt-1 text-slate-700">O veículo solicitado abaixo só substituirá o atual após sua aprovação.</p>
      </section>}
      <CartaoVeiculoDeclarado veiculo={item.veiculo_declarado}/>
      <p className="text-sm text-slate-600">Confira os dados, as quatro fotos e o CRLV desta revisão. A decisão altera somente a análise do veículo; os demais requisitos de acesso continuam sendo verificados.</p>
      <ListaDocumentosVeiculo documentos={item.documentos ?? []} onSelecionarDocumento={setDocumento}/>
      {recusando && <VehicleRefusalForm itens={itens} observacao={observacao} onItens={i => { setErro(null); setItens(i); }} onObservacao={t => { setErro(null); setObservacao(t); }}/>}
      {erro && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={atualizar} disabled={ocupado} className="flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm"><RotateCw size={16}/>Atualizar dados</button>
        {recusando ? <>
          <button type="button" onClick={() => { setRecusando(false); setItens({}); setObservacao(''); setErro(null); }} disabled={ocupado} className="min-h-11 rounded-lg border px-4 text-sm font-bold">Voltar</button>
          <button type="button" onClick={() => decidir(false)} disabled={ocupado || desatualizado} className="min-h-11 rounded-lg bg-red-800 px-4 text-sm font-bold text-white disabled:opacity-50">{ocupado ? 'Aguarde…' : 'Recusar e avisar o motorista'}</button>
        </> : <>
          <button type="button" onClick={() => { setErro(null); setRecusando(true); }} disabled={ocupado || desatualizado || !item.veiculo_declarado} className="min-h-11 rounded-lg border border-red-300 px-4 text-sm font-bold text-red-800">Recusar veículo</button>
          <button type="button" onClick={() => decidir(true)} disabled={ocupado || desatualizado || !item.veiculo_declarado} className="min-h-11 rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white disabled:opacity-50">{ocupado ? 'Aguarde…' : 'Aprovar veículo'}</button>
        </>}
      </div>
      <VisualizadorDocumento documento={documento} onFechar={() => setDocumento(null)}>
        {arquivo && !desatualizado && <div className="flex flex-col gap-2.5">
          <p className="text-[14.5px] font-bold">Algo errado? Toque no motivo e ele já vai para a recusa.</p>
          <MotivoChips rotulo={arquivo.nome} motivos={arquivo.motivos} marcado={m => itens[arquivo.id] === m} onTocar={m => { setErro(null); setItens(alternarMotivo(itens, arquivo.id, m)); setRecusando(true); }}/>
        </div>}
      </VisualizadorDocumento>
    </div>
  </div>;
}
