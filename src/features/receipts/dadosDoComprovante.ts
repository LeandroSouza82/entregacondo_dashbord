import { receiptField, receiptLabel } from '../../components/dashboard/receiptLabels';

/** O que aparece em um comprovante: igual no painel, no link do cliente e no PDF. */
export interface DadosDoComprovante {
  entrega_id: string;
  empresa_nome: string;
  destinatario_nome: string;
  endereco?: string | null;
  tipo_tarefa?: string | null;
  codigo_rastreio?: string | null;
  motorista_nome?: string | null;
  recebedor_tipo: string;
  recebedor_nome?: string | null;
  observacao?: string | null;
  motivo_falha?: string | null;
  chegada_em?: string | null;
  concluida_em: string;
  duracao_segundos: number;
  latitude?: number | null;
  longitude?: number | null;
  foto_url?: string | null;
  assinatura_url?: string | null;
}

// Todos os horários do comprovante usam o horário de Brasília.
const timeZone = 'America/Sao_Paulo';
const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone });
const data = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', timeZone });

export const naoRealizado = (c: Pick<DadosDoComprovante, 'recebedor_tipo'>) => c.recebedor_tipo === 'tentativa_falha';

export function resultado(c: DadosDoComprovante): string {
  if (naoRealizado(c)) return 'Atendimento não realizado';
  return c.tipo_tarefa === 'entrega' ? 'Entrega concluída' : c.tipo_tarefa === 'coleta' ? 'Coleta concluída' : 'Atendimento concluído';
}

export function duracao(segundos: number): string {
  const s = Math.round(segundos), h = Math.floor(s / 3600), min = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${min} min` : `${min} min ${s % 60} s`;
}

/** Linhas do comprovante. O que não foi registrado não aparece. */
export function linhasDoComprovante(c: DadosDoComprovante): [string, string][] {
  const falhou = naoRealizado(c), fim = new Date(c.concluida_em);
  const chegada = c.chegada_em && Number.isFinite(Date.parse(c.chegada_em)) ? new Date(c.chegada_em) : null;
  const linhas: [string, string | null | undefined][] = [
    falhou ? ['Motivo da falha', c.motivo_falha?.trim() || 'Motivo não informado no registro.']
      : [receiptField(c.recebedor_tipo, c.tipo_tarefa), [c.recebedor_nome, receiptLabel(c.recebedor_tipo)].filter(Boolean).join(' · ')],
    ['Data', data.format(fim)],
    // Uma chegada em outro dia só confunde se vier sem a data.
    ['Chegada ao local', chegada && (data.format(chegada) === data.format(fim) ? '' : `${data.format(chegada)}, `) + hora.format(chegada)],
    [falhou ? 'Horário da tentativa' : 'Horário de conclusão', `${hora.format(fim)} (Brasília)`],
    ['Tempo de atendimento', duracao(c.duracao_segundos)],
    ['Motorista', c.motorista_nome],
    ['Código do pedido', c.codigo_rastreio],
    ['Observações', c.observacao],
  ];
  return linhas.filter((l): l is [string, string] => Boolean(l[1]));
}

export function localDaConfirmacao(c: DadosDoComprovante): { lat: number; lng: number } | null {
  if (typeof c.latitude !== 'number' || typeof c.longitude !== 'number') return null;
  const valido = Math.abs(c.latitude) <= 90 && Math.abs(c.longitude) <= 180 && (c.latitude !== 0 || c.longitude !== 0);
  return valido ? { lat: c.latitude, lng: c.longitude } : null;
}

/** Imagem pronta do mapa: leve no celular e também sai no PDF. */
export function imagemDoMapa({ lat, lng }: { lat: number; lng: number }, token = import.meta.env.VITE_MAPBOX_TOKEN || ''): string | null {
  if (!token) return null;
  const ponto = `${lng.toFixed(6)},${lat.toFixed(6)}`;
  return `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/pin-l+C2410C(${ponto})/${ponto},16/640x300@2x?access_token=${token}`;
}
