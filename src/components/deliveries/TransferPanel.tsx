import { useRef, useState } from 'react';
import type { EntregaDaLista, MotoristaDaLista } from '../../features/deliveries/carregarEntregas';
import { alternarComLigadas } from '../../features/deliveries/passarPedidos';
import { StatusPill } from '../common/StatusPill';
import { BOTAO_CLARO, BOTAO_ESCURO, CAMPO, CARTAO, ROTULO } from '../routing/nova-rota/estilos';

interface Props {
  de: string;
  pedidos: EntregaDaLista[]; // os que ainda dá para tirar deste motorista
  motoristas: MotoristaDaLista[]; // quem pode receber
  inicial: string;
  onPassar: (ids: string[], motorista: MotoristaDaLista) => Promise<void>;
  onVoltar: () => void;
}

/** Marca uma ou mais entregas de um motorista e passa para outro, sem cancelar e criar de novo. */
export function TransferPanel({ de, pedidos, motoristas, inicial, onPassar, onVoltar }: Props) {
  const [escolhidas, setEscolhidas] = useState(() => alternarComLigadas([], inicial, pedidos));
  const [para, setPara] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const enviando = useRef(false); // dois toques colados não enviam duas vezes
  // A lista muda sozinha: o que foi entregue enquanto o gestor escolhia deixa de contar.
  const marcadas = pedidos.filter(p => escolhidas.includes(p.id));
  const pacotes = marcadas.filter(p => p.com_pacote).length;
  const destino = motoristas.find(m => m.id === para);

  async function passar() {
    if (!destino || !marcadas.length || enviando.current) return;
    enviando.current = true; setErro(''); setOcupado(true);
    try { await onPassar(marcadas.map(p => p.id), destino); } catch (e) { setErro((e as Error).message); setOcupado(false); enviando.current = false; }
  }

  return (
    <section aria-labelledby="titulo-passar" className={`${CARTAO} flex flex-col gap-4 p-4 sm:p-[22px]`}>
      <div>
        <h2 id="titulo-passar" className="text-xl font-extrabold">Passar para outro motorista</h2>
        <p className="mt-1 text-[14.5px] text-[#55657C]">Marque as entregas que saem de {de}.</p>
      </div>
      {!pedidos.length && <p role="status" className="text-[14.5px]">{de} não tem mais entregas que possam mudar de motorista.</p>}
      <ul className="max-h-[420px] divide-y divide-[#EEF1F5] overflow-y-auto">
        {pedidos.map(p => (
          <li key={p.id}>
            <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2.5 pr-2">
              <input type="checkbox" checked={escolhidas.includes(p.id)} disabled={ocupado} onChange={() => setEscolhidas(lista => alternarComLigadas(lista, p.id, pedidos))} className="h-6 w-6 shrink-0 accent-navy-800" />
              <span className="flex min-w-0 flex-1 flex-col">
                <strong className="text-[15px]">{p.destinatario_nome}</strong>
                <span className="text-[13.5px] text-[#55657C]">{p.tipo_tarefa === 'coleta' ? 'Coleta · ' : ''}{p.clientes_enderecos?.endereco_completo || 'Endereço não informado'}</span>
                {p.com_pacote && <span className="text-[13.5px] font-semibold text-amber-900">O pacote já está com ele</span>}
              </span>
              <StatusPill status={p.status} />
            </label>
          </li>
        ))}
      </ul>
      {motoristas.length
        ? <label className={ROTULO}>Quem vai levar
            <select value={para} disabled={ocupado} onChange={e => setPara(e.target.value)} className={`${CAMPO} sm:max-w-sm`}>
              <option value="">Escolha o motorista</option>
              {motoristas.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </label>
        : <p className="text-[14.5px]">Não há outro motorista ativo para receber.</p>}
      {pacotes > 0 && (
        <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-[14.5px] text-amber-900">
          {pacotes === 1 ? '1 pacote já está' : `${pacotes} pacotes já estão`} com {de}. Combine onde os dois vão se encontrar.
        </p>
      )}
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <button type="button" disabled={ocupado || !destino || !marcadas.length} onClick={() => void passar()} className={BOTAO_ESCURO}>
          {ocupado ? 'Passando...' : `Passar ${marcadas.length === 1 ? '1 entrega' : `${marcadas.length} entregas`}`}
        </button>
        <button type="button" disabled={ocupado} onClick={onVoltar} className={BOTAO_CLARO}>Voltar</button>
      </div>
      {erro && <p role="alert" className="font-semibold text-red-800">{erro}</p>}
    </section>
  );
}
