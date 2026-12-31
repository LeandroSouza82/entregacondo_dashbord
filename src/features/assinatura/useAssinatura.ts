import { useCallback, useEffect, useRef, useState } from 'react';
import { requireCompanyId } from '../../lib/company';
import { ehSiteDeTeste, PAGAMENTO_SO_NO_OFICIAL } from '../../lib/ambiente';
import { supabase } from '../../lib/supabase';
import { ASSINATURA_MUDOU, type Assinatura } from './assinatura';

export type Recado = { tipo: 'ok' | 'info' | 'erro'; texto: string };

const erro = (texto: string): Recado => ({ tipo: 'erro', texto });

function resultado(data: { estado?: string; pagamento?: string | null } | null): Recado {
  if (data?.pagamento === 'approved') return { tipo: 'ok', texto: 'Pagamento confirmado. Seu acesso está liberado.' };
  if (data?.pagamento === 'rejected') return erro('O cartão foi recusado. Troque o cartão no Mercado Pago, em Assinaturas, ou pague este mês com Pix.');
  if (data?.estado === 'authorized') return { tipo: 'info', texto: 'Cartão cadastrado. Falta a confirmação da mensalidade, que é verificada automaticamente de hora em hora.' };
  return { tipo: 'info', texto: 'Ainda não encontramos o pagamento. Se você acabou de pagar com Pix, toque em Pagar com Pix: a confirmação é imediata.' };
}

/** Situação do plano sempre atualizada, contratação no cartão e conferência do pagamento. */
export function useAssinatura() {
  const [assinatura, setAssinatura] = useState<Assinatura | null>(null);
  const [empresaId, setEmpresaId] = useState('');
  const [falhou, setFalhou] = useState(false);
  const [ocupado, setOcupado] = useState<'cartao' | 'conferir' | null>(null);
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

  const executar = useCallback(async (acao: 'cartao' | 'conferir') => {
    if (emAndamento.current || !empresaId) return;
    if (ehSiteDeTeste()) { setRecado(erro(PAGAMENTO_SO_NO_OFICIAL)); return; }
    emAndamento.current = true; setOcupado(acao); setRecado(null);
    try {
      if (await requireCompanyId() !== empresaId) throw new Error('A empresa mudou');
      const { data, error } = await supabase.functions.invoke('assinatura-checkout', { body: { empresa_id: empresaId, consultar: acao === 'conferir' } });
      if (!vivo.current) return;
      if (error) throw error;
      if (await requireCompanyId() !== empresaId) throw new Error('A empresa mudou');
      if (acao === 'conferir' || data?.estado === 'authorized') {
        setRecado(resultado(data));
        atualizar();
        window.dispatchEvent(new Event(ASSINATURA_MUDOU));
        return;
      }
      const url = new URL(data?.url);
      if (url.protocol !== 'https:' || !['www.mercadopago.com.br', 'mercadopago.com.br'].includes(url.hostname)) throw new Error('Endereço inválido');
      window.location.assign(url.href);
    } catch {
      if (vivo.current) setRecado(erro(acao === 'conferir' ? 'Não foi possível conferir agora. Tente novamente em instantes.' : 'Não foi possível abrir o pagamento. Tente novamente em instantes.'));
    } finally {
      emAndamento.current = false;
      if (vivo.current) setOcupado(null);
    }
  }, [empresaId, atualizar]);

  return { assinatura, empresaId, falhou, ocupado, recado, atualizar, executar };
}
