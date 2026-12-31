import { useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Link2, MessageCircle, Printer } from 'lucide-react';
import type { Comprovante } from '../../features/receipts/buscarComprovantes';
import type { DadosDoComprovante } from '../../features/receipts/dadosDoComprovante';
import { cancelarLinkDoCliente, linkDoCliente, mensagemDoComprovante } from '../../features/receipts/enviarComprovante';
import { printReceipt, waitForReceiptPrintImages } from '../../features/receipts/receiptPrinting';
import { salvarCelularDoCliente, telefoneDaEntrega } from '../../features/deliveries/resolverOcorrencia';
import { copiarTexto } from '../../lib/copiarTexto';
import { PhoneForm } from '../deliveries/PhoneForm';
import { formatarTelefone } from '../routing/SavedContactsPicker';
import { BOTAO_CLARO } from '../routing/nova-rota/estilos';
import { ReceiptPrintCopy } from './ReceiptPrintCopy';

type Tarefa = 'whatsapp' | 'link' | 'pdf' | 'cancelar';

export function ReceiptActions({ comprovante, dados, semImagens, onCelularSalvo }: { comprovante: Comprovante; dados: DadosDoComprovante; semImagens: boolean; onCelularSalvo?: () => void }) {
  const e = comprovante.entregas;
  const [celular, setCelular] = useState(() => telefoneDaEntrega(e));
  const [ocupado, setOcupado] = useState<Tarefa | ''>('');
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');

  async function executar(tarefa: Tarefa, acao: () => Promise<string>) {
    setOcupado(tarefa); setAviso(''); setErro('');
    try { setAviso(await acao()); } catch (falha) { setErro(falha instanceof Error ? falha.message : 'Não foi possível concluir. Tente novamente.'); }
    finally { setOcupado(''); }
  }

  function enviar() {
    // A aba abre no próprio toque; aberta depois de criar o link, o navegador a bloquearia.
    const aba = window.open('', '_blank');
    if (aba) aba.opener = null;
    void executar('whatsapp', async () => {
      try {
        const destino = `https://wa.me/${celular}?text=${encodeURIComponent(mensagemDoComprovante(dados, await linkDoCliente(comprovante)))}`;
        if (aba && !aba.closed) aba.location.replace(destino); else window.location.assign(destino);
      } catch (falha) { aba?.close(); throw falha; }
      return 'Mensagem preparada no WhatsApp. Confira e toque em enviar.';
    });
  }

  const copiar = () => executar('link', async () => {
    const link = await linkDoCliente(comprovante);
    try { await copiarTexto(link.url); } catch { throw new Error('Não foi possível copiar o link. Tente novamente.'); }
    return `Link copiado. Disponível até ${new Date(link.expiresAt).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}.`;
  });

  const salvarPdf = () => executar('pdf', async () => {
    if (semImagens) throw new Error('As imagens não foram carregadas. Feche e abra o comprovante novamente antes de gerar o PDF.');
    let prazo: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([waitForReceiptPrintImages(), new Promise<never>((_, recusar) => { prazo = setTimeout(() => recusar(new Error('As evidências demoraram para carregar. Tente novamente.')), 10_000); })]);
    } finally { clearTimeout(prazo); }
    printReceipt(dados.destinatario_nome);
    return '';
  });

  const cancelar = () => executar('cancelar', async () => { await cancelarLinkDoCliente(comprovante.entrega_id); return 'O link enviado ao cliente foi cancelado.'; });

  return (
    <section aria-label="Enviar comprovante" className="flex flex-col gap-3 rounded-xl bg-[#F4F6F9] p-4 text-[14.5px]">
      {!celular && <PhoneForm nome={dados.destinatario_nome} onSalvar={async digitado => { setCelular(await salvarCelularDoCliente(e, digitado)); setAviso('Celular salvo no cadastro do cliente.'); onCelularSalvo?.(); }} />}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
        {celular && <button type="button" disabled={Boolean(ocupado)} onClick={enviar} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-[#166534] px-5 text-[14.5px] font-bold text-white hover:bg-[#14532D] disabled:opacity-60"><MessageCircle aria-hidden="true" className="h-5 w-5" />{ocupado === 'whatsapp' ? 'Preparando...' : 'Enviar no WhatsApp'}</button>}
        <button type="button" disabled={Boolean(ocupado)} onClick={() => void salvarPdf()} className={BOTAO_CLARO}><Printer aria-hidden="true" className="h-5 w-5" />{ocupado === 'pdf' ? 'Preparando...' : 'Salvar em PDF'}</button>
        <button type="button" disabled={Boolean(ocupado)} onClick={() => void copiar()} className={BOTAO_CLARO}><Link2 aria-hidden="true" className="h-5 w-5" />{ocupado === 'link' ? 'Gerando link...' : 'Copiar link'}</button>
      </div>
      {celular && <p className="text-[#55657C]">O envio será feito para {formatarTelefone(celular)}, com um link válido por 30 dias.</p>}
      {aviso && <p role="status" className="flex items-center gap-2 font-semibold text-[#14532D]"><CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />{aviso}</p>}
      {erro && <p role="alert" className="font-semibold text-red-800">{erro}</p>}
      <div className="flex flex-wrap items-center gap-x-3 text-[13px] text-[#55657C]"><span>Ao gerar um novo link em outra ocasião, o anterior deixa de funcionar.</span><button type="button" disabled={Boolean(ocupado)} onClick={() => void cancelar()} className="min-h-11 font-bold underline underline-offset-4 hover:text-navy-800 disabled:opacity-60">{ocupado === 'cancelar' ? 'Cancelando...' : 'Cancelar link já enviado'}</button></div>
      {createPortal(<div className="receipt-print-portal"><ReceiptPrintCopy receipt={dados} /></div>, document.body)}
    </section>
  );
}
