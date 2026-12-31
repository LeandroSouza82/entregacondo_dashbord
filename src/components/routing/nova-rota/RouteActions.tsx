import { Copy, MessageCircle } from 'lucide-react';
import { BOTAO_CLARO } from './estilos';

export function RouteActions({ motorista, enviando, temParadas, temUltimaRota, onEnviar, onWhatsApp, onCopiar }: {
  motorista: string;
  enviando: boolean;
  temParadas: boolean;
  /** Depois do envio, WhatsApp e Copiar passam a valer para a última rota enviada. */
  temUltimaRota: boolean;
  onEnviar: () => void;
  onWhatsApp: () => void;
  onCopiar: () => void;
}) {
  const ultima = !temParadas && temUltimaRota;
  const compartilhar = temParadas || ultima;
  return (
    <>
      <button type="button" onClick={onEnviar} disabled={enviando || !motorista || !temParadas}
        className="hidden min-h-14 w-full rounded-xl bg-terracotta-600 px-4 text-[17px] font-extrabold text-white transition-colors hover:bg-terracotta-700 disabled:opacity-50 lg:block">
        {enviando ? 'Enviando…' : `Enviar rota para ${motorista || 'o motorista'}`}
      </button>
      {ultima && <p className="text-sm font-bold text-navy-800">Última rota enviada</p>}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={onWhatsApp} disabled={!compartilhar} className={`${BOTAO_CLARO} flex-1 basis-40`}><MessageCircle className="h-[18px] w-[18px]" />Enviar pelo WhatsApp</button>
        <button type="button" onClick={onCopiar} disabled={!compartilhar} className={`${BOTAO_CLARO} flex-1 basis-40`}><Copy className="h-[18px] w-[18px]" />Copiar lista</button>
      </div>
    </>
  );
}
