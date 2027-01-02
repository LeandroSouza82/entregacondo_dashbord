import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Loader2, Search, X } from 'lucide-react';
import { listarEnderecosSalvos } from '../../features/routes/services/listarEnderecosSalvos';
import type { ClienteEnderecoItem } from '../../features/routes/types/clienteEndereco';

interface Props {
  campo: 'nome' | 'endereco';
  empresaId?: string;
  semCartorios?: boolean;
  disabled?: boolean;
  onOpen: () => void;
  onSelect: (item: ClienteEnderecoItem) => void;
}

export function SavedAddressPicker({ campo, empresaId, semCartorios, disabled, onOpen, onSelect }: Props) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const revision = useRef(0);
  const [open, setOpen] = useState(false);
  const [termo, setTermo] = useState('');
  const [itens, setItens] = useState<ClienteEnderecoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [temMais, setTemMais] = useState(false);
  const [erro, setErro] = useState('');
  const [retry, setRetry] = useState(0);
  const titulo = campo === 'nome' ? 'Clientes salvos' : 'Endereços salvos';
  const close = () => { revision.current++; setOpen(false); };

  useEffect(() => {
    if (!open) return;
    const request = ++revision.current;
    setLoading(true);
    setItens([]);
    setTemMais(false);
    setErro('');
    const timer = window.setTimeout(() => {
      void listarEnderecosSalvos({ empresaId, termo, campo, semCartorios }).then(result => {
        if (request !== revision.current) return;
        setItens(result.itens); setTemMais(result.temMais);
      }).catch(error => {
        if (request === revision.current) setErro(error instanceof Error ? error.message : 'Não foi possível carregar os cadastros.');
      }).finally(() => { if (request === revision.current) setLoading(false); });
    }, termo ? 250 : 0);
    return () => { window.clearTimeout(timer); revision.current++; };
  }, [open, termo, campo, empresaId, semCartorios, retry]);

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const outside = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) { revision.current++; setOpen(false); }
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);

  const loadMore = async () => {
    if (loading || !temMais) return;
    const request = ++revision.current;
    setLoading(true); setErro('');
    try {
      const result = await listarEnderecosSalvos({ empresaId, termo, campo, semCartorios, inicio: itens.length });
      if (request !== revision.current) return;
      setItens(prev => [...prev, ...result.itens]); setTemMais(result.temMais);
    } catch (error) {
      if (request === revision.current) setErro(error instanceof Error ? error.message : 'Não foi possível carregar mais cadastros.');
    } finally { if (request === revision.current) setLoading(false); }
  };

  return <div ref={root} className="relative" onKeyDown={event => {
    if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); trigger.current?.focus(); }
  }}>
    <button ref={trigger} type="button" disabled={disabled} aria-label={`Mostrar ${titulo.toLowerCase()}`}
      title={titulo} aria-expanded={open} aria-haspopup="dialog" aria-controls={open ? id : undefined}
      onClick={() => {
        if (open) { close(); return; }
        onOpen(); setTermo(''); setItens([]); setErro(''); setLoading(true); setOpen(true);
      }}
      className="flex h-8 w-8 items-center justify-center rounded-md border-l border-slate-200 text-[#1D4ED8] hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-40">
      <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
    {open && <section id={id} role="dialog" aria-label={titulo}
      className="absolute right-0 top-full z-[80] mt-3 w-80 max-w-[calc(100vw-3rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
        <h3 className="text-sm font-semibold text-slate-800">{titulo}</h3>
        <button type="button" aria-label={`Fechar ${titulo.toLowerCase()}`} onClick={() => { close(); trigger.current?.focus(); }} className="rounded p-1 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
      </div>
      <div className="relative m-2">
        <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-slate-400" />
        <input ref={search} type="search" aria-label={`Filtrar ${titulo.toLowerCase()}`} value={termo}
          onChange={event => { revision.current++; setTermo(event.target.value); setItens([]); setLoading(true); }}
          placeholder={campo === 'nome' ? 'Filtrar pelo nome...' : 'Filtrar pelo endereço...'}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
      </div>
      <div className="max-h-64 overflow-y-auto overscroll-contain p-1">
        {itens.map(item => <button key={item.id} type="button" onClick={() => { close(); onSelect(item); }}
          className="block w-full rounded-lg px-3 py-2.5 text-left text-sm text-slate-800 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
          <span className="block break-words font-medium">{campo === 'nome' ? item.nome_identificador : item.endereco_completo}</span>
          {campo === 'endereco' && <span className="mt-0.5 block break-words text-xs text-slate-500">{item.nome_identificador}</span>}
        </button>)}
        {loading && <p role="status" className="flex items-center justify-center gap-2 p-3 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Carregando cadastros...</p>}
        {!loading && !erro && itens.length === 0 && <p className="p-3 text-sm text-slate-500">{termo ? 'Nenhum cadastro encontrado.' : 'Nenhum cadastro salvo ainda.'}</p>}
        {erro && <div className="p-3"><p role="alert" className="text-sm text-red-700">{erro}</p><button type="button" className="mt-2 text-sm font-semibold text-blue-700" onClick={() => { revision.current++; setRetry(value => value + 1); }}>Tentar novamente</button></div>}
        {!loading && temMais && <button type="button" onClick={() => { void loadMore(); }} className="w-full rounded-lg px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">Carregar mais cadastros</button>}
      </div>
    </section>}
  </div>;
}
