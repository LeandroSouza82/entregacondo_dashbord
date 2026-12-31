import { useState } from 'react';
import { Mail } from 'lucide-react';
import { copiarTexto } from '../../lib/copiarTexto';
import { BOTAO_CLARO, CARTAO } from '../routing/nova-rota/estilos';

const EMAIL = 'suporte@entregacondo.com.br';

/** Contato para dúvidas gerais; problemas chegam mais completos pelo relato. */
export function ContactCard() {
  const [copiado, setCopiado] = useState(false);
  return (
    <section aria-label="Contato" className={`${CARTAO} flex flex-col gap-3 p-5 text-[15px] text-navy-800 sm:px-[22px]`}>
      <div><h2 className="text-[17px] font-extrabold">Contato</h2><p className="mt-1 text-sm text-[#55657C]">Para dúvidas e outros assuntos, escreva para o nosso e-mail. Problemas no sistema são resolvidos com mais agilidade pelo relato.</p></div>
      <a href={`mailto:${EMAIL}`} className="inline-flex min-h-11 items-center gap-2 break-all font-bold text-terracotta-700 underline-offset-4 hover:underline"><Mail aria-hidden="true" className="h-5 w-5 shrink-0" />{EMAIL}</a>
      <button type="button" className={`${BOTAO_CLARO} self-start`} onClick={() => { void copiarTexto(EMAIL).then(() => setCopiado(true)).catch(() => setCopiado(false)); }}>{copiado ? 'E-mail copiado' : 'Copiar e-mail'}</button>
    </section>
  );
}
