import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { GripVertical, Pencil, Phone, X } from 'lucide-react';
import type { PontoParada } from '../../../types/logistics';
import { formatarTelefone } from '../SavedContactsPicker';
import { TIPOS } from './estilos';

const ICONE = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] hover:bg-slate-100';

export function StopRow({ parada, numero, coletaOrigem, arrastando, editando, onEditar, onRemover, alca, children }: {
  parada: PontoParada;
  numero: number;
  coletaOrigem?: string;
  arrastando: boolean;
  editando: boolean;
  onEditar: (focarCelular?: boolean) => void;
  onRemover: () => void;
  alca: {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void;
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => void;
    onPointerUp: () => void;
    onPointerCancel: () => void;
    onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
  };
  children?: ReactNode;
}) {
  const tipo = TIPOS[parada.tipoTarefa ?? 'entrega'];
  const nome = parada.destinatario;
  return (
    <li data-parada={parada.id} className={`flex flex-wrap items-center gap-2.5 border-t border-[#EEF1F5] py-3 ${arrastando ? 'bg-[#EEF1F5]' : 'bg-white'}`}>
      <button type="button" data-alca {...alca} aria-label={`Mudar a ordem de ${nome}: arraste ou use as setas para cima e para baixo`}
        className="-ml-2 flex h-12 w-[30px] shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-[#55657C] active:cursor-grabbing">
        <GripVertical className="h-5 w-5" />
      </button>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-800 text-sm font-extrabold text-white">{numero}</span>
      <div className="min-w-0 flex-1">
        <p className="break-words text-[15px] font-bold text-navy-800">{nome}</p>
        {parada.nomeLocal && parada.nomeLocal !== nome && <p className="break-words text-[13px] text-navy-800">{parada.nomeLocal}</p>}
        <p className="break-words text-[13px] text-[#55657C]">{parada.enderecoFormatado}</p>
        {!parada.cartorio && (parada.whatsappCliente
          ? <p className="text-[13px] text-[#55657C]">Celular: {formatarTelefone(parada.whatsappCliente)}</p>
          : !editando && <button type="button" onClick={() => onEditar(true)} className="flex min-h-11 items-center gap-2 text-sm font-bold text-terracotta-600"><Phone className="h-[18px] w-[18px]" />Adicionar celular</button>)}
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-navy-800">
          <span className={`rounded-full px-2.5 py-0.5 font-bold ${tipo.selo}`}>{parada.tipoTarefa === 'outros' ? parada.descricaoOutro || tipo.nome : tipo.nome}</span>
          {parada.observacoesGestor && <span className="min-w-0 break-words">{parada.observacoesGestor}</span>}
        </p>
        {(parada.janelaData || parada.coletaOrigemId) && (
          <p className="mt-1 text-[13px] font-semibold text-navy-800">
            {[parada.janelaData && `${parada.janelaData.split('-').reverse().join('/')}, das ${parada.janelaInicio} às ${parada.janelaFim}`,
              parada.coletaOrigemId && `Depois da coleta: ${coletaOrigem ?? 'ver vínculo'}`].filter(Boolean).join('. ')}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-col sm:flex-row">
        <button type="button" onClick={() => onEditar()} aria-expanded={editando} aria-label={`Editar ${nome}`} className={`${ICONE} text-navy-800`}><Pencil className="h-[18px] w-[18px]" /></button>
        <button type="button" onClick={onRemover} title="Remover esta parada da rota" aria-label={`Remover ${nome}`} className={`${ICONE} text-[#55657C] hover:text-red-700`}><X className="h-[18px] w-[18px]" /></button>
      </div>
      {children}
    </li>
  );
}
