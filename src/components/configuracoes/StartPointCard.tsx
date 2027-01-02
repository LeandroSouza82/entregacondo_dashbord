import { useEffect, useRef, useState } from 'react';
import { focarSedeSePedido } from '../../features/empresa/focoSede';
import { carregarSede, salvarSede } from '../../features/empresa/sede';
import { coordenadasValidas, erroLocalizacaoEndereco } from '../../features/routes/services/addressCoordinates';
import { geocodificarEndereco, salvarPontoPartidaPadrao } from '../../features/routes/services/routeOptimization';
import type { PontoCoordenada } from '../../types/logistics';
import { PlacesAutocompleteInput } from '../routing/PlacesAutocompleteInput';
import { ROTULO } from '../routing/nova-rota/estilos';
import { SettingsCard } from './SettingsCard';

export function StartPointCard({ empresaId }: { empresaId: string }) {
  const [endereco, setEndereco] = useState('');
  const [ponto, setPonto] = useState<PontoCoordenada | null>(null);
  const [estado, setEstado] = useState<'carregando' | 'pronto' | 'falhou'>('carregando');
  const campo = useRef<HTMLDivElement>(null);
  useEffect(() => { if (estado === 'pronto') focarSedeSePedido(campo.current?.querySelector('input')); }, [estado]);
  useEffect(() => {
    let ativo = true;
    if (!empresaId) return;
    carregarSede(empresaId)
      .then(sede => { if (ativo) { if (sede) { setEndereco(sede.endereco); setPonto(sede.coordenadas); } setEstado('pronto'); } })
      .catch(() => { if (ativo) setEstado('falhou'); });
    return () => { ativo = false; };
  }, [empresaId]);

  async function salvar() {
    const texto = endereco.trim();
    if (!texto) throw new Error('Escreva o endereço da sede.');
    let coordenadas = ponto;
    if (!coordenadasValidas(coordenadas)) coordenadas = (await geocodificarEndereco(texto).catch(() => null))?.coordenadas ?? null;
    if (!coordenadasValidas(coordenadas)) throw new Error(erroLocalizacaoEndereco);
    await salvarSede(empresaId, { endereco: texto, coordenadas });
    setPonto(coordenadas);
    salvarPontoPartidaPadrao({ nome: texto.split(',')[0].trim(), endereco: texto, lat: coordenadas.lat, lng: coordenadas.lng, coordenadas });
  }

  return (
    <SettingsCard titulo="Local de saída" texto="É onde o motorista retira os pacotes e de onde as rotas são calculadas." alterado={endereco} pronto={estado === 'pronto'} onSalvar={salvar}>
      <div ref={campo} className={ROTULO}>Endereço da sede
        <PlacesAutocompleteInput name="sede_empresa_ec" placeholder="Rua, número, bairro e cidade" value={endereco} empresaId={empresaId} coordenadas={ponto}
          onChange={texto => { setEndereco(texto); setPonto(null); }} onAddressSelect={d => { setEndereco(d.enderecoCompleto); setPonto(d.coordenadas); }} />
      </div>
      {estado === 'falhou' && <p role="alert" className="font-semibold text-red-700">Não foi possível carregar o local de saída. Atualize a página.</p>}
    </SettingsCard>
  );
}
