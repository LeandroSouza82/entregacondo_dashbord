import { useCallback, useEffect, useState } from 'react';
import { abrirImagem, ASSUNTOS, atualizarRelato, carregarRecebidos, quando, type RelatoRecebido, type StatusRelato } from '../../features/suporte/relatos';
import { Dialog } from '../common/Dialog';
import { formatarTelefone } from '../routing/SavedContactsPicker';
import { BOTAO_CLARO, BOTAO_ESCURO, CAMPO, CARTAO, ROTULO } from '../routing/nova-rota/estilos';
import { SeloStatus } from './MyReports';

const CONTEXTO: Record<string, string> = { tela: 'Tela anterior', navegador: 'Navegador', tamanho_da_tela: 'Tamanho da tela', site: 'Site' };

function Relato({ relato: r, onAtualizado }: { relato: RelatoRecebido; onAtualizado: () => void }) {
  const [resposta, setResposta] = useState(r.resposta || '');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [imagem, setImagem] = useState('');
  const celular = r.celular ? `55${r.celular}` : '';
  async function salvar(status: StatusRelato) {
    setOcupado(true); setErro('');
    try { await atualizarRelato(r.id, status, resposta); onAtualizado(); } catch (e) { setErro((e as Error).message); setOcupado(false); }
  }
  return (
    <li data-relato={r.numero} className={`${CARTAO} flex flex-col gap-3 p-5 text-[15px] text-navy-800 sm:px-[22px]`}>
      <p className="flex flex-wrap items-center gap-2"><strong>nº {r.numero} · {ASSUNTOS[r.assunto]}</strong><SeloStatus status={r.status} /></p>
      <p className="break-words text-sm text-[#55657C]"><strong className="text-navy-800">{r.empresa}</strong> · {r.autor || 'Conta excluída'}{r.email && ` · ${r.email}`} · {quando(r.criado_em)}</p>
      <p className="whitespace-pre-line break-words">{r.descricao}</p>
      {r.imagens.length > 0 && <div className="flex flex-wrap gap-2.5">{r.imagens.map((caminho, i) => <button key={caminho} type="button" className={BOTAO_CLARO} onClick={() => { setErro(''); abrirImagem(caminho).then(setImagem).catch((e: Error) => setErro(e.message)); }}>Ver imagem {i + 1}</button>)}</div>}
      <details className="text-sm text-[#55657C]"><summary className="min-h-11 cursor-pointer py-2.5 font-semibold">Informações do aparelho</summary>
        <ul className="space-y-1 break-words">{Object.entries(CONTEXTO).filter(([c]) => r.contexto[c]).map(([c, nome]) => <li key={c}>{nome}: {String(r.contexto[c])}</li>)}</ul></details>
      <label className={ROTULO}>Resposta ao cliente
        <textarea rows={3} maxLength={1000} value={resposta} disabled={ocupado} onChange={e => setResposta(e.target.value)} className={`${CAMPO} h-auto py-3 leading-relaxed`} /></label>
      {erro && <p role="alert" className="font-semibold text-red-700">{erro}</p>}
      <div className="flex flex-wrap gap-2.5">
        {r.status !== 'resolvido' && <button type="button" disabled={ocupado} onClick={() => void salvar('resolvido')} className={BOTAO_ESCURO}>Marcar como resolvido</button>}
        <button type="button" disabled={ocupado} onClick={() => void salvar('em_analise')} className={BOTAO_CLARO}>{r.status === 'resolvido' ? 'Reabrir' : r.status === 'novo' ? 'Colocar em análise' : 'Salvar resposta'}</button>
        {celular && <a href={`https://wa.me/${celular}?text=${encodeURIComponent(`Olá! Aqui é do suporte do EntregaCondo. Estou entrando em contato sobre o seu relato nº ${r.numero}.`)}`} target="_blank" rel="noopener noreferrer" className={BOTAO_CLARO}>WhatsApp {formatarTelefone(celular)}</a>}
      </div>
      {imagem && <Dialog titulo={`Relato nº ${r.numero}`} onFechar={() => setImagem('')}><img src={imagem} alt="Imagem enviada pelo cliente" className="max-h-[72vh] w-full rounded-xl bg-[#F4F6F9] object-contain" /></Dialog>}
    </li>
  );
}

/** Caixa de entrada do suporte. O servidor confere a permissão em cada consulta. */
export function ReportInbox() {
  const [resolvidos, setResolvidos] = useState(false);
  const [dados, setDados] = useState<{ resolvidos: boolean; lista: RelatoRecebido[] } | null>(null);
  const [erro, setErro] = useState('');
  const [revisao, setRevisao] = useState(0);
  const recarregar = useCallback(() => setRevisao(n => n + 1), []);
  useEffect(() => {
    let ativo = true;
    carregarRecebidos(resolvidos).then(lista => { if (ativo) { setDados({ resolvidos, lista }); setErro(''); } }).catch((e: Error) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [resolvidos, revisao]);
  const lista = dados?.resolvidos === resolvidos ? dados.lista : null;
  return (
    <section aria-label="Relatos recebidos" className="flex flex-col gap-4">
      <div role="group" aria-label="Situação" className="flex flex-wrap gap-2.5">
        {[false, true].map(v => <button key={String(v)} type="button" aria-pressed={resolvidos === v} onClick={() => setResolvidos(v)} className={resolvidos === v ? BOTAO_ESCURO : BOTAO_CLARO}>{v ? 'Resolvidos' : 'Em aberto'}</button>)}
        <button type="button" onClick={recarregar} className={BOTAO_CLARO}>Atualizar</button>
      </div>
      {erro ? <p role="alert" className="font-semibold text-red-700">{erro}</p>
        : !lista ? <p role="status" className="text-[#55657C]">Carregando…</p>
        : !lista.length ? <p className={`${CARTAO} p-5 text-[#55657C]`}>{resolvidos ? 'Nenhum relato resolvido.' : 'Nenhum relato em aberto.'}</p>
        : <ul className="flex flex-col gap-4">{lista.map(r => <Relato key={`${r.id}-${r.status}-${r.resposta || ''}`} relato={r} onAtualizado={recarregar} />)}</ul>}
    </section>
  );
}
