import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface AvisoMotoristasSemVeiculoProps {
  total: number;
  onVer: () => void;
}

/** Destaca motoristas aprovados que ainda não cadastraram o veículo. */
export const AvisoMotoristasSemVeiculo: React.FC<AvisoMotoristasSemVeiculoProps> = ({ total, onVer }) => {
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 flex-shrink-0" />
        <span>
          <strong>
            {total === 1 ? '1 motorista aprovado' : `${total} motoristas aprovados`} sem veículo cadastrado.
          </strong>{' '}
          {total === 1 ? 'Ele ainda não pode' : 'Eles ainda não podem'} operar até cadastrar o veículo pelo app.
        </span>
      </div>
      <button
        type="button"
        onClick={onVer}
        className="h-8 rounded-lg bg-white px-3 text-xs font-bold text-orange-800 shadow-sm hover:bg-orange-100"
      >
        Ver motoristas
      </button>
    </div>
  );
};
