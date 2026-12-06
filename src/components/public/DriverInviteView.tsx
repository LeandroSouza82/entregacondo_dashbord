import { useEffect, useState } from 'react';
import { Copy, Download, Smartphone } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ANDROID_DOWNLOAD_PATH, decodeInviteCode, mobileInviteUrl } from '../../features/invites/driverInvites';

export function DriverInviteView({token}:{token:string}) {
  return <DriverInviteSession key={token} token={token}/>;
}
function DriverInviteSession({token}:{token:string}) {
  const code=decodeInviteCode(token);
  const [company,setCompany]=useState('');
  const [loading,setLoading]=useState(Boolean(code));
  const [error,setError]=useState(code?'':'Este convite é inválido. Peça outro link à empresa.');
  const [copyError,setCopyError]=useState('');
  const [copied,setCopied]=useState(false);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;const controller=new AbortController();
    const robots=document.createElement('meta');robots.name='robots';robots.content='noindex, nofollow, noarchive';document.head.append(robots);
    const referrer=document.createElement('meta');referrer.name='referrer';referrer.content='no-referrer';document.head.append(referrer);
    const title=document.title;document.title='Convite para motorista · EntregaCondo';
    const timeout=setTimeout(()=>controller.abort(),10000);
    if(code)void (async()=>{
      setLoading(true);setError('');setCompany('');
      try {
        const result=await supabase.rpc('consultar_convite_motorista',{p_codigo_convite:code}).abortSignal(controller.signal);
        if(result.error)throw new Error('Não foi possível conferir o convite. Verifique a conexão e tente novamente.');
        const data=result.data as {sucesso?:boolean;empresa_nome?:string}|null;
        if(data?.sucesso!==true || typeof data.empresa_nome!=='string' || !data.empresa_nome)throw new Error('Convite inválido ou empresa indisponível. Peça um novo link ao gestor.');
        if(active)setCompany(data.empresa_nome);
      } catch(failure) {if(active)setError(failure instanceof Error?failure.message:'Não foi possível conferir o convite.');}
      finally{if(active)setLoading(false);clearTimeout(timeout);}
    })();
    return()=>{active=false;controller.abort();clearTimeout(timeout);robots.remove();referrer.remove();document.title=title;};
  },[code,revision]);
  async function copyCode(){
    setCopied(false);setCopyError('');
    try{if(!navigator.clipboard?.writeText)throw new Error();await navigator.clipboard.writeText(code);setCopied(true);}
    catch{setCopyError('Não foi possível copiar automaticamente. Selecione o código abaixo e copie.');}
  }
  return <main className="min-h-screen bg-[#F4F5F8] px-4 py-8 text-[#0F1B2D]">
    <section className="mx-auto max-w-lg space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
      <header><p className="text-sm font-semibold text-orange-700">Convite para motorista</p><h1 className="mt-2 break-words text-2xl font-extrabold">{company || 'Trabalhe com a empresa que convidou você'}</h1></header>
      {loading && <p role="status">Conferindo convite…</p>}
      {error && <div><p role="alert" className="text-sm text-red-800">{error}</p>{code && <button type="button" onClick={()=>setRevision((n)=>n+1)} className="mt-3 text-sm underline">Tentar novamente</button>}</div>}
      {company && !error && <>
        <p className="text-sm text-slate-600">Faça seu cadastro no EntregaCondo para solicitar acesso à {company}.</p>
        <ol className="space-y-4 text-sm">
          <li><h2 className="font-bold">1. Instale o aplicativo no Android</h2><p className="mt-1 text-slate-600">Se já tiver o aplicativo atualizado, vá direto para a próxima etapa.</p><a href={`https://entregacondo.com.br${ANDROID_DOWNLOAD_PATH}`} download className="mt-3 inline-flex items-center gap-2 rounded-xl bg-orange-700 px-4 py-3 font-bold text-white"><Download size={17}/>Baixar aplicativo Android</a><p className="mt-1 text-xs text-slate-500">Versão atual. Após instalar, volte a este link.</p></li>
          <li><h2 className="font-bold">2. Abra o convite no aplicativo</h2><a href={mobileInviteUrl(code)} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#0F1B2D] px-4 py-3 font-bold text-white"><Smartphone size={17}/>Abrir convite no aplicativo</a><p className="mt-2 text-slate-600">O código da empresa será preenchido. Crie sua conta ou entre, confira o código e toque em “Solicitar acesso”.</p></li>
          <li><h2 className="font-bold">3. Complete o cadastro e aguarde a aprovação</h2><p className="mt-1 text-slate-600">Envie os dados do veículo, as fotos e os documentos. O gestor analisará seu cadastro antes de liberar o trabalho. O link não aprova nem libera seu acesso automaticamente.</p></li>
        </ol>
        <div className="rounded-xl bg-slate-50 p-4"><label className="block text-xs font-semibold">Código da empresa<input aria-label="Código da empresa convidante" readOnly value={code} onFocus={(e)=>e.target.select()} className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm"/></label><button type="button" onClick={()=>void copyCode()} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"><Copy size={16}/>{copied?'Código copiado':'Copiar código'}</button>{copied && <p role="status" className="mt-2 text-xs text-emerald-800">Código copiado.</p>}{copyError && <p role="alert" className="mt-2 text-xs text-red-800">{copyError}</p>}</div>
      </>}
      <footer className="border-t border-slate-100 pt-4 text-center text-xs text-slate-500">Tecnologia EntregaCondo · entregacondo.com.br</footer>
    </section>
  </main>;
}
