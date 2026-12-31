import { mensagemProblemaPadrao } from '../empresa/mensagemProblema';
import { normalizeCustomerWhatsApp } from '../routes/services/customerContact';
import { AGUARDANDO_ACEITE, PASSADA_ADIANTE, statusGroup, type StatusGroup } from './deliveryList';

const TEXTO: Record<Exclude<StatusGroup, 'todas' | 'com_problema'>, string> = {
  a_caminho: 'Seu pedido está a caminho.',
  entregues: 'Sua entrega foi concluída. Posso ajudar em algo?',
  canceladas: 'Estou falando sobre a sua entrega.',
  reenviadas: 'Vamos passar aí de novo para fazer a sua entrega.',
};

/** Link que abre a conversa do cliente já com a mensagem pronta. Sem número válido, null. `mensagemProblema`: texto das Configurações. */
export function linkWhatsApp(telefone: string | null | undefined, empresa: string, status: string, mensagemProblema = ''): string | null {
  let numero: string;
  try { numero = normalizeCustomerWhatsApp(telefone || ''); } catch { return null; }
  if (!numero) return null;
  const grupo = statusGroup(status);
  const mensagem = grupo === 'com_problema' ? mensagemProblema || mensagemProblemaPadrao(empresa)
    : `Olá! ${empresa ? `Aqui é da ${empresa}. ` : ''}${status === AGUARDANDO_ACEITE || status === PASSADA_ADIANTE ? 'Já estamos cuidando do seu pedido.' : TEXTO[grupo]}`;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
}
