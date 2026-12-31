import { imagemDoMapa, linhasDoComprovante, localDaConfirmacao, naoRealizado, resultado, type DadosDoComprovante } from '../../features/receipts/dadosDoComprovante';
import './receiptPrint.css';

/** Cópia para o PDF: fica oculta na tela e é a única parte que sai na impressão. */
export function ReceiptPrintCopy({ receipt }: { receipt: DadosDoComprovante }) {
  const failed = naoRealizado(receipt), local = localDaConfirmacao(receipt), mapa = local && imagemDoMapa(local);
  const media = [
    { label: 'Foto do atendimento', url: receipt.foto_url },
    { label: 'Assinatura de quem recebeu', url: receipt.assinatura_url },
  ].filter((item) => item.url);

  return <article className="receipt-print-copy" aria-hidden="true">
    <header>
      <img data-complementar src="/favicon.svg" alt="" className="receipt-print-logo" />
      <p className="receipt-print-eyebrow">{failed ? 'Registro de tentativa de atendimento' : 'Comprovante de atendimento'}</p>
      <h1>{receipt.empresa_nome}</h1>
      <p className={failed ? 'receipt-print-result receipt-print-failed' : 'receipt-print-result'}>{resultado(receipt)}</p>
    </header>
    <section>
      <h2>Dados do atendimento</h2>
      <dl>
        {([['Cliente / local', receipt.destinatario_nome], ['Endereço', receipt.endereco || ''], ...linhasDoComprovante(receipt)])
          .filter(([, valor]) => valor).map(([nome, valor]) => <div key={nome}><dt>{nome}</dt><dd>{valor}</dd></div>)}
      </dl>
    </section>
    <section>
      <h2>Evidências do atendimento</h2>
      {media.length ? <div className="receipt-print-media">{media.map((item) => <figure key={item.label}>
        <figcaption>{item.label}</figcaption>
        <img src={item.url!} alt={item.label} referrerPolicy="no-referrer" />
      </figure>)}</div> : <p>Sem foto ou assinatura anexada ao registro.</p>}
    </section>
    {local && <section className="receipt-print-map">
      <h2>Local da confirmação</h2>
      {mapa && <img data-complementar src={mapa} alt="Mapa do local da confirmação" referrerPolicy="strict-origin-when-cross-origin" />}
      <p>Posição do celular do motorista no momento do registro: {local.lat.toFixed(6)}, {local.lng.toFixed(6)}</p>
    </section>}
    <footer>
      <p>Identificação do atendimento: {receipt.entrega_id}</p>
      <p>Comprovante gerado digitalmente pela plataforma EntregaCondo · entregacondo.com.br</p>
    </footer>
  </article>;
}
