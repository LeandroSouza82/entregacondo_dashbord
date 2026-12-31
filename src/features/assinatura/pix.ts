import { requireCompanyId } from '../../lib/company';
import { ehSiteDeTeste, PAGAMENTO_SO_NO_OFICIAL } from '../../lib/ambiente';
import { supabase } from '../../lib/supabase';

/** Titular da chave Pix: é o nome que os bancos exibem. Alterar aqui quando a conta passar a ser de empresa (CNPJ). */
export const RECEBEDOR_PIX = 'Leandro Ditamar de Souza';

export type PixAberto = { pix_id: string; status: string; qr?: string; qr_imagem?: string; expira_em?: string };

async function chamar<T>(corpo: Record<string, unknown>): Promise<T> {
  if (ehSiteDeTeste()) throw new Error(PAGAMENTO_SO_NO_OFICIAL);
  const empresa_id = await requireCompanyId();
  const { data, error } = await supabase.functions.invoke('assinatura-pix', { body: { empresa_id, ...corpo } });
  if (!error) return data as T;
  let aviso: unknown;
  try { aviso = (await error.context?.json())?.error; } catch { /* Resposta sem mensagem. */ }
  throw new Error(typeof aviso === 'string' ? aviso : 'Não foi possível conectar ao Mercado Pago. Confira a internet e tente novamente.');
}

export const gerarPix = () => chamar<PixAberto>({ acao: 'criar' });
export const conferirPix = async (pix_id: string) => (await chamar<{ status: string }>({ acao: 'conferir', pix_id })).status;
