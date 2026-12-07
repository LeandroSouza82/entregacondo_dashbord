import { useRef } from 'react';
import { VeiculoVistoDeCima, rumoEntre } from '../../assets/icons/vehicles/TopDownVehicles';
import type { TrackingPoint } from './arrivalTracking';

/** Gira o veículo pelo deslocamento real; antes de andar, aponta para o destino. */
export function useRumo(posicao: TrackingPoint | null | undefined, destino: TrackingPoint) {
  const ultimo = useRef<TrackingPoint | null>(null);
  const rumo = useRef<number | null>(null);
  if (posicao) {
    const ant = ultimo.current;
    const moveu = ant && Math.hypot(posicao.latitude - ant.latitude, posicao.longitude - ant.longitude) > 0.00004;
    if (ant && moveu) rumo.current = rumoEntre(ant, posicao);
    if (!ant || moveu) ultimo.current = posicao;
    if (rumo.current === null) rumo.current = rumoEntre(posicao, destino);
  }
  return rumo.current ?? 0;
}

/** Entregador no link do cliente: só o veículo, visto de cima. */
export function DriverPin({ tipo, rumo, desatualizado }: { tipo?: string | null; rumo: number; desatualizado?: boolean }) {
  return (
    <div className="select-none" role="img" aria-label={desatualizado ? 'Última posição conhecida do entregador' : 'Posição do entregador'} title={desatualizado ? 'Última posição conhecida' : 'Seu entregador'}>
      <VeiculoVistoDeCima tipo={tipo} rumo={rumo} apagado={desatualizado} />
    </div>
  );
}

/** Destino: pino azul com casinha. */
export function DestinationPin() {
  return (
    <div className="flex select-none flex-col items-center drop-shadow-md" role="img" aria-label="Seu endereço">
      <div className="flex h-10 w-10 items-center justify-center rounded-full border-[3px] border-white bg-[#1D4ED8] shadow-lg">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M3 10.5 12 3l9 7.5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5.5 9.5V20h13V9.5" fill="#fff" fillOpacity=".18" stroke="#fff" strokeWidth="2.2" strokeLinejoin="round" />
          <rect x="10" y="14" width="4" height="6" rx="1" fill="#fff" />
        </svg>
      </div>
      <svg width="14" height="9" viewBox="0 0 14 9" className="-mt-0.5" aria-hidden>
        <path d="M7 9 0.8 0h12.4L7 9Z" fill="#1D4ED8" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
