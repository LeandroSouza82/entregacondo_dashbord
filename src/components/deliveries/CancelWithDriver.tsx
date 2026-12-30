import { useState } from 'react';
import { BOTAO_CLARO } from '../routing/nova-rota/estilos';

/** Pedido que ainda está com o motorista: dá para cancelar até ele chegar no endereço. */
export function CancelWithDriver({ nome, motorista, chegou, onCancelar }: { nome: string; motorista: string; chegou: boolean; onCancelar: () => Promise<void> }) {
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  if (chegou) return <p className="text-[14.5px] text-[#55657C]">{motorista} já chegou neste endereço. Fale com ele antes de cancelar.</p>;

  async function cancelar() {
    setErro(''); setOcupado(true);
    try { await onCancelar(); } catch (e) { setErro((e as Error).message); setOcupado(false); }
  }
  return (
    <div className="flex flex-col gap-2.5">
      {!confirmando
        ? <button type="button" onClick={() => setConfirmando(true)} className={`${BOTAO_CLARO} !text-red-800 sm:self-start`}>Cancelar pedido</button>
        : <>
            <strong className="text-[15px]">Cancelar o pedido de {nome}?</strong>
            <p className="text-[14.5px] text-[#55657C]">Ele sai da lista de {motorista}. Se o pacote já foi retirado, combine a devolução.</p>
            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
              <button type="button" disabled={ocupado} onClick={() => void cancelar()} className="min-h-12 rounded-[10px] bg-red-800 px-5 text-[14.5px] font-bold text-white hover:bg-red-900 disabled:opacity-50">Sim, cancelar</button>
              <button type="button" disabled={ocupado} onClick={() => { setErro(''); setConfirmando(false); }} className={BOTAO_CLARO}>Não, voltar</button>
            </div>
          </>}
      {erro && <p role="alert" className="font-semibold text-red-800">{erro}</p>}
    </div>
  );
}
