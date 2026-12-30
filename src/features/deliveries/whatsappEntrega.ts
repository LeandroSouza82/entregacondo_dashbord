import { normalizeCustomerWhatsApp } from '../routes/services/customerContact';
import { statusGroup, type StatusGroup } from './deliveryList';

const TEXTO: Record<Exclude<StatusGroup, 'todas'>, string> = {
  a_caminho: 'Seu pedido está a caminho.',
  entregues: 'Sua entrega foi concluída. Posso ajudar em algo?',
  com_problema: 'Nosso motorista passou aí e não conseguiu fazer a entrega. Qual o melhor horário para tentar de novo?',
  canceladas: 'Estou falando sobre a sua entrega.',
  reenviadas: 'Vamos passar aí de novo para fazer a sua entrega.',
};

/** Link que abre a conversa do cliente já com a mensagem pronta. Sem número válido, null. */
export function linkWhatsApp(telefone: string | null | undefined, empresa: string, status: string): string | null {
  let numero: string;
  try { numero = normalizeCustomerWhatsApp(telefone || ''); } catch { return null; }
  if (!numero) return null;
  const saudacao = empresa ? `Olá! Aqui é da ${empresa}. ` : 'Olá! ';
  return `https://wa.me/${numero}?text=${encodeURIComponent(saudacao + TEXTO[statusGroup(status)])}`;
}
