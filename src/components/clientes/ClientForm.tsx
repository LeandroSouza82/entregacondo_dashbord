import { useState, type FormEvent } from 'react';
import type { DadosCliente, Cliente } from '../../features/clientes/clientes';
import { formatarTelefoneDigitado } from '../../features/routes/utils/telefone';
import { PlacesAutocompleteInput } from '../routing/PlacesAutocompleteInput';
import { formatarTelefone } from '../routing/SavedContactsPicker';
import { BOTAO_CLARO, BOTAO_ESCURO, CAMPO, ROTULO } from '../routing/nova-rota/estilos';

const Opcional = () => <span className="font-medium text-[#55657C]">(opcional)</span>;

export function ClientForm({ cliente, empresaId, focarCelular = false, onSalvar, onFechar }: {
  cliente: Cliente | null; empresaId: string; focarCelular?: boolean; onSalvar: (dados: DadosCliente) => Promise<void>; onFechar: () => void;
}) {
  const [dados, setDados] = useState<DadosCliente>(() => cliente
    ? { nome: cliente.nome, endereco: cliente.endereco, celular: cliente.celular ? formatarTelefone(cliente.celular) : '', observacao: cliente.observacao, coordenadas: cliente.coordenadas }
    : { nome: '', endereco: '', celular: '', observacao: '', coordenadas: null });
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const mudar = (parte: Partial<DadosCliente>) => { setErro(''); setDados(d => ({ ...d, ...parte })); };

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (salvando) return;
    setErro(''); setSalvando(true);
    try { await onSalvar(dados); } catch (e) { setErro((e as Error).message); setSalvando(false); }
  }

  return (
    <form onSubmit={salvar} aria-label={cliente ? `Editar ${cliente.nome}` : 'Novo cliente'} className="flex flex-col gap-4">
      <h2 className="text-[17px] font-extrabold">{cliente ? 'Editar cliente' : 'Novo cliente'}</h2>
      <div className="grid gap-3.5 md:grid-cols-2">
        <label className={ROTULO}>Nome do cliente ou condomínio
          <input autoFocus={!focarCelular} value={dados.nome} onChange={e => mudar({ nome: e.target.value })} placeholder="Ex.: Condomínio Jardim América" autoComplete="off" className={CAMPO} />
        </label>
        <div className={ROTULO}>Endereço
          <PlacesAutocompleteInput name="endereco_cliente_ec" value={dados.endereco} empresaId={empresaId} coordenadas={dados.coordenadas}
            onChange={endereco => mudar({ endereco, coordenadas: cliente && endereco.trim() === cliente.endereco ? cliente.coordenadas : null })}
            onAddressSelect={d => mudar({ endereco: d.enderecoCompleto, coordenadas: d.coordenadas })} />
        </div>
        <label className={ROTULO}><span>Celular <Opcional /></span>
          <input type="tel" inputMode="tel" maxLength={25} autoFocus={focarCelular} value={dados.celular} onChange={e => mudar({ celular: formatarTelefoneDigitado(e.target.value) })} placeholder="(48) 99999-9999" autoComplete="off" className={CAMPO} />
        </label>
        <label className={ROTULO}><span>Observação fixa <Opcional /></span>
          <input value={dados.observacao} onChange={e => mudar({ observacao: e.target.value })} placeholder="Ex.: portaria fecha às 17h" autoComplete="off" className={CAMPO} />
        </label>
      </div>
      {erro && <p role="alert" className="text-sm font-semibold text-red-700">{erro}</p>}
      <div className="flex justify-end gap-2.5">
        <button type="button" onClick={onFechar} className={BOTAO_CLARO}>Voltar</button>
        <button type="submit" disabled={salvando} className={BOTAO_ESCURO}>{salvando ? 'Salvando...' : 'Salvar cliente'}</button>
      </div>
    </form>
  );
}
