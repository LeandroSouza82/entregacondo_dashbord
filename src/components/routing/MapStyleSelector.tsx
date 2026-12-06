import React from 'react';
import { MAP_STYLES } from './mapStyles';

interface MapStyleSelectorProps {
  value: string;
  onChange: (styleUrl: string) => void;
  className?: string;
}

/** Seletor segmentado de estilo do mapa (Ruas, Satélite, Noturno). Componente controlado. */
export const MapStyleSelector: React.FC<MapStyleSelectorProps> = ({ value, onChange, className = '' }) => (
  <div
    role="group"
    aria-label="Estilo do mapa"
    className={`inline-flex items-center p-0.5 bg-slate-100 rounded-lg gap-0.5 ${className}`}
  >
    {MAP_STYLES.map((st) => {
      const Icon = st.icon;
      const isActive = value === st.styleUrl;
      return (
        <button
          key={st.id}
          data-testid={`map-style-${st.id}`}
          type="button"
          aria-pressed={isActive}
          onClick={() => onChange(st.styleUrl)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
            isActive
              ? 'bg-white text-navy-900 shadow-sm'
              : 'text-slate-500 hover:text-navy-900'
          }`}
          title={`Alternar visualização para ${st.label}`}
        >
          <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-terracotta-600' : 'text-slate-400'}`} />
          <span>{st.label}</span>
        </button>
      );
    })}
  </div>
);
