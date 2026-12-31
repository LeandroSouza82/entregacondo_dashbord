import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

export const mensagemProblemaPadrao = (empresa: string) =>
  `Olá! ${empresa ? `Aqui é da ${empresa}. ` : ''}Nosso motorista esteve no local, mas não conseguiu concluir a entrega. Qual é o melhor horário para uma nova tentativa?`;

/** Texto escrito pela gestão, ou vazio quando vale o padrão. */
export async function carregarMensagemProblema(empresaId: string): Promise<string> {
  const { data, error } = await supabase.from('empresas').select('mensagem_problema').eq('id', empresaId).single();
  if (error?.code === '42703') return ''; // banco sem a atualização: vale o padrão
  if (error) throw error;
  return data?.mensagem_problema ?? '';
}

export async function salvarMensagemProblema(empresaId: string, texto: string): Promise<void> {
  const { data, error } = await supabase.rpc('configurar_mensagem_problema', { p_empresa_id: empresaId, p_texto: texto });
  if (error?.code === 'PGRST202') throw new Error('Esta função ainda não foi ligada no sistema. Fale com o suporte.');
  const resposta = data as { sucesso?: boolean; mensagem?: string } | null;
  if (error || resposta?.sucesso !== true) throw new Error(resposta?.mensagem || 'Não foi possível salvar a mensagem. Tente outra vez.');
}

export function useMensagemProblema(empresaId: string): string {
  const [mensagem, setMensagem] = useState('');
  useEffect(() => {
    let ativo = true;
    if (!empresaId) return;
    carregarMensagemProblema(empresaId).then(m => { if (ativo) setMensagem(m); }).catch(e => console.warn('[mensagemProblema] Usando o texto padrão:', e));
    return () => { ativo = false; };
  }, [empresaId]);
  return mensagem;
}
