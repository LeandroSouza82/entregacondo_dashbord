import { useState, type FormEvent, type ReactNode } from 'react';
import { BOTAO_ESCURO, CARTAO } from '../routing/nova-rota/estilos';

const BASE = `${CARTAO} flex flex-col gap-4 p-5 text-[15px] text-navy-800 sm:px-[22px]`;

function Titulo({ titulo, texto }: { titulo: string; texto: string }) {
  return <div><h2 className="text-[17px] font-extrabold">{titulo}</h2><p className="mt-1 text-sm text-[#55657C]">{texto}</p></div>;
}

export function InfoCard({ titulo, texto, children }: { titulo: string; texto: string; children?: ReactNode }) {
  return <section aria-label={titulo} className={BASE}><Titulo titulo={titulo} texto={texto} />{children}</section>;
}

/** Cartão com o próprio botão Salvar. `alterado` muda a cada edição e apaga o "Salvo". */
export function SettingsCard({ titulo, texto, alterado, pronto, onSalvar, extra, children }: {
  titulo: string; texto: string; alterado: string; pronto: boolean; onSalvar: () => Promise<void>; extra?: ReactNode; children: ReactNode;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState<{ valor: string; erro: string } | null>(null);
  const atual = resultado?.valor === alterado ? resultado : null;
  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (ocupado || !pronto) return;
    setOcupado(true); setResultado(null);
    let erro = '';
    try { await onSalvar(); } catch (e) { erro = e instanceof Error ? e.message : 'Não foi possível salvar.'; }
    setResultado({ valor: alterado, erro });
    setOcupado(false);
  }
  return (
    <form aria-label={titulo} onSubmit={salvar} className={BASE}>
      <Titulo titulo={titulo} texto={texto} />
      {children}
      {atual?.erro && <p role="alert" className="font-semibold text-red-700">{atual.erro}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={ocupado || !pronto} className={BOTAO_ESCURO}>{ocupado ? 'Salvando...' : 'Salvar'}</button>
        {extra}
        {atual && !atual.erro && <span role="status" className="font-bold text-[#14532D]">Salvo.</span>}
      </div>
    </form>
  );
}
