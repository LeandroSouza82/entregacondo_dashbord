import { supabase } from '../../lib/supabase';
import { requireCompanyId } from '../../lib/company';
import type { PontoParada } from '../../types/logistics';
import { normalizeCustomerWhatsApp } from '../routes/services/customerContact';
import { coordenadasValidas } from '../routes/services/addressCoordinates';
import { adicionarTentativaAoRascunho, removerTentativaDoRascunho } from '../routes/services/rascunhoRota';
import { TIPO_CARTORIO } from '../routes/services/cartorios';
import type { EntregaDaLista } from './carregarEntregas';

type Resposta = { data: unknown; error: { code?: string; message: string } | null };

/** Só as mensagens escritas por nós no banco chegam ao gestor. */
function conferir({ data, error }: Resposta, padrao: string) {
  if (error?.code === 'PGRST202') throw new Error('Esta função ainda não foi ligada no sistema. Fale com o suporte.');
  if (error) throw new Error(error.code === 'P0001' || error.code === '42501' ? error.message : padrao);
  const resposta = data as { sucesso?: boolean; mensagem?: string } | null;
  if (resposta?.sucesso !== true) throw new Error(resposta?.mensagem || padrao);
}

export async function tentarDeNovo(entregaId: string, motoristaId: string): Promise<void> {
  conferir(await supabase.rpc('tentar_entrega_novamente', { p_entrega_id: entregaId, p_motorista_id: motoristaId }),
    'Não foi possível reenviar. Confira a internet e tente novamente.');
  removerTentativaDoRascunho(entregaId);
}

export async function cancelarEntrega(entregaId: string): Promise<void> {
  conferir(await supabase.rpc('cancelar_entrega_com_problema', { p_entrega_id: entregaId }),
    'Não foi possível cancelar. Confira a internet e tente novamente.');
  removerTentativaDoRascunho(entregaId);
}

export async function cancelarPedidoComMotorista(entregaId: string): Promise<void> {
  conferir(await supabase.rpc('cancelar_pedido_com_motorista', { p_entrega_id: entregaId }),
    'Não foi possível cancelar. Confira a internet e tente novamente.');
}

export async function passarParaOutroMotorista(entregaIds: string[], motoristaId: string): Promise<void> {
  conferir(await supabase.rpc('passar_pedidos_para_motorista', { p_ids: entregaIds, p_motorista_id: motoristaId }),
    'Não foi possível confirmar a troca. Atualize a lista e confira antes de tentar outra vez.');
}

/** Deixa a parada pronta na Nova rota. O problema só some da lista quando a rota for enviada. */
export function guardarParaOutraRota(entrega: EntregaDaLista): void {
  const cliente = entrega.clientes_enderecos;
  const coordenadas = { lat: Number(cliente?.latitude), lng: Number(cliente?.longitude) };
  if (!cliente || !coordenadasValidas(coordenadas)) throw new Error('O endereço deste cliente está incompleto. Corrija na tela Clientes.');
  const parada: PontoParada = {
    id: crypto.randomUUID(), novaTentativaDe: entrega.id, sequencia: 1,
    clienteEnderecoId: entrega.cliente_endereco_id, nomeLocal: cliente.nome_identificador,
    destinatario: entrega.destinatario_nome, unidade: entrega.unidade_apartamento || '',
    whatsappCliente: telefoneDaEntrega(entrega) || undefined, enderecoFormatado: cliente.endereco_completo, coordenadas,
    tempoMedioAtendimentoMinutos: cliente.tempo_medio_minutos || 15, prioridade: entrega.prioridade,
    codigoRastreio: '', tipoTarefa: entrega.tipo_tarefa as PontoParada['tipoTarefa'],
    descricaoOutro: entrega.descricao_outro || undefined, cartorio: cliente.tipo_local === TIPO_CARTORIO ? cliente.nome_identificador : undefined,
    observacoesGestor: entrega.observacoes_gestor || undefined,
  };
  adicionarTentativaAoRascunho(parada);
}

/** Depois de enviar a rota: marca como resolvidos os problemas que ela refaz. */
export async function vincularNovasTentativas(paradas: PontoParada[]): Promise<boolean> {
  const respostas = await Promise.all(paradas.filter(p => p.novaTentativaDe).map(async p => {
    try {
      conferir(await supabase.rpc('vincular_nova_tentativa', { p_entrega_id: p.novaTentativaDe!, p_nova_entrega_id: p.id }), '');
      return true;
    } catch (erro) { console.warn('[resolverOcorrencia] Nova tentativa não vinculada:', erro); return false; }
  }));
  return respostas.every(Boolean);
}

/** O número do cadastro do cliente vale mais que o usado naquela entrega. */
export function telefoneDaEntrega(e: Pick<EntregaDaLista, 'destinatario_telefone' | 'clientes_enderecos'>): string {
  // No serviço de cartório, o cadastro é o do cartório: vale o celular do condomínio, informado no pedido.
  const doCadastro = e.clientes_enderecos?.tipo_local === TIPO_CARTORIO ? null : e.clientes_enderecos?.whatsapp_cliente;
  for (const numero of [doCadastro, e.destinatario_telefone]) {
    try { if (numero) return normalizeCustomerWhatsApp(numero); } catch { /* número antigo incompleto: tenta o próximo */ }
  }
  return '';
}

/** Grava o celular no cadastro do cliente, para esta e para as próximas entregas. */
export async function salvarCelularDoCliente(entrega: Pick<EntregaDaLista, 'cliente_endereco_id' | 'clientes_enderecos'>, digitado: string): Promise<string> {
  const celular = normalizeCustomerWhatsApp(digitado);
  if (!celular) throw new Error('Digite o celular com DDD.');
  const cliente = entrega.clientes_enderecos;
  if (!cliente) throw new Error('Cliente não encontrado.');
  if (cliente.tipo_local === TIPO_CARTORIO) throw new Error('Este pedido usa o endereço do cartório. Informe o celular no cadastro do condomínio, na tela Clientes.');
  const falha = 'Não foi possível salvar o celular. Tente outra vez.';
  conferir(await supabase.rpc('salvar_cliente_endereco', { p_dados: {
    empresa_id: await requireCompanyId(), id: entrega.cliente_endereco_id, whatsapp_cliente: celular,
    nome_identificador: cliente.nome_identificador, endereco_completo: cliente.endereco_completo,
    latitude: cliente.latitude, longitude: cliente.longitude, tempo_medio_minutos: Math.round(Number(cliente.tempo_medio_minutos ?? 15)),
  } }), falha);
  return celular;
}
