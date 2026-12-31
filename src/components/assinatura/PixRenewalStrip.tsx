import { TriangleAlert } from 'lucide-react';
import type { AvisoPix } from '../../features/assinatura/assinatura';

const TOM: Record<AvisoPix['tom'], string> = {
  amarelo: 'border-[#EAB308] bg-[#FEF9C3] text-navy-800',
  laranja: 'border-orange-300 bg-orange-100 text-orange-950',
  vermelho: 'border-red-300 bg-red-100 text-red-900',
};

/** Faixa fina no topo de todas as telas para quem paga o plano por Pix. */
export function PixRenewalStrip({ aviso, onPagar }: { aviso: AvisoPix; onPagar: () => void }) {
  return (
    <section aria-label="Aviso do plano" className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b px-4 py-1.5 text-[14.5px] font-semibold sm:px-8 ${TOM[aviso.tom]}`}>
      <p className="flex min-w-0 flex-1 basis-52 items-center gap-2"><TriangleAlert aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />{aviso.texto}</p>
      <button type="button" onClick={onPagar} className="min-h-11 rounded-[10px] bg-navy-800 px-4 text-sm font-bold text-white hover:bg-navy-700">Pagar com Pix</button>
    </section>
  );
}
