import type { SharedReceipt } from '../../features/receipts/receiptSharing';
import { receiptField, receiptLabel } from '../dashboard/receiptLabels';
import './receiptPrint.css';

export function ReceiptPrintCopy({ receipt, outcome }: { receipt: SharedReceipt; outcome: string }) {
  const failed = receipt.recebedor_tipo === 'tentativa_falha';
  const timeZone = 'America/Sao_Paulo';
  const media = [
    { label: 'Foto do atendimento', url: receipt.foto_url },
    { label: 'Assinatura registrada', url: receipt.assinatura_url },
  ].filter((item) => item.url);

  return <article className="receipt-print-copy" aria-hidden="true">
    <header>
      <p className="receipt-print-eyebrow">{failed ? 'Registro de tentativa de atendimento' : 'Comprovante de atendimento'}</p>
      <h1>{receipt.empresa_nome}</h1>
      <p className={failed ? 'receipt-print-result receipt-print-failed' : 'receipt-print-result'}>{outcome}</p>
    </header>
    <section>
      <h2>Dados do atendimento</h2>
      <dl>
        <div><dt>Cliente / local</dt><dd>{receipt.destinatario_nome}</dd></div>
        {receipt.endereco && <div><dt>Endereço</dt><dd>{receipt.endereco}</dd></div>}
        <div><dt>{failed ? 'Data e hora da tentativa' : 'Data e hora da conclusão'}</dt><dd>{new Date(receipt.concluida_em).toLocaleString('pt-BR', { timeZone, dateStyle: 'long', timeStyle: 'short' })} (Brasília)</dd></div>
        <div><dt>Tempo de atendimento</dt><dd>{Math.floor(receipt.duracao_segundos / 60)} min {receipt.duracao_segundos % 60}s</dd></div>
        {!failed && <div><dt>{receiptField(receipt.recebedor_tipo, receipt.tipo_tarefa)}</dt><dd>{[receiptLabel(receipt.recebedor_tipo), receipt.recebedor_nome].filter(Boolean).join(' · ')}</dd></div>}
        {failed && <div><dt>Motivo da falha</dt><dd>{receipt.motivo_falha?.trim() || 'Motivo não informado no registro.'}</dd></div>}
      </dl>
    </section>
    {receipt.observacao && <section><h2>Observações do atendimento</h2><p>{receipt.observacao}</p></section>}
    <section>
      <h2>Evidências do atendimento</h2>
      {media.length ? <div className="receipt-print-media">{media.map((item) => <figure key={item.label}>
        <figcaption>{item.label}</figcaption>
        <img src={item.url!} alt={item.label} referrerPolicy="no-referrer" />
      </figure>)}</div> : <p>Sem foto ou assinatura anexada ao registro.</p>}
    </section>
    <footer>
      <p>Identificação do atendimento: {receipt.entrega_id}</p>
      <p>Comprovante gerado digitalmente pela plataforma EntregaCondo · entregacondo.com.br</p>
    </footer>
  </article>;
}
