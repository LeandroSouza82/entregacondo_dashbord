import { useEffect, useRef, useState } from 'react';
import { Check, Landmark, Pencil, Plus, Trash2 } from 'lucide-react';
import { ehRegistroDeAta, excluirCartorio, listarCartorios, type Cartorio } from '../../../features/routes/services/cartorios';
import { Dialog } from '../../common/Dialog';
import { BOTAO_CLARO } from './estilos';
import { RegistryForm } from './RegistryForm';

const ICONE = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] hover:bg-slate-100';
const porNome = (a: Cartorio, b: Cartorio) => a.nome.localeCompare(b.nome, 'pt-BR');

/** Escolhe o cartório do serviço. Cadastrar, corrigir e excluir também é feito aqui. */
export function RegistryPicker({ selecionado, servico, empresaId, naRota, versao, onSelecionar, onSalvo, onExcluido }: {
  selecionado: string | null;
  /** Na ata, só aparecem os cartórios que a registram. */
  servico?: string;
  empresaId: string;
  /** Cartórios das paradas que já estão na rota: não podem ser excluídos. */
  naRota: string[];
  /** Muda quando a lista foi alterada em outro lugar da tela. */
  versao: number;
  onSelecionar: (cartorio: Cartorio) => void;
  onSalvo: (cartorio: Cartorio) => void;
  onExcluido: (id: string) => void;
}) {
  const [cartorios, setCartorios] = useState<Cartorio[] | null>(null);
  const [formulario, setFormulario] = useState<'novo' | Cartorio | null>(null);
  const [excluindo, setExcluindo] = useState<Cartorio | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [tentativa, setTentativa] = useState(0);

  // Com um só cartório cadastrado não há o que escolher.
  const ata = ehRegistroDeAta(servico);
  const servem = (lista: Cartorio[]) => ata ? lista.filter(c => c.registraAta) : lista;
  const unico = useRef((_: Cartorio[]) => {});
  useEffect(() => { unico.current = lista => { const [c, ...outros] = servem(lista); if (c && !outros.length && !selecionado) onSelecionar(c); }; });

  useEffect(() => {
    let ativo = true;
    listarCartorios()
      .then(lista => {
        if (!ativo) return;
        setErro(''); setCartorios(lista);
        unico.current(lista);
      })
      .catch((e: Error) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [tentativa, versao, ata]);

  function salvo(cartorio: Cartorio, antes: Cartorio | null) {
    setCartorios(lista => [...(lista ?? []).filter(c => c.id !== cartorio.id), cartorio].sort(porNome));
    setFormulario(null);
    onSalvo(cartorio);
    if ((!antes || antes.id === selecionado) && servem([cartorio]).length) onSelecionar(cartorio);
    else if (cartorio.id === selecionado) onExcluido(cartorio.id);
  }

  async function excluir(cartorio: Cartorio) {
    setOcupado(true);
    try {
      await excluirCartorio(cartorio.id);
      setCartorios(lista => (lista ?? []).filter(c => c.id !== cartorio.id));
      setErro(''); onExcluido(cartorio.id);
    } catch (e) { setErro((e as Error).message); }
    finally { setOcupado(false); setExcluindo(null); }
  }

  function pedirExclusao(cartorio: Cartorio) {
    if (naRota.includes(cartorio.id)) { setErro(`Há paradas desta rota para ${cartorio.nome}. Remova-as da rota antes de excluir o cartório.`); return; }
    setErro(''); setExcluindo(cartorio);
  }

  const visiveis = servem(cartorios ?? []), ocultos = (cartorios ?? []).filter(c => !visiveis.includes(c));
  const vazio = cartorios?.length === 0;
  return (
    <div role="group" aria-label="Cartório" className="space-y-2.5">
      <p className="text-[13.5px] font-bold text-navy-800">Cartório <span className="font-medium text-[#55657C]">(destino do motorista)</span></p>
      {!cartorios && !erro && <p role="status" className="text-sm text-[#55657C]">Carregando os cartórios…</p>}
      {cartorios && !vazio && (
        <ul className={`grid gap-2 p-px ${formulario ? '' : 'max-h-80 overflow-y-auto'}`}>{/* A rolagem cortaria as sugestões de endereço do formulário. */}
          {visiveis.map(c => {
            const ativo = c.id === selecionado;
            if (typeof formulario === 'object' && formulario?.id === c.id)
              return <li key={c.id}><RegistryForm atual={c} cartorios={cartorios} empresaId={empresaId} onSalvo={novo => salvo(novo, c)} onVoltar={() => setFormulario(null)} /></li>;
            return (
              <li key={c.id} className={`flex items-center rounded-[10px] border pr-1 ${ativo ? 'border-[#8250C8] bg-[#F6F1FD] ring-1 ring-[#8250C8]' : 'border-[#B9C4D3] bg-white'}`}>
                <button type="button" aria-pressed={ativo} onClick={() => onSelecionar(c)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-[10px] py-2.5 pl-3.5 pr-1 text-left">
                  {ativo ? <Check aria-hidden="true" className="h-5 w-5 shrink-0 text-[#6B3FB0]" /> : <Landmark aria-hidden="true" className="h-5 w-5 shrink-0 text-[#55657C]" />}
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[15px] font-bold text-navy-800">{c.nome}</span>
                    <span className="block break-words text-[13px] text-[#55657C]">{c.endereco}</span>
                  </span>
                </button>
                <button type="button" onClick={() => { setErro(''); setFormulario(c); }} title="Editar cartório" aria-label={`Editar cartório ${c.nome}`} className={`${ICONE} text-navy-800`}><Pencil className="h-[18px] w-[18px]" /></button>
                <button type="button" onClick={() => pedirExclusao(c)} title="Excluir cartório" aria-label={`Excluir cartório ${c.nome}`} className={`${ICONE} text-[#55657C] hover:text-red-700`}><Trash2 className="h-[18px] w-[18px]" /></button>
              </li>
            );
          })}
        </ul>
      )}
      {ocultos.length > 0 && !formulario && <p className="text-[13px] text-[#55657C]">{ocultos.map(c => c.nome).join('; ')}: {ocultos.length === 1 ? 'não aparece' : 'não aparecem'} aqui porque não {ocultos.length === 1 ? 'registra' : 'registram'} ata.</p>}
      {cartorios && !vazio && !formulario && <button type="button" onClick={() => { setErro(''); setFormulario('novo'); }} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-terracotta-700"><Plus aria-hidden="true" className="h-5 w-5" />Cadastrar outro cartório</button>}
      {cartorios && (vazio || formulario === 'novo') && <RegistryForm atual={null} cartorios={cartorios} empresaId={empresaId} onSalvo={novo => salvo(novo, null)} onVoltar={vazio ? undefined : () => setFormulario(null)} />}
      {erro && <p role="alert" className="text-sm font-semibold text-red-700">{erro}{!cartorios && <button type="button" onClick={() => { setErro(''); setTentativa(n => n + 1); }} className="ml-2 min-h-11 underline underline-offset-4">Tentar novamente</button>}</p>}
      {excluindo && (
        <Dialog titulo={`Excluir ${excluindo.nome}?`} ocupado={ocupado} onFechar={() => setExcluindo(null)}>
          <p className="text-[15px] text-[#55657C]">O cartório sairá da lista e não poderá ser recuperado.</p>
          <div className="mt-5 flex justify-end gap-2.5">
            <button type="button" disabled={ocupado} onClick={() => setExcluindo(null)} className={BOTAO_CLARO}>Voltar</button>
            <button type="button" disabled={ocupado} onClick={() => { void excluir(excluindo); }} className="min-h-12 rounded-[10px] bg-red-700 px-5 text-[14.5px] font-bold text-white hover:bg-red-800 disabled:opacity-50">{ocupado ? 'Excluindo…' : 'Excluir cartório'}</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
