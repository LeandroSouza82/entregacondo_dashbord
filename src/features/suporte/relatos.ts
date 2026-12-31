import { requireCompanyId } from '../../lib/company';
import { supabase } from '../../lib/supabase';

export const ASSUNTOS = {
  pagamento: 'Pagamento ou plano', rotas: 'Rotas e entregas', motoristas: 'Motoristas', clientes: 'Clientes', acesso: 'Acesso à conta', outro: 'Outro assunto',
} as const;
export type Assunto = keyof typeof ASSUNTOS;
export type StatusRelato = 'novo' | 'em_analise' | 'resolvido';
export const STATUS: Record<StatusRelato, { nome: string; cor: string }> = {
  novo: { nome: 'Recebido', cor: 'bg-slate-100 text-slate-700' }, em_analise: { nome: 'Em análise', cor: 'bg-amber-100 text-amber-900' }, resolvido: { nome: 'Resolvido', cor: 'bg-emerald-100 text-emerald-900' },
};
export type MeuRelato = { id: string; numero: number; assunto: Assunto; descricao: string; status: StatusRelato; resposta: string | null; imagens: number; criado_em: string };
export type RelatoRecebido = Omit<MeuRelato, 'imagens'> & { imagens: string[]; contexto: Record<string, string>; empresa: string; autor: string | null; email: string | null; celular: string | null };

/** Data e hora de Brasília. */
export const quando = (data: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(data));

export const relatosNovos = (n: number) => n === 1 ? '1 relato novo' : `${n} relatos novos`;

export const MAX_IMAGENS = 3;
const BALDE = 'relatos-imagens';
/** O menu recalcula a quantidade de relatos novos. */
export const RELATOS_MUDARAM = 'relatos-mudaram';
/** Abre a tela de relato de qualquer lugar, já com o assunto escolhido. */
export const ABRIR_RELATO = 'abrir-relato';
export const abrirRelato = (assunto: Assunto) => window.dispatchEvent(new CustomEvent(ABRIR_RELATO, { detail: assunto }));

/** Só as mensagens escritas para o usuário (22023) aparecem na tela. */
function falha(error: { code?: string; message: string }, padrao: string): Error {
  return new Error(error.code === '22023' ? error.message : padrao);
}

export async function enviarImagem(jpeg: Blob): Promise<string> {
  const empresa = await requireCompanyId();
  const { data } = await supabase.auth.getSession();
  const caminho = `${empresa}/${data.session?.user.id}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BALDE).upload(caminho, jpeg, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error('Não foi possível enviar as imagens. Confira a internet e tente novamente.');
  return caminho;
}

export async function registrarRelato(assunto: Assunto, descricao: string, imagens: string[], tela: string): Promise<number> {
  const contexto = { tela, navegador: navigator.userAgent.slice(0, 300), tamanho_da_tela: `${window.innerWidth} x ${window.innerHeight}`, site: window.location.host };
  const { data, error } = await supabase.rpc('registrar_relato', { p_empresa_id: await requireCompanyId(), p_assunto: assunto, p_descricao: descricao, p_imagens: imagens, p_contexto: contexto });
  if (error) throw falha(error, 'Não foi possível enviar o relato. Confira a internet e tente novamente.');
  return (data as { numero: number }).numero;
}

export async function carregarMeusRelatos(): Promise<MeuRelato[]> {
  const { data, error } = await supabase.rpc('meus_relatos', { p_empresa_id: await requireCompanyId() });
  if (error) throw new Error('Não foi possível carregar os relatos enviados.');
  return data as unknown as MeuRelato[];
}

/** null: a conta não é do suporte. */
export async function contarRelatosNovos(): Promise<number | null> {
  const { data, error } = await supabase.rpc('relatos_novos');
  return error || typeof data !== 'number' ? null : data;
}

export async function carregarRecebidos(resolvidos: boolean): Promise<RelatoRecebido[]> {
  const { data, error } = await supabase.rpc('listar_relatos_suporte', { p_resolvidos: resolvidos });
  if (error) throw new Error('Não foi possível carregar os relatos recebidos.');
  return data as unknown as RelatoRecebido[];
}

export async function atualizarRelato(id: string, status: StatusRelato, resposta: string): Promise<void> {
  const { data, error } = await supabase.rpc('atualizar_relato', { p_id: id, p_status: status, p_resposta: resposta });
  if (error || data !== true) throw error ? falha(error, 'Não foi possível salvar. Tente novamente.') : new Error('Este relato não está mais disponível.');
  window.dispatchEvent(new Event(RELATOS_MUDARAM));
}

/** Endereço temporário da imagem: vale por um minuto. */
export async function abrirImagem(caminho: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BALDE).createSignedUrl(caminho, 60);
  if (error || !data) throw new Error('Não foi possível abrir a imagem. Tente novamente.');
  return data.signedUrl;
}
