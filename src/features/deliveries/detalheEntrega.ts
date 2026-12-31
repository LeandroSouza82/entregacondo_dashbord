import { receiptLabel, resultadoDoServico } from '../../components/dashboard/receiptLabels';
import type { ComprovanteDaLista, EntregaDaLista } from './carregarEntregas';
import { AGUARDANDO_ACEITE, PASSADA_ADIANTE, statusGroup, windowLabel } from './deliveryList';

const hora = (iso: string) => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

export function quemRecebeu(c?: ComprovanteDaLista): string {
  if (!c) return '';
  if (c.recebedor_tipo === 'tentativa_falha') return 'Não entregue';
  const tipo = receiptLabel(c.recebedor_tipo);
  return c.recebedor_nome ? `${c.recebedor_nome} (${tipo.toLocaleLowerCase('pt-BR')})` : tipo;
}

const LOCAL_SEM_PESSOA: Record<string, string> = { locker: 'no locker', correio: 'no correio' };

/** Uma frase que responde: chegou, quem recebeu, a que horas, ou o que deu errado. */
export function detalheEntrega(entrega: EntregaDaLista, comprovante?: ComprovanteDaLista, motivo?: string): string {
  if (entrega.status === PASSADA_ADIANTE) return 'Esta entrega passou para outro motorista. Procure pelo mesmo cliente para acompanhar.';
  const grupo = statusGroup(entrega.status);
  if (grupo === 'a_caminho') {
    if (!entrega.motorista_id) return 'Ainda sem motorista.';
    const janela = entrega.janela_inicio || entrega.janela_fim ? ` Horário combinado: ${windowLabel(entrega)}.` : '';
    return `${entrega.status === AGUARDANDO_ACEITE ? 'O motorista ainda não aceitou este pedido' : 'O motorista ainda não chegou neste endereço'}.${janela}`;
  }
  const quando = comprovante?.concluida_em || entrega.data_hora_entrega;
  const as = quando ? ` às ${hora(quando)}` : '';
  if (grupo === 'entregues') {
    if (!comprovante) return `Entrega concluída${as}.`;
    const provas = [comprovante.foto_path && 'foto', comprovante.assinatura_path && 'assinatura'].filter(Boolean).join(' e ');
    const resultado = resultadoDoServico(comprovante.recebedor_tipo);
    if (resultado) return `${resultado}${as}.${provas ? ` Com ${provas}.` : ''}`;
    const local = LOCAL_SEM_PESSOA[comprovante.recebedor_tipo];
    return `${local ? `${entrega.tipo_tarefa === 'coleta' ? 'Retirado' : 'Deixado'} ${local}` : `Recebido por ${quemRecebeu(comprovante)}`}${as}.${provas ? ` Com ${provas}.` : ''}`;
  }
  const razao = (motivo || comprovante?.observacao || 'O motorista não conseguiu entregar').replace(/[.\s]+$/, '');
  const fim = grupo === 'canceladas' ? ' Entrega cancelada.' : grupo === 'reenviadas' ? ' Já foi enviada de novo.' : '';
  return `${razao}${as}.${fim}`;
}
