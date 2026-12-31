import { useEffect, useRef, useState } from 'react';
import { avisoPix } from '../features/assinatura/assinatura';
import { situacaoPlano } from '../features/assinatura/situacao';
import { useAssinatura } from '../features/assinatura/useAssinatura';
import { PixPaymentDialog } from './assinatura/PixPaymentDialog';
import { PixRenewalStrip } from './assinatura/PixRenewalStrip';
import { PlanNotice } from './assinatura/PlanNotice';
import { InfoCard } from './configuracoes/SettingsCard';

/** Aviso no topo das telas, ou cartão completo (`emCartao`) em Configurações. */
export function CompanySubscriptionNotice({ emCartao = false }: { emCartao?: boolean }) {
  const { assinatura, empresaId, falhou, ocupado, recado, atualizar, executar } = useAssinatura();
  const [pagandoPix, setPagandoPix] = useState(false);
  const [voltou] = useState(() => /^#\/?assinatura\/?$/.test(window.location.hash));
  const conferiuVolta = useRef(false);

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

  // Quem paga por Pix recebe só a faixa fina (os detalhes ficam em Configurações). Plano em dia não precisa de aviso em todas as telas.
  const faixaPix = !emCartao && assinatura.forma === 'pix' && assinatura.estado !== 'suspensa';
  const semAviso = !emCartao && assinatura.estado === 'ativa' && !recado;
  const aviso = faixaPix ? avisoPix(assinatura) : null;
  // A janela do Pix fica sempre no mesmo lugar: o plano muda ao ser pago, e ela precisa continuar aberta para mostrar a confirmação.
  return <>
    {faixaPix ? aviso && <PixRenewalStrip aviso={aviso} onPagar={() => setPagandoPix(true)} />
      : !semAviso && <PlanNotice situacao={situacaoPlano(assinatura)} emCartao={emCartao} ocupado={ocupado} recado={recado}
        onPix={() => setPagandoPix(true)} onCartao={() => void executar('cartao')} onConferir={() => void executar('conferir')} />}
    {pagandoPix && <PixPaymentDialog onFechar={() => setPagandoPix(false)} />}
  </>;
}
