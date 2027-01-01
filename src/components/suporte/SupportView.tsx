import { useState } from 'react';
import type { Assunto } from '../../features/suporte/relatos';
import { useAvisosSuporte } from '../../features/suporte/useAvisosSuporte';
import { ContactCard } from './ContactCard';
import { MyReports } from './MyReports';
import { ReportForm } from './ReportForm';
import { ReportInbox } from './ReportInbox';
import { TrialAlerts } from './TrialAlerts';

const ABA = 'min-h-12 border-b-[3px] px-1 text-[15px] font-bold ';

export function SupportView({ assunto, telaAnterior }: { assunto: Assunto | ''; telaAnterior: string }) {
  const avisos = useAvisosSuporte();
  const [aba, setAba] = useState<'relatar' | 'recebidos' | 'alertas' | null>(null);
  const [revisao, setRevisao] = useState(0);
  const suporte = avisos !== null;
  const nome = (texto: string, total: number) => total ? `${texto} (${total})` : texto;
  // O suporte entra direto na caixa de entrada, a menos que tenha vindo relatar algo.
  const atual = aba ?? (suporte && !assunto ? 'recebidos' : 'relatar');
  return (
    <div className="flex flex-col gap-5 text-navy-800">
      <header>
        <h1 className="text-[28px] font-extrabold tracking-tight">Relatar problema</h1>
        <p className="mt-1 text-[15px] text-[#55657C]">Descreva o que aconteceu e, se possível, anexe uma captura de tela.</p>
      </header>
      {suporte && <div role="tablist" aria-label="Suporte" className="flex flex-wrap gap-x-6 border-b border-[#D3DBE6]">
        {([['recebidos', nome('Relatos recebidos', avisos.relatos)], ['alertas', nome('Alertas do teste grátis', avisos.alertas)], ['relatar', 'Enviar relato']] as const).map(([id, nome]) => <button key={id} type="button" role="tab" aria-selected={atual === id} onClick={() => setAba(id)} className={ABA + (atual === id ? 'border-terracotta-600' : 'border-transparent text-[#55657C]')}>{nome}</button>)}
      </div>}
      {suporte && atual === 'recebidos' ? <ReportInbox /> : suporte && atual === 'alertas' ? <TrialAlerts /> : (
        <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
          <ReportForm key={assunto} assuntoInicial={assunto} telaAnterior={telaAnterior} onEnviado={() => setRevisao(n => n + 1)} />
          <div className="flex flex-col gap-5"><MyReports revisao={revisao} /><ContactCard /></div>
        </div>
      )}
    </div>
  );
}
