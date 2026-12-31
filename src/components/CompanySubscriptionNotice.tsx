import { useEffect, useRef, useState } from 'react';
import { requireCompanyId } from '../lib/company';
import { supabase } from '../lib/supabase';
import { ASSINATURA_MUDOU, avisoPix, dataHora, type Assinatura } from '../features/assinatura/assinatura';
import { PixPaymentDialog } from './assinatura/PixPaymentDialog';
import { PixRenewalStrip } from './assinatura/PixRenewalStrip';
import { InfoCard } from './configuracoes/SettingsCard';

const TROCAR_CARTAO = 'O cartão foi recusado. Entre no Mercado Pago com a conta usada na contratação, abra Assinaturas e troque o cartão. Se preferir, pague este mês com Pix.';

/** Faixa no topo das telas, ou cartão completo (`emCartao`) em Configurações. */
export function CompanySubscriptionNotice({ emCartao = false }: { emCartao?: boolean }) {
  const [subscription, setSubscription] = useState<Assinatura | null>(null);
  const [companyId, setCompanyId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState('');
  const [pagandoPix, setPagandoPix] = useState(false);
  const alive = useRef(true);
  const operation = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let active = true;
    let sequence = 0;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      const generation = ++sequence;
      clearTimeout(timer);
      try {
        const id = await requireCompanyId();
        const { data, error: err } = await supabase.rpc('obter_minha_assinatura', { p_empresa_id: id });
        if (err) throw err;
        const next = data as unknown as Assinatura;
        if (typeof next?.legado !== 'boolean' || typeof next?.operacional !== 'boolean') throw new Error();
        if (!active || generation !== sequence) return;
        setCompanyId(id); setSubscription(next); setError('');
        const expiry = Math.max(Date.parse(next.teste_fim || '') || 0, Date.parse(next.pago_ate || '') || 0);
        const remaining = expiry - Date.parse(next.servidor_em);
        timer = setTimeout(refresh, next.legado ? 300_000 : remaining > 0 ? Math.max(1000, Math.min(30_000, remaining + 100)) : 30_000);
      } catch {
        if (active && generation === sequence) {
          setCompanyId(''); setSubscription(null);
          setError('Não foi possível conferir a assinatura. Tente atualizar em instantes.');
          timer = setTimeout(refresh, 30_000);
        }
      }
    }
    void refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener(ASSINATURA_MUDOU, refresh);
    return () => { active = false; clearTimeout(timer); window.removeEventListener('focus', refresh); window.removeEventListener(ASSINATURA_MUDOU, refresh); };
  }, [revision]);

  async function billingAction(consultar: boolean) {
    if (operation.current || !companyId) return;
    operation.current = true; setBusy(true); setError(''); setMessage('');
    try {
      const id = await requireCompanyId();
      if (id !== companyId) throw new Error('Company changed');
      const { data, error: err } = await supabase.functions.invoke('assinatura-checkout', { body: { empresa_id: id, consultar } });
      if (!alive.current) return;
      if (await requireCompanyId() !== id) throw new Error('Company changed');
      if (err) {
        let detail: unknown;
        try { detail = (await err.context?.json())?.error; } catch { /* No JSON error body. */ }
        if (typeof detail === 'string' && detail.startsWith('Pagamentos ainda estão em validação')) {
          setError('As assinaturas estão em validação. A contratação real ainda não está disponível; seu teste continua até a data indicada.');
          return;
        }
        throw err;
      }
      if (consultar || data?.estado === 'authorized') {
        setMessage(data?.pagamento === 'approved' ? 'Pagamento confirmado pelo Mercado Pago. Seu acesso está atualizado.'
          : data?.pagamento === 'rejected' ? TROCAR_CARTAO
          : data?.estado === 'authorized'
          ? 'Contratação confirmada pelo Mercado Pago. A liberação paga depende da confirmação da mensalidade.'
          : data?.estado === 'sem_checkout' ? 'Nenhuma contratação iniciada. Você pode assinar pelo botão abaixo.'
          : 'Situação conferida. Se ainda estiver pendente, conclua a contratação no Mercado Pago.');
        setRevision(value => value + 1);
        return;
      }
      const url = new URL(data?.url);
      if (url.protocol !== 'https:' || !['www.mercadopago.com.br', 'mercadopago.com.br'].includes(url.hostname)) throw new Error();
      window.location.assign(url.href);
    } catch {
      if (alive.current) setError(consultar ? 'Não foi possível conferir o Mercado Pago. Tente novamente em instantes.' : 'Não foi possível abrir o pagamento. Tente novamente em instantes.');
    } finally {
      operation.current = false;
      if (alive.current) setBusy(false);
    }
  }
  const returned = /^#\/?assinatura\/?$/.test(window.location.hash);
  if (subscription?.legado) return emCartao ? <InfoCard titulo="Plano" texto="Sua empresa não tem cobrança de plano no momento." /> : null;
  if (!subscription) return error ? <section aria-label="Assinatura da empresa" className="px-6 py-3"><p role="alert">{error}</p><button onClick={() => setRevision(value => value + 1)} className="min-h-11 underline">Atualizar assinatura</button></section> : null;
  const trial = subscription.estado === 'teste';
  const paid = subscription.estado === 'ativa';
  const suspended = subscription.estado === 'suspensa';
  const grace = subscription.estado === 'tolerancia';
  const recusado = !paid && subscription.pagamento_estado === 'rejected';
  const authorized = subscription.checkout_estado === 'authorized';
  const paused = subscription.checkout_estado === 'paused';
  const canSubscribe = !paid && !suspended && !authorized && !paused;
  const pix = subscription.forma === 'pix';
  const janelaPix = pagandoPix && <PixPaymentDialog onFechar={() => setPagandoPix(false)} />;
  // Quem paga por Pix recebe só a faixa fina; os detalhes ficam em Configurações.
  if (!emCartao && pix && !suspended) {
    const aviso = avisoPix(subscription);
    return <>{aviso && <PixRenewalStrip aviso={aviso} onPagar={() => setPagandoPix(true)} />}{janelaPix}</>;
  }
  // Plano pago e em dia não precisa de aviso em todas as telas.
  if (!emCartao && paid && !message && !error && !returned) return null;
  const tone = !subscription.operacional || suspended ? 'border-red-200 bg-red-50' : grace ? 'border-amber-200 bg-amber-50' : 'border-[#E5E9F0] bg-white';
  return <section id="assinatura" aria-label="Assinatura da empresa" className={`text-sm text-slate-700 ${emCartao ? 'rounded-2xl border p-5 sm:px-[22px]' : 'border-b px-4 py-3 sm:px-8'} ${tone}`}>
    {emCartao && <h2 className="mb-3 text-[17px] font-extrabold text-navy-800">Plano</h2>}
    <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-3">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${paid ? 'bg-emerald-50 text-emerald-800' : trial ? 'bg-terracotta-50 text-terracotta-800' : grace ? 'bg-amber-100 text-amber-900' : 'bg-red-100 text-red-800'}`}>
            {trial ? `Teste grátis: ${subscription.dias_restantes} dias restantes` : paid ? 'Assinatura ativa' : suspended ? 'Assinatura suspensa' : grace ? (pix ? 'Plano vencido' : 'Mensalidade ainda não confirmada') : 'Seu período de acesso terminou'}
          </span>
          <span className="text-[13px] text-slate-600">Plano de R$ 149,90/mês por empresa · até 3 motoristas ativos e 1.000 atendimentos por mês.</span>
        </p>
        {authorized && <p className="mt-1.5 text-[13px] font-semibold text-navy-800">Contratação confirmada no Mercado Pago.{trial ? ` Primeira cobrança prevista para ${dataHora(subscription.cobranca_inicio || subscription.teste_fim)}.` : paid ? (subscription.proxima_cobranca ? ` Próxima cobrança em ${dataHora(subscription.proxima_cobranca)}.` : '') : ' Aguardando confirmação da mensalidade para liberar o período pago.'}</p>}
        {grace && <p className="mt-1.5 text-[13px] font-semibold text-amber-900">Você pode continuar trabalhando até {dataHora(subscription.acesso_ate)}. {pix ? 'Pague com Pix para renovar.' : 'Conferimos o pagamento sozinhos, de hora em hora.'}</p>}
        {recusado && <p className="mt-1.5 text-[13px] font-semibold text-red-800">{TROCAR_CARTAO}</p>}
        {subscription.checkout_pendente && !authorized && <p className="mt-1.5 text-[13px]">Contratação iniciada, ainda pendente. Continue no Mercado Pago para confirmar o meio de pagamento.</p>}
        {!subscription.operacional && <p className="mt-1.5 text-[13px] font-semibold text-red-800">Seus dados continuam disponíveis para consulta. Novas operações e conclusões de atendimentos ficam bloqueadas até a confirmação do pagamento.{suspended ? ' Consulte o suporte para regularizar a suspensão.' : ''}</p>}
        <details open={emCartao} className="group mt-1">
          <summary className="cursor-pointer list-none text-xs font-bold text-terracotta-700 hover:text-terracotta-800 [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Ver detalhes do plano</span><span className="hidden group-open:inline">Ocultar detalhes</span>
          </summary>
          <div className="mt-2 max-w-3xl space-y-1.5 text-[13px] leading-relaxed text-slate-600">
            {trial && <p>Seu teste vai até {dataHora(subscription.teste_fim)} (horário de Brasília). Você pode assinar agora: mantém os dias grátis e a primeira mensalidade fica prevista para o fim do teste. Depois, a cobrança é mensal pelo Mercado Pago. Também dá para pagar um mês de cada vez com Pix.</p>}
            {paid && <p>Acesso pago até {dataHora(subscription.pago_ate)}. {pix ? 'Você paga por Pix, um mês de cada vez. Avisamos 5 dias antes de vencer.' : 'A continuidade depende da confirmação das próximas mensalidades.'}</p>}
            {paused && <p>A recorrência está pausada no Mercado Pago. Confira e regularize a assinatura por lá.</p>}
            {subscription.checkout_estado === 'cancelled' && <p>A recorrência foi cancelada. Você pode contratar novamente quando não houver período pago ativo.</p>}
            {trial && !authorized && <p className="text-xs">Sem contratação, não há cobrança automática ao fim do teste. Após vencer, ficam disponíveis as consultas; operar exige pagamento confirmado.</p>}
            <p className="text-xs">Uso neste mês: {subscription.atendimentos_mes ?? 0} de {subscription.limite_atendimentos ?? 1000} atendimentos.</p>
          </div>
        </details>
      </div>
      <div className="flex flex-wrap gap-2">
        {canSubscribe && <button onClick={() => void billingAction(false)} disabled={busy || !companyId} className="min-h-10 rounded-lg bg-terracotta-600 px-4 py-2 text-[13px] font-bold text-white shadow-sm hover:bg-terracotta-700 disabled:opacity-50">{busy ? 'Aguarde…' : subscription.checkout_pendente ? 'Continuar contratação · R$ 149,90/mês' : 'Assinar no cartão · R$ 149,90/mês'}</button>}
        {subscription.pix_liberado && <button onClick={() => setPagandoPix(true)} disabled={!companyId} className="min-h-10 rounded-lg border-2 border-terracotta-600 bg-white px-4 py-2 text-[13px] font-bold text-terracotta-700 hover:bg-terracotta-50 disabled:opacity-50">Pagar 1 mês com Pix</button>}
        {(returned || authorized || subscription.checkout_pendente || (paid && !pix) || paused) && <button onClick={() => void billingAction(true)} disabled={busy || !companyId} className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-bold disabled:opacity-50">{busy ? 'Conferindo…' : 'Conferir no Mercado Pago'}</button>}
      </div>
    </div>
    {janelaPix}
    {returned && <p className="mx-auto mt-2 max-w-[1400px] text-[13px]">Você voltou do Mercado Pago. Confira a situação acima; voltar a esta página não confirma a contratação nem o pagamento.</p>}
    {message && <p role="status" className="mx-auto mt-2 max-w-[1400px] text-[13px] font-semibold text-emerald-800">{message}</p>}
    {error && <p role="alert" className="mx-auto mt-2 max-w-[1400px] text-[13px] text-red-700">{error}</p>}
  </section>;
}
