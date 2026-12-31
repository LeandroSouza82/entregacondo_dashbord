import { useCallback, useEffect, useRef, useState } from 'react';
import { requireCompanyId } from '../../lib/company';
import { ehSiteDeTeste, PAGAMENTO_SO_NO_OFICIAL } from '../../lib/ambiente';
import { supabase } from '../../lib/supabase';
import { ASSINATURA_MUDOU, type Assinatura } from './assinatura';

export type Recado = { tipo: 'ok' | 'info' | 'erro'; texto: string };

export type AcaoCartao = 'cartao' | 'conferir' | 'trocar' | 'cancelar';
const PEDIDOS: Record<AcaoCartao, { funcao: string; corpo: Record<string, unknown>; falha: string }> = {
  cartao: { funcao: 'assinatura-checkout', corpo: { consultar: false }, falha: 'Não foi possível abrir o pagamento. Tente novamente em instantes.' },
  conferir: { funcao: 'assinatura-checkout', corpo: { consultar: true }, falha: 'Não foi possível conferir agora. Tente novamente em instantes.' },
  trocar: { funcao: 'assinatura-gerenciar', corpo: { acao: 'trocar' }, falha: 'Não foi possível iniciar a troca do cartão. O cartão atual continua cadastrado.' },
  cancelar: { funcao: 'assinatura-gerenciar', corpo: { acao: 'cancelar' }, falha: 'Não foi possível confirmar o cancelamento. Tente novamente em instantes.' },
};

/** Explicação escrita pelo servidor para o gestor; vazio quando não há. */
async function avisoDoServidor(falha: { context?: { json?: () => Promise<unknown> } }): Promise<string> {
  try { const corpo = await falha.context?.json?.() as { error?: unknown } | undefined; return typeof corpo?.error === 'string' ? corpo.error : ''; } catch { return ''; }
}

const erro = (texto: string): Recado => ({ tipo: 'erro', texto });

function resultado(data: { estado?: string; pagamento?: string | null } | null): Recado {
  if (data?.pagamento === 'approved') return { tipo: 'ok', texto: 'Pagamento confirmado. Seu acesso está liberado.' };
  if (data?.pagamento === 'rejected') return erro('O cartão foi recusado. Cadastre outro cartão ou pague este mês com Pix.');
  if (data?.estado === 'authorized') return { tipo: 'info', texto: 'Cartão cadastrado. Falta a confirmação da mensalidade, que é verificada automaticamente de hora em hora.' };
  return { tipo: 'info', texto: 'Ainda não encontramos o pagamento. Se você acabou de pagar com Pix, toque em Pagar com Pix: a confirmação é imediata.' };
}

/** Situação do plano sempre atualizada, contratação no cartão e conferência do pagamento. */
export function useAssinatura() {
  const [assinatura, setAssinatura] = useState<Assinatura | null>(null);
  const [empresaId, setEmpresaId] = useState('');
  const [falhou, setFalhou] = useState(false);
  const [ocupado, setOcupado] = useState<AcaoCartao | null>(null);
  const [recado, setRecado] = useState<Recado | null>(null);
  const [revisao, setRevisao] = useState(0);
  const vivo = useRef(true);
  const emAndamento = useRef(false);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  useEffect(() => {
    let ativo = true, sequencia = 0;
    let timer: ReturnType<typeof setTimeout>;
    async function atualizar() {
      const vez = ++sequencia;
      clearTimeout(timer);
      try {
        const id = await requireCompanyId();
        const { data, error } = await supabase.rpc('obter_minha_assinatura', { p_empresa_id: id });
        if (error) throw error;
        const nova = data as unknown as Assinatura;
        if (typeof nova?.legado !== 'boolean' || typeof nova?.operacional !== 'boolean') throw new Error('Resposta inválida');
        if (!ativo || vez !== sequencia) return;
        setEmpresaId(id); setAssinatura(nova); setFalhou(false);
        const vence = Math.max(Date.parse(nova.teste_fim || '') || 0, Date.parse(nova.pago_ate || '') || 0) - Date.parse(nova.servidor_em);
        timer = setTimeout(atualizar, nova.legado ? 300_000 : vence > 0 ? Math.max(1000, Math.min(30_000, vence + 100)) : 30_000);
      } catch {
        if (!ativo || vez !== sequencia) return;
        setEmpresaId(''); setAssinatura(null); setFalhou(true);
        timer = setTimeout(atualizar, 30_000);
      }
    }
    void atualizar();
    window.addEventListener('focus', atualizar);
    window.addEventListener(ASSINATURA_MUDOU, atualizar);
    return () => { ativo = false; clearTimeout(timer); window.removeEventListener('focus', atualizar); window.removeEventListener(ASSINATURA_MUDOU, atualizar); };
  }, [revisao]);

  // Um recado antigo não pode contradizer a situação nova; a confirmação some sozinha.
  const estado = assinatura?.estado;
  useEffect(() => { setRecado(atual => atual?.tipo === 'ok' ? atual : null); }, [estado]);
  useEffect(() => {
    if (recado?.tipo !== 'ok') return;
    const timer = setTimeout(() => setRecado(null), 12_000);
    return () => clearTimeout(timer);
  }, [recado]);

  const atualizar = useCallback(() => setRevisao(valor => valor + 1), []);

  const executar = useCallback(async (acao: AcaoCartao) => {
    if (emAndamento.current || !empresaId) return;
    if (ehSiteDeTeste()) { setRecado(erro(PAGAMENTO_SO_NO_OFICIAL)); return; }
    emAndamento.current = true; setOcupado(acao); setRecado(null);
    try {
      if (await requireCompanyId() !== empresaId) throw new Error('A empresa mudou');
      const { data, error } = await supabase.functions.invoke(PEDIDOS[acao].funcao, { body: { empresa_id: empresaId, ...PEDIDOS[acao].corpo } });
      if (!vivo.current) return;
      if (error) throw new Error(await avisoDoServidor(error), { cause: error });
      if (await requireCompanyId() !== empresaId) throw new Error('A empresa mudou');
      if (acao === 'cancelar' && data?.estado !== 'cancelled') throw new Error('Cancelamento não confirmado');
      if (acao === 'conferir' || acao === 'cancelar' || data?.estado === 'authorized') {
        setRecado(acao === 'cancelar' ? { tipo: 'ok', texto: 'Assinatura cancelada. Nenhuma nova cobrança será feita no cartão.' } : resultado(data));
        atualizar();
        window.dispatchEvent(new Event(ASSINATURA_MUDOU));
        return;
      }
      const url = new URL(data?.url);
      if (url.protocol !== 'https:' || !['www.mercadopago.com.br', 'mercadopago.com.br'].includes(url.hostname)) throw new Error('Endereço inválido');
      window.location.assign(url.href);
    } catch (falha) {
      const servidor = falha instanceof Error && falha.cause ? falha.message : '';
      if (vivo.current) setRecado(erro(servidor || PEDIDOS[acao].falha));
    } finally {
      emAndamento.current = false;
      if (vivo.current) setOcupado(null);
    }
  }, [empresaId, atualizar]);

  return { assinatura, empresaId, falhou, ocupado, recado, atualizar, executar };
}
