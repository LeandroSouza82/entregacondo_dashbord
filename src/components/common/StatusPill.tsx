import { deliveryStatus } from '../dashboard/deliveryStatus';

export type StatusLabel = ReturnType<typeof deliveryStatus>;

const STYLES: Record<StatusLabel, { pill: string; dot: string; text: string }> = {
  Entregue: { pill: 'bg-emerald-50 text-emerald-800', dot: 'bg-emerald-500', text: 'Entregue' },
  'Em rota': { pill: 'bg-navy-100 text-navy-700', dot: 'bg-navy-600', text: 'A caminho' },
  Ocorrência: { pill: 'bg-red-50 text-red-800', dot: 'bg-red-500', text: 'Com problema' },
  Cancelada: { pill: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400', text: 'Cancelada' },
  Reenviada: { pill: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400', text: 'Enviada de novo' },
  'Aguardando aceite': { pill: 'bg-amber-50 text-amber-900', dot: 'bg-amber-500', text: 'Esperando aceitar' },
  'Passada adiante': { pill: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400', text: 'Com outro motorista' },
  Pendente: { pill: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400', text: 'Pendente' },
};

export function statusText(status: string) {
  return STYLES[deliveryStatus(status)].text;
}

/** Status de entrega com cor e texto padronizados em todo o painel. */
export function StatusPill({ status }: { status: string }) {
  const style = STYLES[deliveryStatus(status)];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${style.pill}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {style.text}
    </span>
  );
}
