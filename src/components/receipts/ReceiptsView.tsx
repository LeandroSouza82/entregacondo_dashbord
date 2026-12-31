import { useEffect, useState } from 'react';
import { Camera, PenLine, RotateCw, Search } from 'lucide-react';
import { useCompanyIdentity } from '../../lib/companyIdentity';
import { quemRecebeu } from '../../features/deliveries/detalheEntrega';
import { LIMITE_BUSCA, buscarComprovantes, type Comprovante, type FiltroResultado, type Pagina } from '../../features/receipts/buscarComprovantes';
import { BOTAO_CLARO, CAMPO, CARTAO } from '../routing/nova-rota/estilos';
import { StatusPill } from '../common/StatusPill';
import { ReceiptDialog } from './ReceiptDialog';

const POR_VEZ = 20;
const FILTROS: { id: FiltroResultado; nome: string }[] = [{ id: 'todos', nome: 'Todos' }, { id: 'concluidos', nome: 'Concluídos' }, { id: 'nao_realizados', nome: 'Não realizados' }];
const quando = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const SELO = 'inline-flex items-center gap-1 rounded-full bg-[#E5E9F0] px-2.5 py-1 text-xs font-bold text-navy-800';
const VAZIA: Pagina = { itens: [], temMais: false, buscaAmpla: false };

function ReceiptRow({ c, onAbrir }: { c: Comprovante; onAbrir: () => void }) {
  const e = c.entregas, falhou = c.recebedor_tipo === 'tentativa_falha';
  return (
    <li data-comprovante={c.entrega_id} className="flex flex-wrap items-center gap-x-5 gap-y-2.5 border-b border-[#EEF1F5] py-4 last:border-0">
      <span className="flex min-w-0 flex-[2_1_240px] flex-col gap-0.5">
        <strong className="text-[15.5px]">{e.destinatario_nome}{e.unidade_apartamento && e.unidade_apartamento !== e.destinatario_nome && <span className="font-medium text-[#55657C]"> · {e.unidade_apartamento}</span>}</strong>
        <span className="text-sm text-[#55657C]">{e.clientes_enderecos?.endereco_completo}</span>
      </span>
      <span className="flex flex-[1_1_190px] flex-col gap-0.5 text-sm">
        <span className="font-semibold">{quando.format(new Date(c.concluida_em)).replace(',', ' às')}</span>
        <span className="text-[#55657C]">{falhou ? 'Atendimento não realizado' : quemRecebeu(c)}</span>
      </span>
      <span className="flex flex-wrap gap-1.5 lg:w-[270px]">
        <StatusPill status={falhou ? 'tentativa_falha' : 'entregue'} />
        {c.foto_path && <span className={SELO}><Camera aria-hidden="true" className="h-3.5 w-3.5" />Foto</span>}
        {c.assinatura_path && <span className={SELO}><PenLine aria-hidden="true" className="h-3.5 w-3.5" />Assinatura</span>}
      </span>
      <button type="button" onClick={onAbrir} aria-label={`Ver comprovante de ${e.destinatario_nome}`} className={`${BOTAO_CLARO} w-full sm:ml-auto sm:w-auto`}>Ver comprovante</button>
    </li>
  );
}

