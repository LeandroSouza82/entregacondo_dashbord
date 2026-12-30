import { MessageCircle } from 'lucide-react';

const BASE = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] px-[18px] text-[14.5px] font-bold';

/** Apagado até haver para quem falar; aceso, abre direto a conversa do cliente. */
export function WhatsAppButton({ link, nome, motivoApagado = '', texto = 'WhatsApp' }: { link: string | null; nome: string; motivoApagado?: string; texto?: string }) {
  const conteudo = <><MessageCircle aria-hidden="true" className="h-5 w-5" />{texto}</>;
  if (!link) return <button type="button" disabled title={motivoApagado} aria-label={`WhatsApp de ${nome}: ${motivoApagado}`} className={`${BASE} cursor-not-allowed bg-[#E5E9F0] text-[#66758C]`}>{conteudo}</button>;
  return <a href={link} target="_blank" rel="noopener noreferrer" aria-label={`Abrir o WhatsApp de ${nome}`} className={`${BASE} bg-[#166534] text-white hover:bg-[#14532D]`}>{conteudo}</a>;
}
