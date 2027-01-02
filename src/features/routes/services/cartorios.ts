import { requireCompanyId } from '../../../lib/company';
import { supabase } from '../../../lib/supabase';
import type { PontoCoordenada } from '../../../types/logistics';
import { cidadeDoEndereco, coordenadasValidas, erroLocalizacaoEndereco } from './addressCoordinates';
import { geocodificarEndereco } from './routeOptimization';

/** Destino dos serviços de cartório: cadastrado uma vez e usado por todos os condomínios. */
export interface Cartorio { id: string; nome: string; endereco: string; coordenadas: PontoCoordenada; tempoMedio: number; registraAta: boolean }

export const TIPO_CARTORIO = 'cartorio';
/** Fica na observação do cadastro, onde o gestor também consegue ler. */
const NAO_REGISTRA_ATA = 'Não registra ata.';

const simples = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** O gestor também escreve o serviço à mão: "ata da assembleia", "Reconhecer firma". */
export const ehServicoDeCartorio = (servico?: string | null): boolean =>
  /\b(atas?|cartorios?|notarial|notariais|autenticac(ao|oes)|autenticar|averbac(ao|oes)|averbar|escrituras?|convenc(ao|oes))\b|\breconhec\w* (de )?firmas?\b/.test(simples(servico ?? ''));

export const ehRegistroDeAta = (servico?: string | null): boolean => /\batas?\b/.test(simples(servico ?? ''));

export async function listarCartorios(): Promise<Cartorio[]> {
  const { data, error } = await supabase.from('clientes_enderecos')
    .select('id,nome_identificador,endereco_completo,latitude,longitude,tempo_medio_minutos,observacoes_acesso')
    .eq('empresa_id', await requireCompanyId()).eq('tipo_local', TIPO_CARTORIO).order('nome_identificador');
  if (error) throw new Error('Não foi possível carregar os cartórios.');
  return (data || [])
    .map(c => ({ id: c.id, nome: c.nome_identificador, endereco: c.endereco_completo, coordenadas: { lat: Number(c.latitude), lng: Number(c.longitude) }, tempoMedio: c.tempo_medio_minutos || 15, registraAta: !c.observacoes_acesso?.includes(NAO_REGISTRA_ATA) }))
    .filter(c => coordenadasValidas(c.coordenadas));
}

const mesmaRua = (a: string, b: string) => simples(a.split(',')[0]) === simples(b.split(',')[0]);

export interface DadosCartorio { nome: string; endereco: string; coordenadas: PontoCoordenada | null; registraAta: boolean }

/** Cadastra ou corrige. A correção vale também para os serviços que já estão com o motorista. */
export async function salvarCartorio(dados: DadosCartorio, atual: Cartorio | null, cartorios: Cartorio[]): Promise<Cartorio> {
  const nome = dados.nome.trim(), endereco = dados.endereco.trim();
  if (!nome) throw new Error('Informe o nome do cartório.');
  if (!endereco) throw new Error('Informe o endereço do cartório.');
  if (cartorios.some(c => c.id !== atual?.id && simples(c.nome) === simples(nome) && simples(c.endereco) === simples(endereco)))
    throw new Error('Este cartório já está cadastrado.');
  let { coordenadas } = dados;
  if (!coordenadasValidas(coordenadas)) coordenadas = (await geocodificarEndereco(endereco).catch(() => null))?.coordenadas ?? null;
  // Só o número foi incluído ou corrigido: a posição já confirmada na mesma rua continua valendo.
  if (!coordenadasValidas(coordenadas) && atual && mesmaRua(atual.endereco, endereco)) ({ coordenadas } = atual);
  if (!coordenadasValidas(coordenadas)) throw new Error(erroLocalizacaoEndereco);

  const { data, error } = await supabase.rpc('salvar_cliente_endereco', { p_dados: {
    empresa_id: await requireCompanyId(), ...(atual ? { id: atual.id } : {}), nome_identificador: nome, endereco_completo: endereco,
    latitude: coordenadas.lat, longitude: coordenadas.lng, cidade: cidadeDoEndereco(endereco), cep: endereco.match(/\b\d{5}-?\d{3}\b/)?.[0] || '',
    tempo_medio_minutos: Math.round(atual?.tempoMedio ?? 15), tipo_local: TIPO_CARTORIO,
    ...(dados.registraAta ? {} : { observacoes_acesso: NAO_REGISTRA_ATA }),
  } });
  const resposta = data as { mensagem?: string; cliente?: { id: string; tipo_local?: string } } | null;
  if (error || !resposta?.cliente?.id) throw new Error(resposta?.mensagem || 'Não foi possível salvar o cartório. Confira a internet e tente novamente.');
  // O banco reaproveita o cadastro de mesmo nome e endereço, sem mudar o tipo dele.
  if (resposta.cliente.tipo_local !== TIPO_CARTORIO) throw new Error('Já existe um cliente com este nome e endereço. Use outro nome, como "Cartório Faria".');
  // O banco mantém a observação antiga quando nenhuma é enviada: voltar a registrar ata exige apagá-la.
  if (dados.registraAta && atual && !atual.registraAta) {
    const limpeza = await supabase.rpc('limpar_observacao_cliente', { p_id: atual.id });
    if (limpeza.error) throw new Error('Os dados foram salvos, mas não foi possível liberar o cartório para atas. Tente novamente.');
  }
  return { id: resposta.cliente.id, nome, endereco, coordenadas, tempoMedio: atual?.tempoMedio ?? 15, registraAta: dados.registraAta };
}

export async function excluirCartorio(id: string): Promise<void> {
  const { data, error } = await supabase.rpc('excluir_cliente_endereco', { p_id: id });
  const resposta = data as { sucesso?: boolean; codigo?: string } | null;
  if (resposta?.codigo === 'ENDERECO_EM_USO') throw new Error('Este cartório já foi usado em serviços e precisa ser mantido no histórico. Se mudou de endereço, toque em Editar.');
  if (error || resposta?.sucesso !== true) throw new Error('Não foi possível excluir o cartório. Confira a internet e tente novamente.');
}
