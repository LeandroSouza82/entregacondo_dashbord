/** Regras de exibição da assinatura (sem React nem Supabase). Quem decide o acesso é o servidor. */
export type Assinatura = {
  legado: boolean; operacional: boolean; estado?: string; dias_restantes?: number;
  teste_fim?: string; pago_ate?: string; servidor_em: string;
  atendimentos_mes?: number; limite_atendimentos?: number;
  checkout_estado?: 'pending' | 'authorized' | 'paused' | 'cancelled' | null;
  checkout_pendente?: boolean; cobranca_inicio?: string | null; proxima_cobranca?: string | null;
  acesso_ate?: string; pagamento_estado?: string | null;
  forma?: 'cartao' | 'pix' | null; pix_liberado?: boolean;
};

/** Avisa todas as partes da tela que mostram o plano depois de um pagamento. */
export const ASSINATURA_MUDOU = 'assinatura-mudou';

export function dataHora(value?: string | null): string {
  if (!value || !Number.isFinite(Date.parse(value))) return 'a data informada no checkout';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(value));
}

const DIAS_DE_AVISO = 5;
export type AvisoPix = { tom: 'amarelo' | 'laranja' | 'vermelho'; texto: string };

/** Quem paga por Pix, ou cancelou o cartão, precisa renovar antes do vencimento. A cobrança no cartão é automática e não gera este aviso. */
export function avisoPix(a: Partial<Assinatura> | null): AvisoPix | null {
  if (!a || a.legado || a.forma === 'cartao') return null;
  const porPix = a.forma === 'pix';
  if (porPix && a.estado === 'tolerancia') return { tom: 'laranja', texto: `Seu plano venceu. Você pode trabalhar até ${dataHora(a.acesso_ate)}.` };
  if (porPix && a.estado === 'expirada') return { tom: 'vermelho', texto: 'Seu plano venceu e as entregas estão pausadas. Pague para liberar imediatamente.' };
  const dias = a.dias_restantes ?? Infinity;
  if (a.estado !== 'ativa' || dias > DIAS_DE_AVISO) return null;
  return { tom: 'amarelo', texto: `Seu plano ${porPix ? 'vence' : 'termina'} em ${dias} ${dias === 1 ? 'dia' : 'dias'}.` };
}
