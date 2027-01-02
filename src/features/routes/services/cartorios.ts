import { requireCompanyId } from '../../../lib/company';
import { supabase } from '../../../lib/supabase';
import type { PontoCoordenada } from '../../../types/logistics';
import { coordenadasValidas, erroLocalizacaoEndereco } from './addressCoordinates';
import { geocodificarEndereco } from './routeOptimization';
import { salvarClienteEndereco } from './salvarClienteEndereco';

/** Destino do registro de ata: cadastrado uma vez e usado por todos os condomínios. */
export interface Cartorio { id: string; nome: string; endereco: string; coordenadas: PontoCoordenada }

export const TIPO_CARTORIO = 'cartorio';

/** O gestor também escreve o serviço à mão: "ata da assembleia", "Registro de atas". */
export const ehRegistroDeAta = (servico?: string | null): boolean => /\batas?\b/i.test(servico ?? '');

export async function listarCartorios(): Promise<Cartorio[]> {
  const { data, error } = await supabase.from('clientes_enderecos')
    .select('id,nome_identificador,endereco_completo,latitude,longitude')
    .eq('empresa_id', await requireCompanyId()).eq('tipo_local', TIPO_CARTORIO).order('nome_identificador');
  if (error) throw new Error('Não foi possível carregar os cartórios.');
  return (data || [])
    .map(c => ({ id: c.id, nome: c.nome_identificador, endereco: c.endereco_completo, coordenadas: { lat: Number(c.latitude), lng: Number(c.longitude) } }))
    .filter(c => coordenadasValidas(c.coordenadas));
}

export async function cadastrarCartorio(dados: { nome: string; endereco: string; coordenadas: PontoCoordenada | null }): Promise<Cartorio> {
  const nome = dados.nome.trim(), endereco = dados.endereco.trim();
  if (!nome) throw new Error('Informe o nome do cartório.');
  if (!endereco) throw new Error('Informe o endereço do cartório.');
  let { coordenadas } = dados;
  if (!coordenadasValidas(coordenadas)) coordenadas = (await geocodificarEndereco(endereco).catch(() => null))?.coordenadas ?? null;
  if (!coordenadasValidas(coordenadas)) throw new Error(erroLocalizacaoEndereco);
  const salvo = await salvarClienteEndereco({ nome_identificador: nome, endereco_completo: endereco, coordenadas, tipo_local: TIPO_CARTORIO });
  // O banco reaproveita o cadastro de mesmo nome e endereço, sem mudar o tipo dele.
  if (salvo.tipo_local !== TIPO_CARTORIO) throw new Error('Já existe um cliente com este nome e endereço. Use outro nome, como "Cartório Faria".');
  return { id: salvo.id, nome: salvo.nome_identificador, endereco: salvo.endereco_completo, coordenadas };
}
