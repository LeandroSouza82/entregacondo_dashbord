import React from 'react';
import { Marker } from 'react-map-gl/mapbox';
import { VeiculoVistoDeCima } from '../../assets/icons/vehicles/TopDownVehicles';
import type { Afastamento } from '../../features/routes/utils/separarVeiculos';
import { nomeCurto } from '../../lib/nomeCurto';
import type { MotoristaVeiculoMapa } from '../../features/routes/utils/vehicleMovement';

interface VehicleMapMarkerProps {
  veiculo: MotoristaVeiculoMapa;
  rotulo?: string;
  /** Quando há outro veículo no mesmo lugar. */
  afastamento?: Afastamento;
  onClick?: (veiculo: MotoristaVeiculoMapa) => void;
  selecionado?: boolean;
}

export const VehicleMapMarker: React.FC<VehicleMapMarkerProps> = ({
  veiculo,
  rotulo,
  afastamento,
  onClick,
  selecionado = false,
}) => {
  const { coordenadas, nome, veiculo_tipo, veiculo_placa, status, vistoHa } = veiculo;
  const bearing = coordenadas.bearing ?? 0;
  const isEmRota = status === 'em_rota';
  const etiqueta = rotulo || nomeCurto(nome || 'Motorista', []);

  return (
    <Marker
      longitude={coordenadas.lng}
      latitude={coordenadas.lat}
      anchor="center"
      offset={[afastamento?.lado ?? 0, 0]}
      style={{
        transition: 'all 1.2s cubic-bezier(0.25, 1, 0.5, 1)',
        willChange: 'transform',
        zIndex: selecionado ? 40 : vistoHa ? 20 : 30,
      }}
      onClick={(e: { originalEvent: MouseEvent }) => {
        e.originalEvent.stopPropagation();
        onClick?.(veiculo);
      }}
    >
      <div className="relative group cursor-pointer select-none flex flex-col items-center">
        {/* Tag flutuante com nome, status em tempo real e placa */}
        <div
          style={{ marginTop: -(afastamento?.etiqueta ?? 0) }}
          className={`absolute -top-6 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#0B1320]/95 backdrop-blur-md text-white text-[10px] font-bold whitespace-nowrap shadow-lg border transition-all flex items-center gap-1.5 z-30 pointer-events-none ${
            selecionado
              ? 'border-[#EA580C] ring-2 ring-[#EA580C]/25 scale-105'
              : 'border-white/20 opacity-95 group-hover:opacity-100 group-hover:scale-105'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              vistoHa ? 'bg-slate-400' : isEmRota ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
            }`}
          />
          <span className="tracking-tight">{etiqueta}</span>
          {vistoHa && <span className="font-semibold text-slate-300">visto há {vistoHa}</span>}
          {veiculo_placa && !vistoHa && (
            <span className="text-[9px] text-slate-300 font-mono font-semibold bg-white/10 px-1 rounded">
              {veiculo_placa}
            </span>
          )}
        </div>

        {/* Só o veículo visto de cima, girando conforme o rumo (estilo Uber/99/iFood) */}
        <div className={`transition-transform duration-300 ${selecionado ? 'scale-110' : 'group-hover:scale-105'}`}>
          <VeiculoVistoDeCima tipo={veiculo_tipo} rumo={bearing} escala={0.95} apagado={!!vistoHa} destaque={selecionado} />
        </div>
      </div>
    </Marker>
  );
};
