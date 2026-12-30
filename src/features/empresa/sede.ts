import { supabase } from '../../lib/supabase';
import type { PontoCoordenada } from '../../types/logistics';
import { cidadeDoEndereco } from '../routes/services/addressCoordinates';

export interface Sede { endereco: string; coordenadas: PontoCoordenada }

export async function carregarSede(empresaId: string): Promise<Sede | null> {
  const { data, error } = await supabase.from('empresas').select('ponto_partida_endereco,ponto_partida_lat,ponto_partida_lng').eq('id', empresaId).maybeSingle();
  if (error) throw error;
  if (!data?.ponto_partida_endereco || data.ponto_partida_lat == null || data.ponto_partida_lng == null) return null;
  return { endereco: data.ponto_partida_endereco, coordenadas: { lat: Number(data.ponto_partida_lat), lng: Number(data.ponto_partida_lng) } };
}

/** Vale para todos os aparelhos da empresa. */
export async function salvarSede(empresaId: string, { endereco, coordenadas }: Sede): Promise<void> {
  const cidade = cidadeDoEndereco(endereco);
  if (cidade) void supabase.from('empresas').update({ cidade }).eq('id', empresaId).then(({ error }) => { if (error) console.warn('[sede] Cidade não atualizada:', error); });
  const { data, error } = await supabase.rpc('configurar_ponto_partida_empresa', { p_empresa_id: empresaId, p_endereco: endereco, p_lat: coordenadas.lat, p_lng: coordenadas.lng });
  const resposta = data as { sucesso?: boolean; mensagem?: string } | null;
  if (error || resposta?.sucesso !== true) throw new Error(resposta?.mensagem || 'Não foi possível salvar o local de saída. Tente outra vez.');
}
