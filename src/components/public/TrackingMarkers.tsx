import { ObterIconeVeiculo } from '../../assets/icons/vehicles/VehicleIcons';

/** Marcador do entregador no link do cliente: veículo em selo navy com halo pulsante. */
export function DriverPin({ tipo, desatualizado }: { tipo?: string | null; desatualizado?: boolean }) {
  return (
    <div className="relative flex select-none flex-col items-center" aria-label="Posição do entregador">
      <div className="relative flex h-14 w-14 items-center justify-center">
        {!desatualizado && <span className="absolute inset-0 animate-ping rounded-full bg-[#EA580C]/30" aria-hidden />}
        <span className="absolute inset-1 rounded-full bg-[#EA580C]/20" aria-hidden />
        <div className={`relative flex h-12 w-12 items-center justify-center rounded-full border-[3px] border-white shadow-[0_6px_16px_rgba(15,27,45,0.45)] ${desatualizado ? 'bg-slate-500' : 'bg-gradient-to-br from-[#0F1B2D] to-[#1E293B]'}`}>
          <ObterIconeVeiculo tipo={tipo || 'moto'} size={30} primaryColor="#F8FAFC" accentColor="#EA580C" />
        </div>
      </div>
      <span className="-mt-1 whitespace-nowrap rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#0F1B2D] shadow-md ring-1 ring-slate-200">
        {desatualizado ? 'Última posição' : 'Seu entregador'}
      </span>
    </div>
  );
}

/** Marcador do destino: pino azul com casinha. */
export function DestinationPin() {
  return (
    <div className="flex select-none flex-col items-center drop-shadow-md" aria-label="Seu endereço">
      <div className="flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-white bg-[#1D4ED8] shadow-lg">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M3 10.5 12 3l9 7.5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5.5 9.5V20h13V9.5" fill="#fff" fillOpacity=".18" stroke="#fff" strokeWidth="2.2" strokeLinejoin="round" />
          <rect x="10" y="14" width="4" height="6" rx="1" fill="#fff" />
        </svg>
      </div>
      <svg width="14" height="9" viewBox="0 0 14 9" className="-mt-0.5" aria-hidden>
        <path d="M7 9 0.8 0h12.4L7 9Z" fill="#1D4ED8" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <span className="mt-0.5 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#1D4ED8] shadow ring-1 ring-slate-200">Seu endereço</span>
    </div>
  );
}
