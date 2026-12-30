import { useEffect, useState } from 'react';
import { Copy, MessageCircle } from 'lucide-react';
import { requireCompanyId } from '../../lib/company';
import { supabase } from '../../lib/supabase';
import { companyInviteUrl } from '../../features/invites/driverInvites';
import { BOTAO_CLARO, CAMPO, CARTAO, ROTULO } from '../routing/nova-rota/estilos';

export function DriverInviteShare() {
  const [company, setCompany] = useState<{name:string;url:string}|null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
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
  async function copiar() {
    if (!company) return;
    setError(''); setNotice('');
    try { await navigator.clipboard.writeText(company.url); setNotice('Link do convite copiado.'); }
    catch { setError('Não foi possível copiar. Selecione o link acima e copie.'); }
  }
  const texto = company && `Olá! Cadastre-se como motorista da ${company.name}. Baixe o app por este link e faça o seu pedido: ${company.url}`;
  return (
    <section aria-label="Convite de motorista" className={`${CARTAO} flex flex-col gap-3.5 p-5 text-[15px] text-navy-800`}>
      <p>Mande o convite. O motorista instala o app e o pedido aparece em Motoristas, para você aprovar.</p>
      {loading && <p role="status" className="text-[#55657C]">Preparando o convite...</p>}
      {company && <>
        <label className={ROTULO}>Link do convite<input aria-label="Link de convite da empresa" value={company.url} readOnly onFocus={e => e.target.select()} className={CAMPO} /></label>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
          <a href={`https://wa.me/?text=${encodeURIComponent(texto!)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-[#166534] px-[18px] text-[14.5px] font-bold text-white hover:bg-[#14532D]"><MessageCircle aria-hidden="true" className="h-5 w-5" />Enviar convite pelo WhatsApp</a>
          <button type="button" onClick={() => void copiar()} className={BOTAO_CLARO}><Copy aria-hidden="true" className="h-[18px] w-[18px]" />Copiar link do convite</button>
        </div>
      </>}
      {notice && <p role="status" className="font-semibold text-[#14532D]">{notice}</p>}
      {error && <div><p role="alert" className="font-semibold text-red-700">{error}</p>{!company && <button type="button" onClick={() => setRevision(n => n + 1)} className="min-h-11 font-bold underline underline-offset-4">Tentar de novo</button>}</div>}
    </section>
  );
}
