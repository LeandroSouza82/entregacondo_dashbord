import { useState, type ComponentProps, type FormEvent } from 'react';
import type { PontoCoordenada, PontoParada } from '../../../types/logistics';
import { formatarTelefoneDigitado } from '../../../features/routes/utils/telefone';
import type { Cartorio } from '../../../features/routes/services/cartorios';
import { PlacesAutocompleteInput } from '../PlacesAutocompleteInput';
import { formatarTelefone } from '../SavedContactsPicker';
import { BOTAO_CLARO, BOTAO_ESCURO, CAMPO, ROTULO } from './estilos';
import { ObservationField } from './ObservationField';
import { RegistryPicker } from './RegistryPicker';

export type CartoriosDaRota = Pick<ComponentProps<typeof RegistryPicker>, 'naRota' | 'versao' | 'onSalvo' | 'onExcluido'>;

export interface DadosParada {
  nome: string;
  endereco: string;
  /** null quando o endereço foi digitado e ainda precisa ser localizado no mapa. */
  coordenadas: PontoCoordenada | null;
  telefone: string;
  observacao: string;
  /** Só nos serviços de cartório, quando outro foi escolhido. */
  cartorio?: Cartorio;
}

export function StopEditForm({ parada, empresaId, focarCelular, cartoriosDaRota, onSalvar, onFechar, onCondicoes }: {
  parada: PontoParada;
  empresaId: string;
  focarCelular: boolean;
  cartoriosDaRota: CartoriosDaRota;
  /** Devolve a mensagem de erro, ou null quando salvou. */
  onSalvar: (dados: DadosParada) => Promise<string | null>;
  onFechar: () => void;
  onCondicoes: () => void;
}) {
  const [dados, setDados] = useState<DadosParada>(() => ({
    nome: parada.destinatario,
    endereco: parada.enderecoFormatado,
    coordenadas: parada.coordenadas,
    telefone: parada.whatsappCliente ? formatarTelefone(parada.whatsappCliente) : '',
    observacao: parada.observacoesGestor ?? '',
  }));
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const mudar = (parte: Partial<DadosParada>) => { setErro(''); setDados(atual => ({ ...atual, ...parte })); };

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (salvando) return;
    setSalvando(true);
    const problema = await onSalvar(dados);
    setSalvando(false);
    if (problema) setErro(problema);
  }

  return (
    <form onSubmit={salvar} aria-label={`Editar ${parada.destinatario}`} className="w-full space-y-3.5 rounded-xl bg-surface p-4">
      <label className={ROTULO}>{parada.cartorio ? 'Condomínio' : 'Cliente ou condomínio'}
        <input value={dados.nome} onChange={e => mudar({ nome: e.target.value })} autoComplete="off" className={CAMPO} />
      </label>
      {parada.cartorio ? <RegistryPicker {...cartoriosDaRota} servico={parada.descricaoOutro} selecionado={dados.cartorio?.id ?? parada.clienteEnderecoId} empresaId={empresaId} onSelecionar={cartorio => mudar({ cartorio })}
        onExcluido={id => { if (dados.cartorio?.id === id) mudar({ cartorio: undefined }); cartoriosDaRota.onExcluido(id); }} />
      : <div className={ROTULO}>Endereço
        <PlacesAutocompleteInput name="editar_endereco_ec" value={dados.endereco} empresaId={empresaId} coordenadas={dados.coordenadas}
          onChange={endereco => mudar({ endereco, coordenadas: endereco.trim() === parada.enderecoFormatado.trim() ? parada.coordenadas : null })}
          onAddressSelect={d => mudar({ endereco: d.enderecoCompleto, coordenadas: d.coordenadas })} />
      </div>}
      {!parada.cartorio && <label className={ROTULO}><span>Celular do cliente <span className="font-medium text-[#55657C]">(opcional)</span></span>
        <input type="tel" inputMode="tel" maxLength={25} autoFocus={focarCelular} value={dados.telefone} onChange={e => mudar({ telefone: formatarTelefoneDigitado(e.target.value) })} placeholder="(48) 99999-9999" autoComplete="off" className={CAMPO} />
      </label>}
      <ObservationField valor={dados.observacao} onChange={observacao => mudar({ observacao })} />
      <button type="button" onClick={onCondicoes} className="min-h-11 text-sm font-bold text-navy-800 underline underline-offset-4">Horário e coleta vinculada</button>
      {erro && <p role="alert" className="text-sm font-semibold text-red-700">{erro}</p>}
      <div className="flex justify-end gap-2.5">
        <button type="button" onClick={onFechar} className={BOTAO_CLARO}>Voltar</button>
        <button type="submit" disabled={salvando} className={BOTAO_ESCURO}>{salvando ? 'Salvando…' : 'Salvar parada'}</button>
      </div>
    </form>
  );
}
