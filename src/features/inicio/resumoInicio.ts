/** Contas da tela Início, sem React nem Supabase. */
import type { PontoParada } from '../../types/logistics';
import type { EntregaDaLista } from '../deliveries/carregarEntregas';
import { countByGroup, movimentadaDesde, statusGroup, type StatusGroup } from '../deliveries/deliveryList';
import { normalizarTipoVeiculo, type MotoristaVeiculoMapa } from '../routes/utils/vehicleMovement';
import type { Frota, MotoristaDoInicio } from './carregarInicio';

const MINUTO = 60_000, HORA = 60 * MINUTO;
const ONLINE_ATE = 5 * MINUTO;
// Depois disso a última posição não ajuda mais. Quem está em rota fica o turno todo.
const SOME_APOS = 2 * HORA, SOME_APOS_EM_ROTA = 12 * HORA;
type Situacao = Exclude<StatusGroup, 'todas'>;

export function resumoDeHoje(entregas: EntregaDaLista[]) {
  const n = countByGroup(entregas);
  // Cancelada não será feita, e a "enviada de novo" já aparece como a entrega nova.
  return { total: n.a_caminho + n.entregues + n.com_problema, entregues: n.entregues, aCaminho: n.a_caminho, comProblema: n.com_problema };
}

export interface Andamento { motorista: MotoristaDoInicio; paradas: Situacao[]; visitadas: number; proxima: string }
export interface Equipe { naRua: Andamento[]; esperandoSair: Andamento[]; semRota: MotoristaDoInicio[] }

export function andamentoDaEquipe({ motoristas, rotas }: Frota, entregas: EntregaDaLista[]): Equipe {
  const equipe: Equipe = { naRua: [], esperandoSair: [], semRota: [] };
  for (const motorista of motoristas) {
    const dele = rotas.filter(r => r.motorista_id === motorista.id);
    const emRota = dele.some(r => r.status === 'em_execucao');
    const ids = new Set(dele.filter(r => !emRota || r.status === 'em_execucao').map(r => r.id));
    const doMotorista = entregas.filter(e => e.rota_id && ids.has(e.rota_id)).sort((a, b) => (a.ordem_na_rota ?? 0) - (b.ordem_na_rota ?? 0));
    const paradas = doMotorista.map(e => statusGroup(e.status));
    const visitadas = paradas.filter(p => p !== 'a_caminho').length;
    const andamento = { motorista, paradas, visitadas, proxima: doMotorista.find(e => statusGroup(e.status) === 'a_caminho')?.destinatario_nome ?? '' };
    if (emRota) equipe.naRua.push(andamento);
    else if (paradas.length > visitadas) equipe.esperandoSair.push(andamento);
    else equipe.semRota.push(motorista);
  }
  return equipe;
}

/** Paradas de hoje e das rotas ainda abertas, na ordem da rota. */
export function paradasEmOperacao(entregas: EntregaDaLista[], inicioDeHoje: string, rotasAbertas: Set<string>): EntregaDaLista[] {
  return entregas
    .filter(e => (movimentadaDesde(e, inicioDeHoje) || (e.rota_id && rotasAbertas.has(e.rota_id))) && !['canceladas', 'reenviadas'].includes(statusGroup(e.status)))
    .sort((a, b) => (a.ordem_na_rota ?? 0) - (b.ordem_na_rota ?? 0));
}

/** Ainda precisa de alguém: a caminho ou com problema em aberto. */
export const faltaResolver = (e: Pick<EntregaDaLista, 'status'>) => statusGroup(e.status) !== 'entregues';

/** As que têm lugar conhecido no mapa. */
export function paradasDoMapa(paradas: EntregaDaLista[]): PontoParada[] {
  return paradas.flatMap((e, i): PontoParada[] => {
    const c = e.clientes_enderecos;
    if (c?.latitude == null || c.longitude == null) return [];
    const lat = Number(c.latitude), lng = Number(c.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return [];
    return [{
      id: e.id, status: e.status, rotaId: e.rota_id || undefined, sequencia: e.ordem_na_rota || i + 1,
      clienteEnderecoId: e.cliente_endereco_id, nomeLocal: c.nome_identificador, destinatario: e.destinatario_nome,
      enderecoFormatado: c.endereco_completo, coordenadas: { lat, lng }, tempoMedioAtendimentoMinutos: c.tempo_medio_minutos || 0,
      tipoTarefa: e.tipo_tarefa as PontoParada['tipoTarefa'], prioridade: e.prioridade, codigoRastreio: e.codigo_rastreio,
    }];
  });
}

/** "12 min", "3 h" ou "5 dias" sem mandar a posição. Vazio: online. Null: nunca mandou. */
export function semSinalHa(atualizadaEm: string | null | undefined, agora = Date.now()): string | null {
  const passou = agora - Date.parse(atualizadaEm || '');
  if (!Number.isFinite(passou)) return null;
  if (passou < ONLINE_ATE) return '';
  if (passou < HORA) return `${Math.floor(passou / MINUTO)} min`;
  return passou < 48 * HORA ? `${Math.floor(passou / HORA)} h` : `${Math.floor(passou / (24 * HORA))} dias`;
}

/** Todos os online, e quem perdeu o sinal há pouco no último lugar em que foi visto. */
export function veiculosNoMapa({ motoristas, rotas }: Frota, agora = Date.now()): MotoristaVeiculoMapa[] {
  return motoristas.flatMap((m): MotoristaVeiculoMapa[] => {
    if (m.latitude_atual == null || m.longitude_atual == null || !m.localizacao_atualizada_em) return [];
    const dele = rotas.filter(r => r.motorista_id === m.id);
    const rota = dele.find(r => r.status === 'em_execucao') ?? dele[0];
    const limite = rota?.status === 'em_execucao' ? SOME_APOS_EM_ROTA : SOME_APOS;
    if (!(agora - Date.parse(m.localizacao_atualizada_em) < limite)) return [];
    return [{
      id: m.id, nome: m.nome, veiculo_tipo: normalizarTipoVeiculo(m.veiculo_tipo, m.veiculo_modelo),
      veiculo_modelo: m.veiculo_modelo || 'Veículo', veiculo_placa: m.veiculo_placa || '',
      status: (m.status as MotoristaVeiculoMapa['status']) || (rota ? 'em_rota' : 'disponivel'),
      coordenadas: { lat: Number(m.latitude_atual), lng: Number(m.longitude_atual) },
      localizacao_atualizada_em: m.localizacao_atualizada_em, vistoHa: semSinalHa(m.localizacao_atualizada_em, agora) || undefined, rota_id: rota?.id,
    }];
  });
}
