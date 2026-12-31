import { dataHora, type Assinatura } from '../../features/assinatura/assinatura';
import { Dialog } from '../common/Dialog';
import { BOTAO_CLARO, BOTAO_ESCURO } from '../routing/nova-rota/estilos';

type Props = { assinatura: Assinatura; ocupado: boolean; onConfirmar: () => void; onFechar: () => void };

/** Até quando o que já foi pago (ou o teste) vale, ou null se já terminou. */
function liberadoAte(a: Assinatura): string | null {
  const fim = Math.max(Date.parse(a.teste_fim || '') || 0, Date.parse(a.pago_ate || '') || 0);
  return fim > Date.parse(a.servidor_em) ? dataHora(new Date(fim).toISOString()) : null;
}

/** O número do cartão é informado somente na página do Mercado Pago. */
export function ChangeCardDialog({ assinatura, ocupado, onConfirmar, onFechar }: Props) {
  const ate = liberadoAte(assinatura);
  return (
    <Dialog titulo="Trocar cartão" ocupado={ocupado} onFechar={onFechar}>
      <p>Você será direcionado ao Mercado Pago para informar o novo cartão com segurança. O EntregaCondo não recebe os dados do cartão.</p>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>O cartão atual permanece ativo até a confirmação do novo.</li>
        <li>{ate ? <>A próxima cobrança será feita somente em <strong>{ate}</strong>.</> : 'A mensalidade em aberto será cobrada no novo cartão.'}</li>
      </ul>
      <div className="flex flex-col gap-2.5 sm:flex-row-reverse">
        <button type="button" disabled={ocupado} onClick={onConfirmar} className={BOTAO_ESCURO}>{ocupado ? 'Abrindo…' : 'Continuar para o Mercado Pago'}</button>
        <button type="button" disabled={ocupado} onClick={onFechar} className={BOTAO_CLARO}>Voltar</button>
      </div>
    </Dialog>
  );
}

export function CancelSubscriptionDialog({ assinatura, ocupado, onConfirmar, onFechar }: Props) {
  const ate = liberadoAte(assinatura);
  return (
    <Dialog titulo="Cancelar assinatura" ocupado={ocupado} onFechar={onFechar}>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Nenhuma nova cobrança será feita no cartão.</li>
        <li>{ate ? <>Seu acesso continua liberado até <strong>{ate}</strong>.</> : <><strong>O acesso será encerrado imediatamente</strong>, pois não há período pago em aberto.</>}</li>
        <li>Seus dados permanecem armazenados, e você pode assinar novamente quando desejar.</li>
      </ul>
      <p className="text-[14.5px] text-[#55657C]">O cancelamento não devolve valores já pagos.</p>
      <div className="flex flex-col gap-2.5 sm:flex-row-reverse">
        <button type="button" disabled={ocupado} onClick={onConfirmar} className="min-h-12 rounded-[10px] bg-red-800 px-5 text-[15px] font-bold text-white hover:bg-red-900 disabled:opacity-60">{ocupado ? 'Cancelando…' : 'Confirmar cancelamento'}</button>
        <button type="button" disabled={ocupado} onClick={onFechar} className={BOTAO_CLARO}>Manter assinatura</button>
      </div>
    </Dialog>
  );
}
