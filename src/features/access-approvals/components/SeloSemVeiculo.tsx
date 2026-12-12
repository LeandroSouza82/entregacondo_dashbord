import React from 'react';
import { AlertTriangle } from 'lucide-react';

/** Motorista com vínculo aprovado que ainda não cadastrou o veículo. */
export const SeloSemVeiculo: React.FC = () => (
  <div className="space-y-1">
    <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-bold text-orange-800">
      <AlertTriangle className="h-3 w-3" />
      Aguardando cadastro do veículo
    </span>
    <p className="text-[10px] text-slate-500">
      Aprovado, mas ainda não pode operar. O motorista precisa cadastrar o veículo pelo app.
    </p>
  </div>
);
