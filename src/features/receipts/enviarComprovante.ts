import { supabase, supabaseUrl } from '../../lib/supabase';
import type { Comprovante } from './buscarComprovantes';
import { naoRealizado, type DadosDoComprovante } from './dadosDoComprovante';
import { shareReceipt } from './receiptSharing';

export type LinkDoCliente = { url: string; expiresAt: string };
/** Criar um link novo cancela o anterior. Por isso o mesmo link é reaproveitado enquanto o painel estiver aberto. */
const criados = new Map<string, Promise<LinkDoCliente>>();

export async function linkDoCliente(c: Comprovante): Promise<LinkDoCliente> {
  const anterior = await criados.get(c.entrega_id)?.catch(() => null);
  if (anterior && Date.parse(anterior.expiresAt) > Date.now() + 86_400_000) return anterior;
  const novo = shareReceipt(supabase, c, window.location.href, supabaseUrl);
  criados.set(c.entrega_id, novo);
  novo.catch(() => { if (criados.get(c.entrega_id) === novo) criados.delete(c.entrega_id); });
  return novo;
}

export async function cancelarLinkDoCliente(entregaId: string): Promise<void> {
  const { data, error } = await supabase.rpc('revogar_compartilhamento_comprovante', { p_entrega_id: entregaId });
  if (error || (data as { sucesso?: boolean } | null)?.sucesso !== true) throw new Error('Não foi possível cancelar o link. Tente novamente.');
  criados.delete(entregaId);
}

export function mensagemDoComprovante(c: DadosDoComprovante, link: LinkDoCliente): string {
  const formato = (iso: string, opcoes: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', ...opcoes });
  const quando = `${formato(c.concluida_em, { dateStyle: 'short' })} às ${formato(c.concluida_em, { timeStyle: 'short' })}`;
  const servico = c.tipo_tarefa === 'entrega' ? 'da entrega' : c.tipo_tarefa === 'coleta' ? 'da coleta' : 'do atendimento';
  return [
    `Olá!${c.empresa_nome ? ` Aqui é da ${c.empresa_nome}.` : ''}`,
    naoRealizado(c)
      ? `Segue o registro da tentativa de atendimento para ${c.destinatario_nome}, em ${quando}.`
      : `Segue o comprovante ${servico} para ${c.destinatario_nome}, em ${quando}.`,
    `Consulte todos os detalhes do registro:\n${link.url}`,
    `Link disponível até ${formato(link.expiresAt, { dateStyle: 'short' })}.`,
  ].join('\n\n');
}
