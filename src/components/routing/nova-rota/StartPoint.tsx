import { useState } from 'react';
import type { PontoCoordenada } from '../../../types/logistics';
import { PlacesAutocompleteInput } from '../PlacesAutocompleteInput';
import { BOTAO_CLARO } from './estilos';

export function StartPoint({ texto, empresaId, fixado, onTexto, onEscolher, onFixar }: {
  texto: string;
  empresaId: string;
  fixado: boolean;
  onTexto: (texto: string) => void;
  onEscolher: (dados: { enderecoCompleto: string; nomeLocal?: string; coordenadas: PontoCoordenada }) => void;
  onFixar: () => void;
}) {
  const [editando, setEditando] = useState(false);
  return (
    <div className="space-y-2.5 text-sm text-navy-800">
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 break-words"><span className="text-[#55657C]">Saída: </span><strong>{texto || 'Escolha o local de saída'}</strong></p>
        <button type="button" onClick={() => setEditando(v => !v)} aria-expanded={editando} className="min-h-11 shrink-0 px-1 font-bold text-terracotta-600">{editando ? 'Fechar' : 'Trocar'}</button>
      </div>
      {editando && (
        <div className="space-y-2.5">
          <PlacesAutocompleteInput name="ponto_partida_autocomplete_ec" placeholder="Buscar o endereço de saída" value={texto} empresaId={empresaId} onChange={onTexto} onAddressSelect={onEscolher} />
          <button type="button" onClick={onFixar} disabled={fixado} className={`${BOTAO_CLARO} w-full`}>{fixado ? 'Esta é a sede da empresa' : 'Usar sempre este endereço'}</button>
        </div>
      )}
    </div>
  );
}
