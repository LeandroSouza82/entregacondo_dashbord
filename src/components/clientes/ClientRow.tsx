import { Check, Copy, Pencil, Phone, Plus } from 'lucide-react';
import type { Cliente } from '../../features/clientes/clientes';
import { formatarTelefone } from '../routing/SavedContactsPicker';
import { BOTAO_CLARO } from '../routing/nova-rota/estilos';

export function ClientRow({ cliente: c, copiado, onCopiar, onEditar }: { cliente: Cliente; copiado: boolean; onCopiar: () => void; onEditar: (focarCelular: boolean) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
      <span className="flex min-w-0 flex-[2_1_240px] flex-col gap-0.5">
        <strong className="text-[15.5px]">{c.nome}{c.cartorio && <span className="ml-2 rounded-full bg-[#EFE7FB] px-2.5 py-0.5 text-[13px] text-[#6B3FB0]">Cartório</span>}</strong>
        <span className="text-sm text-[#55657C]">{c.endereco || 'Sem endereço. Toque em Editar para completar.'}</span>
        {c.observacao && <span className="whitespace-pre-line text-sm">{c.observacao}</span>}
      </span>
      <span className="flex-[1_1_190px]">
        {c.celular
          ? <span className="inline-flex items-center gap-2.5 text-[15px] font-semibold"><Phone aria-hidden="true" className="h-5 w-5 text-[#166534]" />{formatarTelefone(c.celular)}</span>
          : <button type="button" onClick={() => onEditar(true)} aria-label={`Adicionar celular de ${c.nome}`} className="inline-flex min-h-11 items-center gap-2.5 text-[14.5px] font-bold text-terracotta-700"><Plus aria-hidden="true" className="h-5 w-5" />Adicionar celular</button>}
      </span>
      <span className="flex flex-wrap gap-2">
        <button type="button" onClick={onCopiar} disabled={!c.endereco} aria-label={`Copiar endereço de ${c.nome}`} className={BOTAO_CLARO}>{copiado ? <Check aria-hidden="true" className="h-[18px] w-[18px]" /> : <Copy aria-hidden="true" className="h-[18px] w-[18px]" />}{copiado ? 'Copiado' : 'Copiar endereço'}</button>
        <button type="button" onClick={() => onEditar(false)} aria-label={`Editar ${c.nome}`} className={BOTAO_CLARO}><Pencil aria-hidden="true" className="h-[18px] w-[18px]" />Editar</button>
      </span>
    </div>
  );
}
