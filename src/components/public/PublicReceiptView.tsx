import {receiptShareTokenValid,readSharedReceipt,type SharedReceipt} from '../../features/receipts/receiptSharing';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ReceiptContent } from '../receipts/ReceiptContent';
import { ReceiptPrintCopy } from '../receipts/ReceiptPrintCopy';
import { naoRealizado } from '../../features/receipts/dadosDoComprovante';
import { printReceipt, waitForReceiptPrintImages } from '../../features/receipts/receiptPrinting';
import { supabase, supabaseUrl } from '../../lib/supabase';
import { AlertCircle, Loader2, Printer } from 'lucide-react';

export function PublicReceiptView({token}: {token:string}) {
  return <ReceiptSession key={token} token={token}/>;
}

function ReceiptSession({token}: {token:string}) {
  const [state,setState]=useState<{receipt:SharedReceipt|null;loading:boolean;error:string}>(()=>({receipt:null,loading:receiptShareTokenValid(token),error:receiptShareTokenValid(token)?'':'Link antigo ou inválido. Solicite um novo comprovante à empresa.'}));
  const [printing,setPrinting]=useState(false);
  const [printError,setPrintError]=useState('');
  const printRequest=useRef<AbortController|null>(null);
  const {receipt,loading,error}=state;
  useEffect(()=>{
    let active=true, inFlight=false;
    let poll:ReturnType<typeof setTimeout>|undefined, expiry:ReturnType<typeof setTimeout>|undefined;
    const controller=new AbortController();
    const robots=document.createElement('meta');robots.name='robots';robots.content='noindex, nofollow, noarchive';document.head.append(robots);
    const referrer=document.createElement('meta');referrer.name='referrer';referrer.content='no-referrer';document.head.append(referrer);
    function hide(message:string) {printRequest.current?.abort();setState({receipt:null,loading:false,error:message});}
    async function refresh() {
      if (!active || inFlight) return;
      inFlight=true;
      clearTimeout(poll);
      try {
        const request=new AbortController();
        const abort=()=>request.abort();
        controller.signal.addEventListener('abort',abort,{once:true});
        const timeout=setTimeout(abort,10000);
        let result;
        try {result=await supabase.rpc('obter_comprovante_compartilhado',{p_token:token}).abortSignal(request.signal);}
        finally {clearTimeout(timeout);controller.signal.removeEventListener('abort',abort);}
        if (!active) return;
        if (result.error) throw result.error;
        const next=readSharedReceipt(result.data,supabaseUrl);
        if (!next) {hide('Link inválido, expirado ou revogado. Solicite um novo comprovante à empresa.');return;}
        setState({receipt:next,loading:false,error:''});
        clearTimeout(expiry);
        // A 30-day timeout exceeds the browser's signed 32-bit limit. Check bounded intervals.
        const deadline=performance.now()+Math.max(0,Date.parse(next.expira_em)-Date.parse(next.servidor_em));
        const checkExpiry=()=>{
          if(!active)return;
          const remaining=deadline-performance.now();
          if(remaining<=0)hide('Este link expirou. Solicite um novo comprovante à empresa.');
          else expiry=setTimeout(checkExpiry,Math.min(remaining,60000));
        };
        checkExpiry();
      } catch {
        if (active) hide('Não foi possível atualizar este comprovante. Confira a conexão; tentaremos novamente.');
      } finally {inFlight=false;}
      if (active) poll=setTimeout(refresh,15000);
    }
    function onVisible(){if(document.visibilityState==='visible'){hide('');void refresh();}}
    if (receiptShareTokenValid(token)) {void refresh();document.addEventListener('visibilitychange',onVisible);}
    return ()=>{active=false;controller.abort();printRequest.current?.abort();printRequest.current=null;clearTimeout(poll);clearTimeout(expiry);document.removeEventListener('visibilitychange',onVisible);robots.remove();referrer.remove();};
  },[token]);

  async function savePdf() {
    if (printing || !receipt) return;
    setPrinting(true);setPrintError('');
    const request=new AbortController();printRequest.current=request;
    let timer:ReturnType<typeof setTimeout>|undefined;
    try {
      timer=setTimeout(()=>request.abort(),10000);
      const result=await supabase.rpc('obter_comprovante_compartilhado',{p_token:token}).abortSignal(request.signal);
      if(printRequest.current!==request)return;
      if(request.signal.aborted)throw new Error('A conexão demorou demais. Tente salvar novamente.');
      if(result.error)throw new Error('Não foi possível conferir o comprovante. Verifique a conexão e tente novamente.');
      const next=readSharedReceipt(result.data,supabaseUrl);
      if(!next){setState({receipt:null,loading:false,error:'Link inválido, expirado ou revogado. Solicite um novo comprovante à empresa.'});return;}
      const validUntil=performance.now()+Date.parse(next.expira_em)-Date.parse(next.servidor_em);
      flushSync(()=>setState({receipt:next,loading:false,error:''}));
      clearTimeout(timer);
      await Promise.race([
        waitForReceiptPrintImages(),
        new Promise<never>((_,reject)=>{timer=setTimeout(()=>{request.abort();reject(new Error('As evidências demoraram para carregar. Tente novamente.'));},10000);}),
      ]);
      if(printRequest.current!==request || request.signal.aborted)return;
      if(performance.now()>=validUntil)throw new Error('O link expirou. Solicite um novo comprovante à empresa.');
      printReceipt(next.destinatario_nome);
    } catch(error) {
      if(printRequest.current===request)setPrintError(error instanceof Error ? error.message : 'Não foi possível preparar o PDF. Tente novamente.');
    } finally {
      clearTimeout(timer);
      if(printRequest.current===request){printRequest.current=null;setPrinting(false);}
    }
  }

  const timeZone = 'America/Sao_Paulo';
  return (
    <div className="receipt-public-page min-h-screen bg-[#F4F5F8] text-[#0F1B2D] flex flex-col justify-between p-4 sm:p-6 md:p-8 font-sans antialiased">
      {/* Topo: Logo & Identidade */}
      <header className="max-w-2xl w-full mx-auto flex flex-wrap gap-3 items-center justify-between pb-6 border-b border-slate-200/80">
        <div className="min-w-0 flex-1 p-1">
          <p className="text-xs text-slate-500">Comprovante digital</p>
          <p data-company-identity className="mt-1 break-words text-xl font-bold">{receipt && !error ? receipt.empresa_nome : 'Empresa responsável'}</p>
        </div>
      </header>

      {receipt && !loading && !error && <div className="max-w-2xl w-full mx-auto mt-4">
        <button type="button" onClick={()=>void savePdf()} disabled={printing} className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F1B2D] px-4 py-3 text-sm font-bold text-white disabled:opacity-60">
          <Printer className="w-4 h-4" />{printing ? 'Preparando comprovante...' : 'Salvar em PDF'}
        </button>
        <p className="mt-2 text-xs text-slate-500 text-center">Na próxima janela, escolha “Salvar como PDF” para guardar uma cópia.</p>
        {printError && <p role="alert" className="mt-2 text-sm text-red-800">{printError}</p>}
      </div>}
      {receipt && !loading && !error && <ReceiptPrintCopy receipt={receipt}/>}

      {/* Conteúdo Central */}
      <main className="max-w-2xl w-full mx-auto my-6 flex-1">
        {loading && (
          <div className="bg-white border border-gray-300 rounded-2xl p-8 text-center shadow-card space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-terracotta-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">Carregando dados do comprovante...</p>
            <p className="text-xs text-slate-400">Verificando autenticidade com o servidor</p>
          </div>
        )}

        {error && !loading && (
          <div role="alert" className="bg-white border border-gray-300 rounded-2xl p-6 text-center shadow-card space-y-3">
            <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h2 className="text-base font-extrabold text-[#0F1B2D]">Comprovante Indisponível</h2>
            <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">{error}</p>
            <div className="pt-2">
              <a
                href="/"
                className="inline-block text-xs font-bold text-terracotta-600 hover:text-terracotta-700 underline"
              >
                Voltar à página inicial
              </a>
            </div>
          </div>
        )}

        {receipt && !loading && (
          <div className="overflow-hidden rounded-2xl border border-[#E5E9F0] bg-white">
            <div className="p-5 sm:p-7">
              <h1 className="mb-4 text-[13px] font-bold uppercase tracking-wide text-[#55657C]">{naoRealizado(receipt) ? 'Registro de tentativa' : 'Comprovante do atendimento'}</h1>
              <ReceiptContent dados={receipt} />
            </div>
            {/* Rodapé de Autenticidade */}
            <div className="p-3 bg-slate-100/90 border-t border-slate-200 text-center text-xs text-slate-600">
              <p className="font-semibold">Link temporário: acesso até {new Date(receipt.expira_em).toLocaleDateString('pt-BR', { timeZone })} às {new Date(receipt.expira_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone })} (horário de Brasília).</p>
              <p className="mt-1">Após esse horário, solicite um novo link à empresa.</p>
            </div>
          </div>
        )}
      </main>

      {/* Footer Geral */}
      <footer className="max-w-2xl w-full mx-auto text-center pt-4 border-t border-slate-200/80 text-[11px] text-slate-400">
        <p>Comprovante gerado digitalmente pela plataforma <strong>EntregaCondo</strong>.</p>
        <p className="mt-0.5">Todos os direitos reservados • entregacondo.com.br</p>
      </footer>
    </div>
  );
};