export function ReceiptsView() {
  const { name: empresa } = useCompanyIdentity();
  const [digitado, setDigitado] = useState('');
  const [busca, setBusca] = useState('');
  const [dia, setDia] = useState('');
  const [filtro, setFiltro] = useState<FiltroResultado>('todos');
  const [limite, setLimite] = useState(POR_VEZ);
  const [revisao, setRevisao] = useState(0);
  const [aberto, setAberto] = useState('');
  useEffect(() => { const t = setTimeout(() => { setBusca(digitado.trim()); setLimite(POR_VEZ); }, 400); return () => clearTimeout(t); }, [digitado]);

  const consulta = JSON.stringify([busca, dia, filtro, limite, revisao]);
  const [resposta, setResposta] = useState({ consulta: '', pagina: VAZIA, erro: '' });
  const { pagina, erro } = resposta, carregando = resposta.consulta !== consulta || busca !== digitado.trim();
  useEffect(() => {
    let ativo = true;
    buscarComprovantes({ busca, dia, filtro, limite })
      .then(nova => { if (ativo) setResposta({ consulta, pagina: nova, erro: '' }); })
      .catch(e => {
        console.warn('[ReceiptsView] Falha ao carregar comprovantes:', e);
        if (ativo) setResposta({ consulta, pagina: VAZIA, erro: 'Não foi possível carregar os comprovantes. Toque em Atualizar para tentar novamente.' });
      });
    return () => { ativo = false; };
  }, [busca, dia, filtro, limite, consulta]);

  return (
    <div className="flex flex-col gap-5 text-navy-800">
      <header>
        <h1 className="text-[28px] font-extrabold tracking-tight">Comprovantes</h1>
        <p className="mt-1 text-[15px] text-[#55657C]">Localize um atendimento de qualquer data e envie a comprovação ao cliente.</p>
      </header>
      <label className="relative block">
        <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-4 h-[22px] w-[22px] text-[#55657C]" />
        <input value={digitado} onChange={e => setDigitado(e.target.value)} aria-label="Buscar comprovante" placeholder="Buscar por cliente, endereço, recebedor ou código" className={`${CAMPO} !h-[54px] !pl-[50px]`} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Filtrar por resultado" className="flex flex-wrap gap-2">
          {FILTROS.map(o => <button key={o.id} type="button" aria-pressed={filtro === o.id} onClick={() => { setFiltro(o.id); setLimite(POR_VEZ); }} className={`min-h-[46px] rounded-full border px-4 text-[14.5px] font-bold ${filtro === o.id ? 'border-navy-800 bg-navy-800 text-white' : 'border-[#B9C4D3] bg-white hover:bg-slate-50'}`}>{o.nome}</button>)}
        </div>
        <label className="flex items-center gap-2 text-sm font-bold">Data
          <input type="date" aria-label="Data do comprovante" value={dia} onChange={e => { setDia(e.target.value); setLimite(POR_VEZ); }} className={`${CAMPO} !w-44`} />
        </label>
        {dia && <button type="button" onClick={() => setDia('')} className="min-h-11 text-sm font-bold underline underline-offset-4">Qualquer data</button>}
        <button type="button" onClick={() => setRevisao(r => r + 1)} disabled={carregando} className="inline-flex min-h-11 items-center gap-2 rounded-[10px] px-2 text-sm font-bold text-[#55657C] hover:text-navy-800 disabled:opacity-60 sm:ml-auto"><RotateCw aria-hidden="true" className={`h-[18px] w-[18px] ${carregando ? 'animate-spin' : ''}`} /> Atualizar</button>
      </div>
      {erro && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[14.5px] font-semibold text-red-800">{erro}</p>}
      {pagina.buscaAmpla && <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-[14.5px] text-amber-900">A busca considerou os {LIMITE_BUSCA} registros mais recentes. Informe mais detalhes ou uma data para localizar os mais antigos.</p>}
      <section aria-label="Lista de comprovantes" aria-busy={carregando} className={`${CARTAO} px-4 py-1 sm:px-[22px]`}>
        {!pagina.itens.length && !erro && <p className="py-5 text-[15px] text-[#55657C]">{carregando ? 'Carregando os comprovantes...' : busca || dia || filtro !== 'todos' ? 'Nenhum comprovante encontrado com estes filtros.' : 'Nenhum comprovante registrado até o momento.'}</p>}
        <ul className={carregando ? 'opacity-60' : ''}>{pagina.itens.map(c => <ReceiptRow key={c.entrega_id} c={c} onAbrir={() => setAberto(c.entrega_id)} />)}</ul>
        {pagina.temMais && <button type="button" disabled={carregando} onClick={() => setLimite(l => l + POR_VEZ)} className="my-3 min-h-12 w-full rounded-[10px] border border-[#B9C4D3] text-[14.5px] font-bold hover:bg-slate-50 disabled:opacity-60">Mostrar mais</button>}
      </section>
      {aberto && <ReceiptDialog entregaId={aberto} empresa={empresa} onFechar={() => setAberto('')} />}
    </div>
  );
}
