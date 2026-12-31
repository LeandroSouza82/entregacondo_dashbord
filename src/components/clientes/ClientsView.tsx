import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Search } from 'lucide-react';
import { carregarClientes, filtrarClientes, salvarCliente, type Cliente, type DadosCliente } from '../../features/clientes/clientes';
import { useCompanyIdentity } from '../../lib/companyIdentity';
import { BOTAO_CLARO, BOTAO_ESCURO, CAMPO, CARTAO } from '../routing/nova-rota/estilos';
import { ClientForm } from './ClientForm';
import { ClientRow } from './ClientRow';

const POR_VEZ = 20;

export function ClientsView() {
  const empresaId = useCompanyIdentity().id;
  const [clientes, setClientes] = useState<Cliente[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [busca, setBusca] = useState('');
  const [limite, setLimite] = useState(POR_VEZ);
  const [editando, setEditando] = useState<{ id: string; celular: boolean } | null>(null); // id vazio: cliente novo
  const [copiado, setCopiado] = useState('');
  const [aviso, setAviso] = useState<{ texto: string; erro?: boolean } | null>(null);

  const carregar = useCallback(async () => {
    try { setClientes(await carregarClientes()); setFalhou(false); }
    catch (e) { console.warn('[ClientsView] Falha ao carregar clientes:', e); setFalhou(true); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- o estado só muda depois da resposta do banco
  useEffect(() => { void carregar(); }, [carregar]);

  const lista = useMemo(() => filtrarClientes(clientes ?? [], busca), [clientes, busca]);
  const abrir = (id: string, celular = false) => { setAviso(null); setEditando({ id, celular }); };

  async function salvar(dados: DadosCliente, atual: Cliente | null) {
    const ressalva = await salvarCliente(dados, atual, clientes ?? []);
    setEditando(null);
    if (!atual) setBusca('');
    setAviso(ressalva ? { texto: ressalva, erro: true } : { texto: `${dados.nome.trim()} foi ${atual ? 'atualizado' : 'salvo'}.` });
    await carregar();
  }

  async function copiar(c: Cliente) {
    setAviso(null); setCopiado('');
    try { await navigator.clipboard.writeText(c.endereco); setCopiado(c.id); setAviso({ texto: 'Endereço copiado.' }); }
    catch { setAviso({ texto: 'Não foi possível copiar automaticamente. Selecione e copie o endereço exibido na lista.', erro: true }); }
  }

  return (
    <div className="flex flex-col gap-5 text-navy-800">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex-[1_1_200px]">
          <h1 className="text-[28px] font-extrabold tracking-tight">Clientes</h1>
          <p className="mt-1 text-[15px] text-[#55657C]">Tudo o que fica salvo aqui já aparece preenchido na próxima rota.</p>
        </div>
        {clientes && editando?.id !== '' && <button type="button" onClick={() => abrir('')} className={BOTAO_ESCURO}>Novo cliente</button>}
      </header>

      {editando?.id === '' && <section className={`${CARTAO} px-4 py-5 sm:px-[22px]`}><ClientForm cliente={null} empresaId={empresaId} onSalvar={d => salvar(d, null)} onFechar={() => setEditando(null)} /></section>}
      {aviso && (aviso.erro
        ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[14.5px] font-semibold text-red-800">{aviso.texto}</p>
        : <p role="status" className="flex items-center gap-2 rounded-xl bg-[#E6F4EA] px-4 py-3 text-[14.5px] font-semibold text-[#14532D]"><CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />{aviso.texto}</p>)}
      {falhou && (
        <p role="alert" className="flex flex-wrap items-center gap-x-3 rounded-xl bg-red-50 px-4 py-2 text-[14.5px] font-semibold text-red-800">
          Não foi possível carregar os clientes.
          <button type="button" onClick={() => void carregar()} className="min-h-11 font-bold underline underline-offset-4">Tentar novamente</button>
        </p>
      )}

      <label className="relative block">
        <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-4 h-[22px] w-[22px] text-[#55657C]" />
        <input value={busca} onChange={e => { setBusca(e.target.value); setLimite(POR_VEZ); }} aria-label="Buscar cliente" placeholder="Buscar cliente ou condomínio" className={`${CAMPO} !h-[54px] !pl-[50px]`} />
      </label>

      {(clientes || !falhou) && (
        <section aria-label="Lista de clientes" className={`${CARTAO} px-4 py-1 sm:px-[22px]`}>
          {lista.length === 0 && <p className="py-5 text-[15px] text-[#55657C]">{!clientes ? 'Carregando os clientes...' : clientes.length ? 'Nenhum cliente encontrado.' : 'Você ainda não tem clientes salvos. Toque em Novo cliente para começar.'}</p>}
          <ul>
            {lista.slice(0, limite).map(c => (
              <li key={c.id} data-cliente={c.id} className="border-b border-[#EEF1F5] py-4 last:border-0">
                {editando?.id === c.id
                  ? <div className="rounded-xl bg-[#F4F6F9] p-4"><ClientForm cliente={c} empresaId={empresaId} focarCelular={editando.celular} onSalvar={d => salvar(d, c)} onFechar={() => setEditando(null)} /></div>
                  : <ClientRow cliente={c} copiado={copiado === c.id} onCopiar={() => void copiar(c)} onEditar={celular => abrir(c.id, celular)} />}
              </li>
            ))}
          </ul>
          {lista.length > limite && <button type="button" onClick={() => setLimite(l => l + POR_VEZ)} className={`${BOTAO_CLARO} my-3 w-full`}>Mostrar mais ({lista.length - limite})</button>}
        </section>
      )}
    </div>
  );
}
