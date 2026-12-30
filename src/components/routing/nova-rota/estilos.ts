export const CARTAO = 'rounded-2xl border border-[#E5E9F0] bg-white';
export const ROTULO = 'flex flex-col gap-1.5 text-[13.5px] font-bold text-navy-800';
export const CAMPO = 'h-12 w-full min-w-0 rounded-[10px] border border-[#B9C4D3] bg-white px-3.5 text-[15px] font-medium text-navy-800 placeholder:text-[#66758C] focus:outline-none focus:ring-[3px] focus:ring-terracotta-400';
export const BOTAO_ESCURO = 'min-h-12 rounded-[10px] bg-navy-800 px-5 text-[14.5px] font-bold text-white transition-colors hover:bg-navy-700 disabled:opacity-50';
/** Amarelo: só para o que está parado esperando uma resposta do gestor. */
export const BOTAO_ATENCAO = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] border-2 border-[#CA8A04] bg-[#FACC15] px-5 text-[14.5px] font-extrabold text-navy-800 shadow-sm transition-colors hover:bg-[#EAB308] disabled:opacity-50';
export const BOTAO_CLARO = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] border border-[#B9C4D3] bg-white px-4 text-[14.5px] font-bold text-navy-800 transition-colors hover:bg-slate-50 disabled:opacity-50';

export type TipoTarefa = 'entrega' | 'coleta' | 'outros';
export const TIPOS: Record<TipoTarefa, { nome: string; ativo: string; inativo: string; selo: string }> = {
  entrega: { nome: 'Entrega', ativo: 'bg-[#1D4ED8] text-white', inativo: 'text-[#1D4ED8]', selo: 'bg-[#E0EAFF] text-[#1D4ED8]' },
  coleta: { nome: 'Coleta', ativo: 'bg-[#15803D] text-white', inativo: 'text-[#166534]', selo: 'bg-[#E6F4EA] text-[#166534]' },
  outros: { nome: 'Outros', ativo: 'bg-[#8250C8] text-white', inativo: 'text-[#6B3FB0]', selo: 'bg-[#EFE7FB] text-[#6B3FB0]' },
};
