import { useEffect, useState } from 'react';
import { CircleCheck, Copy } from 'lucide-react';
import { ASSINATURA_MUDOU, dataHora } from '../../features/assinatura/assinatura';
import { conferirPix, gerarPix, RECEBEDOR_PIX, type PixAberto } from '../../features/assinatura/pix';
import { abrirRelato } from '../../features/suporte/relatos';
import { Dialog } from '../common/Dialog';
import { BOTAO_CLARO, BOTAO_ESCURO } from '../routing/nova-rota/estilos';

const INTERVALO_MS = 5000;

/** Mostra o QR Code e percebe sozinho quando o pagamento cai. */
export function PixPaymentDialog({ onFechar }: { onFechar: () => void }) {
  const [pix, setPix] = useState<PixAberto | null>(null);
  const [erro, setErro] = useState('');
  const [tentativa, setTentativa] = useState(0);
  const [copiado, setCopiado] = useState(false);
  const pago = pix?.status === 'approved';
  const vencido = Boolean(pix) && ['cancelled', 'rejected'].includes(pix!.status);

  useEffect(() => {
    let ativo = true;
    gerarPix().then(p => { if (ativo) setPix(p); }).catch((e: Error) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [tentativa]);

  const id = pix?.pix_id, esperando = Boolean(pix) && !pago && !vencido;
  useEffect(() => {
    if (!id || !esperando) return;
    let ativo = true, relogio: ReturnType<typeof setTimeout>;
    // Sem internet por um instante não é erro: tenta de novo na próxima volta.
    const conferir = async () => {
      try { const status = await conferirPix(id); if (ativo) setPix(p => (p && p.status !== status ? { ...p, status } : p)); } catch { /* Próxima volta. */ }
      if (ativo) relogio = setTimeout(conferir, INTERVALO_MS);
    };
    relogio = setTimeout(conferir, INTERVALO_MS);
    return () => { ativo = false; clearTimeout(relogio); };
  }, [id, esperando]);

  useEffect(() => { if (pago) window.dispatchEvent(new Event(ASSINATURA_MUDOU)); }, [pago]);

  const tentarDeNovo = () => { setErro(''); setPix(null); setCopiado(false); setTentativa(n => n + 1); };
  async function copiar() {
    try { await navigator.clipboard.writeText(pix?.qr || ''); setCopiado(true); } catch { setCopiado(false); }
  }

  return (
    <Dialog titulo="Pagar 1 mês com Pix" onFechar={onFechar}>
      {erro && <><p role="alert" className="font-semibold text-red-800">{erro}</p><button type="button" onClick={tentarDeNovo} className={BOTAO_ESCURO}>Tentar novamente</button><button type="button" onClick={() => { onFechar(); abrirRelato('pagamento'); }} className={BOTAO_CLARO}>Relatar problema</button></>}
      {!erro && !pix && <p role="status">Gerando o código Pix...</p>}
      {pago && (
        <div role="status" className="flex flex-col items-center gap-3 py-4 text-center">
          <CircleCheck aria-hidden="true" className="h-14 w-14 text-[#15803D]" />
          <strong className="text-lg">Pagamento confirmado</strong>
          <p>Seu plano ganhou mais 1 mês.</p>
          <button type="button" onClick={onFechar} className={BOTAO_ESCURO}>Voltar ao painel</button>
        </div>
      )}
      {vencido && <><p role="status">Este código expirou. Gere um novo para pagar.</p><button type="button" onClick={tentarDeNovo} className={BOTAO_ESCURO}>Gerar novo código</button></>}
      {esperando && !pix?.qr && <p role="status">O Mercado Pago está confirmando o seu pagamento. Você pode fechar esta janela.</p>}
      {esperando && pix?.qr && (
        <>
          <p><strong>R$ 149,90</strong> por mais 1 mês. Os dias restantes do período atual são mantidos.</p>
          <img src={`data:image/png;base64,${pix.qr_imagem}`} alt="QR Code do Pix" className="mx-auto h-56 w-56 max-w-full" />
          <p className="text-[14.5px] text-[#55657C]">No aplicativo do seu banco, escolha Pix e aponte para o QR Code. No celular, copie o código e use "Pix copia e cola".</p>
          <input readOnly aria-label="Código Pix copia e cola" value={pix.qr} onFocus={e => e.currentTarget.select()} className="h-12 w-full min-w-0 shrink-0 rounded-[10px] border border-[#B9C4D3] bg-slate-50 px-3.5 text-sm" />
          <button type="button" onClick={() => void copiar()} className={BOTAO_CLARO}><Copy aria-hidden="true" className="h-5 w-5" />{copiado ? 'Código copiado' : 'Copiar código Pix'}</button>
          <p className="rounded-[10px] bg-slate-100 px-3.5 py-3 text-[14.5px] leading-relaxed">No seu banco, o recebedor pode aparecer como <strong>{RECEBEDOR_PIX}</strong>, responsável pelo EntregaCondo.</p>
          <p role="status" className="text-center text-[14.5px] font-semibold">Aguardando o pagamento...</p>
          <p className="text-center text-[13px] text-[#55657C]">Vale até {dataHora(pix.expira_em)}. Após o pagamento, você pode fechar esta janela: a liberação é automática.</p>
        </>
      )}
    </Dialog>
  );
}
