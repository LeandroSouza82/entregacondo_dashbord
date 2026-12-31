import { useEffect, useState } from 'react';
import { ASSUNTOS, carregarMeusRelatos, quando, STATUS, type MeuRelato, type StatusRelato } from '../../features/suporte/relatos';
import { CARTAO } from '../routing/nova-rota/estilos';

export function SeloStatus({ status }: { status: StatusRelato }) {
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${STATUS[status].cor}`}>{STATUS[status].nome}</span>;
}

/** Relatos já enviados por esta pessoa, com a situação e a resposta. */
export function MyReports({ revisao }: { revisao: number }) {
  const [relatos, setRelatos] = useState<MeuRelato[] | null>(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    let ativo = true;
    carregarMeusRelatos().then(r => { if (ativo) { setRelatos(r); setErro(''); } }).catch((e: Error) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [revisao]);
  return (
    <section aria-label="Relatos enviados" className={`${CARTAO} p-5 text-navy-800 sm:px-[22px]`}>
      <h2 className="text-[17px] font-extrabold">Relatos enviados</h2>
      {erro ? <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{erro}</p>
        : !relatos ? <p role="status" className="mt-2 text-sm text-[#55657C]">Carregando…</p>
        : !relatos.length ? <p className="mt-2 text-sm text-[#55657C]">Você ainda não enviou nenhum relato.</p>
        : <ul>{relatos.map(r => (
          <li key={r.id} className="flex flex-col gap-1.5 border-t border-[#EEF1F5] py-3.5 first:mt-2">
            <p className="flex flex-wrap items-center gap-2 text-sm"><strong>nº {r.numero} · {ASSUNTOS[r.assunto]}</strong><SeloStatus status={r.status} /></p>
            <p className="line-clamp-3 whitespace-pre-line break-words text-sm text-[#55657C]">{r.descricao}</p>
            <p className="text-[13px] text-[#66758C]">{quando(r.criado_em)}{r.imagens > 0 && ` · ${r.imagens} ${r.imagens === 1 ? 'imagem' : 'imagens'}`}</p>
            {r.resposta && <p className="mt-1 whitespace-pre-line break-words rounded-[10px] bg-slate-100 px-3.5 py-2.5 text-sm"><strong>Resposta:</strong> {r.resposta}</p>}
          </li>))}</ul>}
    </section>
  );
}
