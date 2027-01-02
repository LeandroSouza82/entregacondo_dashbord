import { useState } from 'react';
import { salvarCartorio, type Cartorio, type DadosCartorio } from '../../../features/routes/services/cartorios';
import { PlacesAutocompleteInput } from '../PlacesAutocompleteInput';
import { BOTAO_CLARO, BOTAO_ESCURO, CAMPO, ROTULO } from './estilos';

/** Cadastro ou correção de um cartório. Fica dentro de outro formulário: por isso não é um <form>. */
export function RegistryForm({ atual, cartorios, empresaId, onSalvo, onVoltar }: {
  atual: Cartorio | null; cartorios: Cartorio[]; empresaId: string; onSalvo: (cartorio: Cartorio) => void; onVoltar?: () => void;
}) {
  const [dados, setDados] = useState<DadosCartorio>(() => ({ nome: atual?.nome ?? '', endereco: atual?.endereco ?? '', coordenadas: atual?.coordenadas ?? null, registraAta: atual?.registraAta ?? true }));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const mudar = (parte: Partial<DadosCartorio>) => { setErro(''); setDados(antes => ({ ...antes, ...parte })); };

  async function salvar() {
    if (salvando) return;
    setSalvando(true);
    try { onSalvo(await salvarCartorio(dados, atual, cartorios)); }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível salvar o cartório. Tente novamente.'); setSalvando(false); }
  }

  return (
    <div role="group" aria-label={atual ? `Editar ${atual.nome}` : 'Novo cartório'} className="space-y-3 rounded-xl bg-surface p-4">
      <p className="text-sm text-[#55657C]">{atual ? 'A correção vale também para os serviços deste cartório que já estão com o motorista.' : 'Cadastre o cartório uma única vez. Ele ficará disponível nas próximas rotas.'}</p>
      <label className={ROTULO}>Nome do cartório
        <input name="cartorio_nome_ec" autoComplete="off" maxLength={120} value={dados.nome} onChange={e => mudar({ nome: e.target.value })} placeholder="Ex.: Cartório Faria" className={CAMPO} />
      </label>
      <div className={ROTULO}>Endereço do cartório
        <PlacesAutocompleteInput name="cartorio_endereco_ec" value={dados.endereco} empresaId={empresaId} coordenadas={dados.coordenadas}
          onChange={endereco => mudar({ endereco, coordenadas: atual && endereco.trim() === atual.endereco.trim() ? atual.coordenadas : null })}
          onAddressSelect={d => mudar({ endereco: d.enderecoCompleto, coordenadas: d.coordenadas })}
          placeholder="Digite a rua e o número" />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[14.5px] font-bold text-navy-800">
        <input type="checkbox" name="cartorio_registra_ata_ec" checked={dados.registraAta} onChange={e => mudar({ registraAta: e.target.checked })} className="h-5 w-5 shrink-0 accent-[#8250C8]" />
        <span>Registra ata de condomínio <span className="block text-[13px] font-medium text-[#55657C]">Desmarcado, o cartório aparece apenas nos outros serviços.</span></span>
      </label>
      {erro && <p role="alert" className="text-sm font-semibold text-red-700">{erro}</p>}
      <div className="flex justify-end gap-2.5">
        {onVoltar && <button type="button" onClick={onVoltar} className={BOTAO_CLARO}>Voltar</button>}
        <button type="button" onClick={() => { void salvar(); }} disabled={salvando} className={BOTAO_ESCURO}>{salvando ? 'Salvando…' : atual ? 'Salvar alterações' : 'Salvar cartório'}</button>
      </div>
    </div>
  );
}
