import { useState } from 'react';
import { Dialog } from '../../../components/common/Dialog';
import { BOTAO_CLARO, CAMPO, ROTULO } from '../../../components/routing/nova-rota/estilos';

/** Recusar ou suspender: explica o efeito e exige o motivo, que fica registrado. */
export function ReasonDialog({ titulo, texto, exemplo, confirmar, onConfirmar, onFechar }: {
  titulo: string; texto: string; exemplo: string; confirmar: string; onConfirmar: (motivo: string) => Promise<void>; onFechar: () => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function enviar() {
    if (!motivo.trim()) { setErro('Escreva o motivo.'); return; }
    setErro(''); setOcupado(true);
    try { await onConfirmar(motivo.trim()); } catch (e) { setErro((e as Error).message); setOcupado(false); }
  }
  return (
    <Dialog titulo={titulo} ocupado={ocupado} onFechar={onFechar}>
      <p>{texto}</p>
      <form onSubmit={e => { e.preventDefault(); void enviar(); }} className="flex flex-col gap-4">
        <label className={ROTULO}>Motivo
          <textarea rows={3} maxLength={500} value={motivo} onChange={e => { setErro(''); setMotivo(e.target.value); }} placeholder={exemplo} className={`${CAMPO} !h-auto py-3`} />
        </label>
        {erro && <p role="alert" className="font-semibold text-red-700">{erro}</p>}
        <div className="flex justify-end gap-2.5">
          <button type="button" disabled={ocupado} onClick={onFechar} className={BOTAO_CLARO}>Voltar</button>
          <button type="submit" disabled={ocupado} className="min-h-12 rounded-[10px] bg-red-800 px-5 text-[14.5px] font-bold text-white hover:bg-red-900 disabled:opacity-50">{ocupado ? 'Aguarde...' : confirmar}</button>
        </div>
      </form>
    </Dialog>
  );
}
