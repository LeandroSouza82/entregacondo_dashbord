import { useEffect, useState } from 'react';
import { Check, Landmark, Plus } from 'lucide-react';
import type { PontoCoordenada } from '../../../types/logistics';
import { cadastrarCartorio, listarCartorios, type Cartorio } from '../../../features/routes/services/cartorios';
import { PlacesAutocompleteInput } from '../PlacesAutocompleteInput';
import { BOTAO_CLARO, BOTAO_ESCURO, CAMPO, ROTULO } from './estilos';

const NOVO = { nome: '', endereco: '', coordenadas: null as PontoCoordenada | null };

/** Escolhe o cartório da ata. O cadastro é feito aqui mesmo, uma única vez. */
export function RegistryPicker({ selecionado, empresaId, onSelecionar }: { selecionado: string | null; empresaId: string; onSelecionar: (cartorio: Cartorio) => void }) {
  const [cartorios, setCartorios] = useState<Cartorio[] | null>(null);
  const [cadastrando, setCadastrando] = useState(false);
  const [novo, setNovo] = useState(NOVO);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let ativo = true;
    listarCartorios()
      .then(lista => { if (ativo) { setErro(''); setCartorios(lista); setCadastrando(lista.length === 0); } })
      .catch((e: Error) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [tentativa]);

  const mudar = (parte: Partial<typeof NOVO>) => { setErro(''); setNovo(atual => ({ ...atual, ...parte })); };

  async function salvar() {
    if (salvando) return;
    setSalvando(true);
    try {
      const salvo = await cadastrarCartorio(novo);
      setCartorios(lista => [...(lista ?? []).filter(c => c.id !== salvo.id), salvo].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
      setNovo(NOVO); setCadastrando(false); setErro('');
      onSelecionar(salvo);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar o cartório. Tente novamente.');
    } finally { setSalvando(false); }
  }

  return (
    <div role="group" aria-label="Cartório" className="space-y-2.5">
      <p className="text-[13.5px] font-bold text-navy-800">Cartório <span className="font-medium text-[#55657C]">(destino do motorista)</span></p>
      {!cartorios && !erro && <p role="status" className="text-sm text-[#55657C]">Carregando os cartórios…</p>}
      {cartorios && cartorios.length > 0 && (
        <div className="grid max-h-72 gap-2 overflow-y-auto">
          {cartorios.map(c => {
            const ativo = c.id === selecionado;
            return (
              <button key={c.id} type="button" aria-pressed={ativo} onClick={() => onSelecionar(c)}
                className={`flex min-h-14 items-center gap-3 rounded-[10px] border px-3.5 py-2.5 text-left transition-colors ${ativo ? 'border-[#8250C8] bg-[#F6F1FD] ring-1 ring-[#8250C8]' : 'border-[#B9C4D3] bg-white hover:bg-slate-50'}`}>
                <Landmark aria-hidden="true" className={`h-5 w-5 shrink-0 ${ativo ? 'text-[#6B3FB0]' : 'text-[#55657C]'}`} />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-[15px] font-bold text-navy-800">{c.nome}</span>
                  <span className="block break-words text-[13px] text-[#55657C]">{c.endereco}</span>
                </span>
                {ativo && <Check aria-hidden="true" className="h-5 w-5 shrink-0 text-[#6B3FB0]" />}
              </button>
            );
          })}
        </div>
      )}
      {cartorios && !cadastrando && <button type="button" onClick={() => setCadastrando(true)} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-terracotta-700"><Plus aria-hidden="true" className="h-5 w-5" />Cadastrar outro cartório</button>}
      {cadastrando && (
        <div className="space-y-3 rounded-xl bg-surface p-4">
          <p className="text-sm text-[#55657C]">Cadastre o cartório uma única vez. Ele ficará disponível nas próximas rotas.</p>
          <label className={ROTULO}>Nome do cartório
            <input name="cartorio_nome_ec" autoComplete="off" maxLength={120} value={novo.nome} onChange={e => mudar({ nome: e.target.value })} placeholder="Ex.: Cartório Faria" className={CAMPO} />
          </label>
          <div className={ROTULO}>Endereço do cartório
            <PlacesAutocompleteInput name="cartorio_endereco_ec" value={novo.endereco} empresaId={empresaId} coordenadas={novo.coordenadas}
              onChange={endereco => mudar({ endereco, coordenadas: null })}
              onAddressSelect={d => mudar({ endereco: d.enderecoCompleto, coordenadas: d.coordenadas })}
              placeholder="Digite a rua e o número" />
          </div>
          <div className="flex justify-end gap-2.5">
            {!!cartorios?.length && <button type="button" onClick={() => { setCadastrando(false); setNovo(NOVO); setErro(''); }} className={BOTAO_CLARO}>Voltar</button>}
            <button type="button" onClick={() => { void salvar(); }} disabled={salvando} className={BOTAO_ESCURO}>{salvando ? 'Salvando…' : 'Salvar cartório'}</button>
          </div>
        </div>
      )}
      {erro && <p role="alert" className="text-sm font-semibold text-red-700">{erro}{!cartorios && <button type="button" onClick={() => { setErro(''); setTentativa(n => n + 1); }} className="ml-2 min-h-11 underline underline-offset-4">Tentar novamente</button>}</p>}
    </div>
  );
}
