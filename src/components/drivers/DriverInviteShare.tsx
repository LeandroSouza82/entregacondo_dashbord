import { useEffect, useState } from 'react';
import { Copy, Share2, UserPlus } from 'lucide-react';
import { requireCompanyId } from '../../lib/company';
import { supabase } from '../../lib/supabase';
import { companyInviteUrl } from '../../features/invites/driverInvites';

export function DriverInviteShare() {
  const [company, setCompany] = useState<{name:string;url:string}|null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  useEffect(()=>{
    let active=true;
    const controller=new AbortController();
    void (async()=>{
      setLoading(true);setCompany(null);setError('');
      try {
        const id=await requireCompanyId();
        const {data,error}=await supabase.from('empresas').select('nome,codigo_convite').eq('id',id).abortSignal(controller.signal).single();
        if(error || !data)throw new Error('Não foi possível carregar o convite da empresa.');
        const url=companyInviteUrl(data.codigo_convite);
        if(active)setCompany({name:data.nome,url});
      }catch {if(active)setError('Não foi possível preparar o convite. Confira seu acesso de gestão e tente novamente.');}
      finally {if(active)setLoading(false);}
    })();
    return()=>{active=false;controller.abort();};
  },[revision]);
  async function share(copy: boolean) {
    if(!company || sharing)return;
    setSharing(true);setError('');setNotice('');
    try {
      if(copy){
        if(!navigator.clipboard?.writeText)throw new Error('Copie o link exibido abaixo para compartilhar.');
        await navigator.clipboard.writeText(company.url);setNotice('Link do convite copiado.');
      } else if(navigator.share) {
        await navigator.share({title:`Convite de ${company.name}`,text:`Cadastre-se como motorista da ${company.name}. O acesso depende da aprovação do gestor e da análise do veículo e dos documentos.`,url:company.url});
      }
    } catch(failure) {
      if(!(failure instanceof DOMException && failure.name==='AbortError'))setError(failure instanceof Error ? failure.message : 'Não foi possível compartilhar. Copie o link exibido.');
    } finally {setSharing(false);}
  }
  return <section aria-label="Convite de motorista" className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50 p-4">
    <h2 className="flex items-center gap-2 text-base font-bold"><UserPlus size={18}/>Convidar motorista</h2>
    <p className="text-sm text-slate-700">Envie este link para o motorista instalar o aplicativo e cadastrar-se na sua empresa. Ele continuará dependendo da aprovação do gestor e da análise do veículo e dos documentos.</p>
    {loading && <p role="status" className="text-sm text-slate-600">Preparando convite…</p>}
    {company && <>
      <p className="text-sm font-semibold">{company.name}</p>
      <label className="block text-xs font-semibold">Link de convite<input aria-label="Link de convite da empresa" value={company.url} readOnly onFocus={(e)=>e.target.select()} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-3 text-sm"/></label>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={sharing} onClick={()=>void share(true)} className="inline-flex items-center gap-2 rounded-xl bg-[#0F1B2D] px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><Copy size={16}/>Copiar link do convite</button>
        {typeof navigator.share==='function' && <button type="button" disabled={sharing} onClick={()=>void share(false)} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold"><Share2 size={16}/>Compartilhar convite</button>}
      </div>
    </>}
    {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
    {error && <div><p role="alert" className="text-sm text-red-800">{error}</p>{!company && <button type="button" onClick={()=>setRevision((n)=>n+1)} className="mt-2 underline text-sm">Tentar novamente</button>}</div>}
  </section>;
}
