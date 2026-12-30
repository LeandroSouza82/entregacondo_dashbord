import { useEffect, useState } from 'react';
import { Copy, MessageCircle } from 'lucide-react';
import { requireCompanyId } from '../../lib/company';
import { copiarTexto } from '../../lib/copiarTexto';
import { supabase } from '../../lib/supabase';
import { companyInviteUrl, driverInviteMessage, normalizeInviteCode } from '../../features/invites/driverInvites';
import { BOTAO_CLARO, CAMPO, CARTAO, ROTULO } from '../routing/nova-rota/estilos';

export function DriverInviteShare() {
  const [company, setCompany] = useState<{name:string;codigo:string;url:string}|null>(null);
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
        if(active)setCompany({name:data.nome,codigo:normalizeInviteCode(data.codigo_convite),url});
      }catch {if(active)setError('Não foi possível preparar o convite. Confira seu acesso de gestão e tente novamente.');}
      finally {if(active)setLoading(false);}
    })();
    return()=>{active=false;controller.abort();};
  },[revision]);
  async function copiar(valor: string, aviso: string) {
    setError(''); setNotice('');
    try { await copiarTexto(valor); setNotice(aviso); }
    catch { setError('Não foi possível copiar. Selecione o texto acima e copie.'); }
  }
  const texto = company && driverInviteMessage(company.name, company.codigo, company.url);
  return (
    <section aria-label="Convite de motorista" className={`${CARTAO} flex flex-col gap-3.5 p-5 text-[15px] text-navy-800`}>
      <p>Mande o convite. O motorista instala o app, digita o código da empresa e cadastra o veículo. O pedido aparece aqui em Motoristas, para você aprovar.</p>
      {loading && <p role="status" className="text-[#55657C]">Preparando o convite...</p>}
      {company && <>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border-2 border-dashed border-[#C2410C] bg-[#FFF7ED] px-4 py-3.5">
          <p className="min-w-0 flex-[1_1_220px]">
            <span className="block text-sm font-semibold text-[#55657C]">Código da empresa</span>
            <strong data-codigo-empresa className="block select-all break-all text-2xl font-extrabold tracking-wide">{company.codigo}</strong>
          </p>
          <button type="button" onClick={() => void copiar(company.codigo, 'Código da empresa copiado.')} className={BOTAO_CLARO}><Copy aria-hidden="true" className="h-[18px] w-[18px]" />Copiar código</button>
        </div>
        <label className={ROTULO}>Link do convite<input aria-label="Link de convite da empresa" value={company.url} readOnly onFocus={e => e.target.select()} className={CAMPO} /></label>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
          <a href={`https://wa.me/?text=${encodeURIComponent(texto!)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-[#166534] px-[18px] text-[14.5px] font-bold text-white hover:bg-[#14532D]"><MessageCircle aria-hidden="true" className="h-5 w-5" />Enviar convite pelo WhatsApp</a>
          <button type="button" onClick={() => void copiar(texto!, 'Convite copiado. Agora é só colar na conversa.')} className={BOTAO_CLARO}><Copy aria-hidden="true" className="h-[18px] w-[18px]" />Copiar convite completo</button>
        </div>
      </>}
      {notice && <p role="status" className="font-semibold text-[#14532D]">{notice}</p>}
      {error && <div><p role="alert" className="font-semibold text-red-700">{error}</p>{!company && <button type="button" onClick={() => setRevision(n => n + 1)} className="min-h-11 font-bold underline underline-offset-4">Tentar de novo</button>}</div>}
    </section>
  );
}
