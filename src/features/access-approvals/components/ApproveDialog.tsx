import { useState } from 'react';
import { Dialog } from '../../../components/common/Dialog';
import { formatarTelefone } from '../../../components/routing/SavedContactsPicker';
import { BOTAO_CLARO, CAMPO, ROTULO } from '../../../components/routing/nova-rota/estilos';
import { formatarTelefoneDigitado } from '../../routes/utils/telefone';
import { ListaDocumentosVeiculo } from '../../vehicle-documents/components/ListaDocumentosVeiculo';
import { VisualizadorDocumento } from '../../vehicle-documents/components/VisualizadorDocumento';
import type { DocumentoParaVer } from '../../vehicle-documents/types/vehicleDocument';
import { CartaoVeiculoDeclarado } from '../../vehicles/components/CartaoVeiculoDeclarado';
import { DriverIdentity } from './DriverIdentity';
import type { ParametrosAprovacao } from '../services/aprovarSolicitacaoMotorista';
import type { MotoristaFrotaItem, SolicitacaoAcessoItem } from '../types/accessApproval';

const telefoneInicial = (t?: string | null) => !t ? '' : /^55\d{10,11}$/.test(t) ? formatarTelefone(t) : formatarTelefoneDigitado(t);

export function ApproveDialog({ pedido, motoristas, onConfirmar, onFechar }: {
  pedido: SolicitacaoAcessoItem; motoristas: MotoristaFrotaItem[]; onConfirmar: (dados: ParametrosAprovacao) => Promise<void>; onFechar: () => void;
}) {
  const veiculo = pedido.veiculo_declarado;
  const semDono = motoristas.filter(m => !m.user_id || m.user_id === pedido.user_id);
  const [nome, setNome] = useState(pedido.usuario_nome);
  const [telefone, setTelefone] = useState(() => telefoneInicial(pedido.usuario_telefone));
  const [cadastroId, setCadastroId] = useState('');
  const [comVeiculo, setComVeiculo] = useState(false);
  const [documento, setDocumento] = useState<DocumentoParaVer | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function aprovar() {
    if (!cadastroId && !nome.trim()) { setErro('Escreva o nome do motorista.'); return; }
    setErro(''); setOcupado(true);
    try {
      await onConfirmar({
        solicitacaoId: pedido.solicitacao_id ?? pedido.id, criarNovoMotorista: !cadastroId, motoristaId: cadastroId || null,
        nomeMotorista: nome, telefoneMotorista: telefone,
        aprovarVeiculo: comVeiculo, revisaoEsperadaVeiculo: comVeiculo ? veiculo?.revisao ?? null : null,
      });
    } catch (e) { setErro((e as Error).message); setOcupado(false); }
  }

  return (
    <Dialog titulo={`Aprovar ${pedido.usuario_nome}`} ocupado={ocupado} onFechar={onFechar} onEscape={documento ? () => setDocumento(null) : undefined}>
      <p className="text-sm text-[#55657C]">{pedido.usuario_email}</p>
      <form onSubmit={e => { e.preventDefault(); void aprovar(); }} className="flex flex-col gap-4">
        <section aria-label="Quem é" className="flex flex-col gap-3">
          <h3 className="text-[13.5px] font-bold">Dados enviados pelo motorista</h3>
          <DriverIdentity dados={pedido.identificacao} onVerCnh={setDocumento} />
        </section>
        {semDono.length > 0 && (
          <label className={ROTULO}>Cadastro
            <select value={cadastroId} onChange={e => setCadastroId(e.target.value)} className={CAMPO}>
              <option value="">Criar um motorista novo</option>
              {semDono.map(m => <option key={m.id} value={m.id}>Já está na equipe: {m.nome}</option>)}
            </select>
          </label>
        )}
        {!cadastroId && (
          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className={ROTULO}>Nome<input value={nome} onChange={e => setNome(e.target.value)} className={CAMPO} /></label>
            <label className={ROTULO}>Celular<input type="tel" inputMode="tel" value={telefone} onChange={e => setTelefone(formatarTelefoneDigitado(e.target.value))} placeholder="(48) 99999-9999" className={CAMPO} /></label>
          </div>
        )}
        <section aria-label="Veículo" className="flex flex-col gap-3">
          <h3 className="text-[13.5px] font-bold">Veículo</h3>
          {veiculo ? <CartaoVeiculoDeclarado veiculo={veiculo} /> : <p className="text-sm text-[#55657C]">Ainda não enviou o veículo. Você pode aprovar agora, mas ele só trabalha depois que o veículo for aprovado.</p>}
          {veiculo && <ListaDocumentosVeiculo documentos={pedido.documentos ?? []} onSelecionarDocumento={setDocumento} />}
          {veiculo?.status_analise === 'pendente' && (
            <label className="flex min-h-12 items-start gap-3 rounded-xl bg-[#F4F6F9] p-3.5">
              <input type="checkbox" checked={comVeiculo} onChange={e => setComVeiculo(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#166534]" />
              <span className="flex flex-col gap-0.5"><strong>Aprovar também o veículo</strong><span className="text-sm text-[#55657C]">Marque só depois de conferir as 4 fotos e o documento. Sem marcar, o veículo continua esperando você.</span></span>
            </label>
          )}
        </section>
        {erro && <p role="alert" className="font-semibold text-red-700">{erro}</p>}
        <div className="flex justify-end gap-2.5">
          <button type="button" disabled={ocupado} onClick={onFechar} className={BOTAO_CLARO}>Voltar</button>
          <button type="submit" disabled={ocupado} className="min-h-12 rounded-[10px] bg-[#166534] px-5 text-[14.5px] font-bold text-white hover:bg-[#14532D] disabled:opacity-50">{ocupado ? 'Aguarde...' : comVeiculo ? 'Aprovar motorista e veículo' : 'Aprovar motorista'}</button>
        </div>
      </form>
      <VisualizadorDocumento documento={documento} onFechar={() => setDocumento(null)} />
    </Dialog>
  );
}
