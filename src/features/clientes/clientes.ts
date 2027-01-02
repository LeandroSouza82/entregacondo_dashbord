import { supabase } from '../../lib/supabase';
import { requireCompanyId } from '../../lib/company';
import type { PontoCoordenada } from '../../types/logistics';
import { TIPO_CARTORIO } from '../routes/services/cartorios';
import { cidadeDoEndereco, coordenadasValidas, erroLocalizacaoEndereco } from '../routes/services/addressCoordinates';
import { legacyAddressNotes, normalizeCustomerWhatsApp } from '../routes/services/customerContact';
import { geocodificarEndereco } from '../routes/services/routeOptimization';

export interface Cliente {
  id: string; nome: string; endereco: string; celular: string; observacao: string;
  coordenadas: PontoCoordenada | null; tempoMedio: number; cartorio?: boolean;
}
export interface DadosCliente { nome: string; endereco: string; celular: string; observacao: string; coordenadas: PontoCoordenada | null }

const PAGINA = 1000;
interface Linha {
  id: string; nome_identificador: string | null; endereco_completo: string | null; whatsapp_cliente: string | null; observacoes_acesso: string | null;
  destinatario_padrao: string | null; latitude: number | null; longitude: number | null; tempo_medio_minutos: number | null; tipo_local?: string | null;
}

export async function carregarClientes(): Promise<Cliente[]> {
  const empresa = await requireCompanyId();
  const linhas: Linha[] = [];
  for (let inicio = 0; ; inicio += PAGINA) {
    const { data, error } = await supabase.from('clientes_enderecos')
      .select('id,nome_identificador,endereco_completo,whatsapp_cliente,observacoes_acesso,destinatario_padrao,latitude,longitude,tempo_medio_minutos,tipo_local')
      .eq('empresa_id', empresa).order('id').range(inicio, inicio + PAGINA - 1);
    if (error) throw error;
    linhas.push(...((data || []) as Linha[]));
    if ((data || []).length < PAGINA) break;
  }
  return linhas.map(l => {
    const coordenadas = l.latitude == null || l.longitude == null ? null : { lat: Number(l.latitude), lng: Number(l.longitude) };
    return {
      id: l.id, nome: l.nome_identificador || 'Sem nome', endereco: l.endereco_completo?.trim() || '', celular: l.whatsapp_cliente || '',
      observacao: legacyAddressNotes(l.observacoes_acesso, l.destinatario_padrao),
      coordenadas: coordenadasValidas(coordenadas) ? coordenadas : null, tempoMedio: l.tempo_medio_minutos || 15, cartorio: l.tipo_local === TIPO_CARTORIO,
    };
  }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
}

const simples = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function filtrarClientes(clientes: Cliente[], busca: string): Cliente[] {
  const termo = simples(busca), digitos = busca.replace(/\D/g, '');
  if (!termo) return clientes;
  return clientes.filter(c => simples(`${c.nome} ${c.endereco} ${c.observacao}`).includes(termo) || (digitos.length >= 4 && c.celular.includes(digitos)));
}

/** Grava um cliente novo ou editado. Devolve um aviso quando só a limpeza da observação falhou. */
export async function salvarCliente(dados: DadosCliente, atual: Cliente | null, clientes: Cliente[]): Promise<string | null> {
  const nome = dados.nome.trim(), endereco = dados.endereco.trim(), observacao = dados.observacao.trim();
  if (!nome || !endereco) throw new Error('Preencha o nome e o endereço.');
  const celular = normalizeCustomerWhatsApp(dados.celular);
  // O banco juntaria os dois em silêncio, trocando o celular do que já existe.
  if (clientes.some(c => c.id !== atual?.id && simples(c.nome) === simples(nome) && simples(c.endereco) === simples(endereco)))
    throw new Error('Este cliente já está salvo com esse mesmo endereço.');
  let coordenadas = dados.coordenadas;
  if (!coordenadasValidas(coordenadas)) coordenadas = (await geocodificarEndereco(endereco).catch(() => null))?.coordenadas ?? null;
  if (!coordenadasValidas(coordenadas)) throw new Error(erroLocalizacaoEndereco);

  const { data, error } = await supabase.rpc('salvar_cliente_endereco', { p_dados: {
    empresa_id: await requireCompanyId(), ...(atual ? { id: atual.id } : {}), nome_identificador: nome, endereco_completo: endereco,
    whatsapp_cliente: celular || null, observacoes_acesso: observacao || null, latitude: coordenadas.lat, longitude: coordenadas.lng,
    // O servidor só aceita minutos inteiros, e a média costuma ser quebrada.
    cidade: cidadeDoEndereco(endereco), cep: endereco.match(/\b\d{5}-?\d{3}\b/)?.[0] || '', tempo_medio_minutos: Math.round(atual?.tempoMedio ?? 15),
  } });
  const resposta = data as { sucesso?: boolean; mensagem?: string } | null;
  if (error || resposta?.sucesso !== true) throw new Error(resposta?.mensagem || 'Não foi possível salvar. Confira a internet e tente novamente.');

  if (atual?.observacao && !observacao) {
    const limpeza = await supabase.rpc('limpar_observacao_cliente', { p_id: atual.id });
    if (limpeza.error) return 'O cliente foi salvo, mas a observação antiga não pôde ser apagada.';
  }
  return null;
}
