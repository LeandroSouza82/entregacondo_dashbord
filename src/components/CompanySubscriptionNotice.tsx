import { useEffect, useRef, useState } from 'react';
import { useDestino } from '../features/configuracoes/destino';
import { avisoPix } from '../features/assinatura/assinatura';
import { situacaoPlano } from '../features/assinatura/situacao';
import { useAssinatura } from '../features/assinatura/useAssinatura';
import { CancelSubscriptionDialog, ChangeCardDialog } from './assinatura/CardDialogs';
import { PixPaymentDialog } from './assinatura/PixPaymentDialog';
import { PixRenewalStrip } from './assinatura/PixRenewalStrip';
import { PlanNotice } from './assinatura/PlanNotice';
import { InfoCard } from './configuracoes/SettingsCard';

/** Aviso no topo das telas, ou cartão completo (`emCartao`) em Configurações. */
export function CompanySubscriptionNotice({ emCartao = false }: { emCartao?: boolean }) {
  const { assinatura, empresaId, falhou, ocupado, recado, atualizar, executar } = useAssinatura();
  const [janela, setJanela] = useState<'pix' | 'trocar' | 'cancelar' | null>(null);
  const [voltou] = useState(() => /^#\/?assinatura\/?$/.test(window.location.hash));
  const conferiuVolta = useRef(false);

  useDestino('plano', emCartao && Boolean(assinatura) && !assinatura?.legado, () => document.getElementById('assinatura'));

  // Quem volta do Mercado Pago não precisa apertar nada: conferimos na hora.
  useEffect(() => {
    if (!voltou || !empresaId || !assinatura || assinatura.legado || conferiuVolta.current) return;
    conferiuVolta.current = true;
    void executar('conferir');
  }, [voltou, empresaId, assinatura, executar]);

  if (assinatura?.legado) return emCartao ? <InfoCard titulo="Plano" texto="Sua empresa não tem cobrança de plano no momento." /> : null;
  if (!assinatura) return falhou ? (
    <section aria-label="Assinatura da empresa" className="flex flex-wrap items-center gap-x-4 px-4 py-1 text-sm sm:px-8">
      <p role="alert">Não foi possível conferir o plano agora.</p>
      <button type="button" onClick={atualizar} className="min-h-11 font-semibold underline">Tentar novamente</button>
    </section>
  ) : null;

  const fechar = () => setJanela(null);
  const confirmar = (acao: 'trocar' | 'cancelar') => void executar(acao).then(fechar);
  // Quem precisa renovar recebe só a faixa fina (os detalhes ficam em Configurações). Plano em dia não precisa de aviso em todas as telas.
  const faixaPix = !emCartao && (assinatura.forma === 'pix' || (assinatura.estado === 'ativa' && !assinatura.forma && !recado)) && assinatura.estado !== 'suspensa';
  const semAviso = !emCartao && assinatura.estado === 'ativa' && !recado;
  const aviso = faixaPix ? avisoPix(assinatura) : null;
  // A janela do Pix fica sempre no mesmo lugar: o plano muda ao ser pago, e ela precisa continuar aberta para mostrar a confirmação.
  return <>
    {faixaPix ? aviso && <PixRenewalStrip aviso={aviso} onPagar={() => setJanela('pix')} />
      : !semAviso && <PlanNotice situacao={situacaoPlano(assinatura)} emCartao={emCartao} ocupado={ocupado} recado={recado}
        onPix={() => setJanela('pix')} onCartao={() => void executar('cartao')} onConferir={() => void executar('conferir')}
        onTrocar={() => setJanela('trocar')} onCancelar={() => setJanela('cancelar')} />}
    {janela === 'pix' && <PixPaymentDialog onFechar={fechar} />}
    {janela === 'trocar' && <ChangeCardDialog assinatura={assinatura} ocupado={ocupado === 'trocar'} onConfirmar={() => confirmar('trocar')} onFechar={fechar} />}
    {janela === 'cancelar' && <CancelSubscriptionDialog assinatura={assinatura} ocupado={ocupado === 'cancelar'} onConfirmar={() => confirmar('cancelar')} onFechar={fechar} />}
  </>;
}
