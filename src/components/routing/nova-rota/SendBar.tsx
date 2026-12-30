/** Celular: resumo e botão de enviar sempre à vista, logo acima do menu. */
export function SendBar({ paradas, detalhe, motorista, enviando, onEnviar }: {
  paradas: number;
  detalhe: string;
  motorista: string;
  enviando: boolean;
  onEnviar: () => void;
}) {
  return (
    <div className="fixed inset-x-0 bottom-[calc(65px+max(8px,env(safe-area-inset-bottom)))] z-30 flex items-center gap-3 border-t border-[#D3DBE6] bg-white px-3.5 py-2.5 lg:hidden">
      <p className="min-w-0 flex-1 text-navy-800">
        <strong className="block text-[15px]">{paradas} {paradas === 1 ? 'parada' : 'paradas'}</strong>
        <span className="block truncate text-[13px] text-[#55657C]">{detalhe}</span>
      </p>
      <button type="button" onClick={onEnviar} disabled={enviando || !motorista} className="min-h-[50px] max-w-[60%] truncate rounded-xl bg-terracotta-600 px-[18px] text-[15px] font-extrabold text-white disabled:opacity-60">
        {enviando ? 'Enviando…' : `Enviar para ${motorista || 'motorista'}`}
      </button>
    </div>
  );
}
