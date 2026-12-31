import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

const FOCAVEIS = 'button:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], input:not(:disabled)';

/** Janela por cima da tela: prende o foco, fecha no Esc e devolve o foco ao botão que a abriu. */
export function Dialog({ titulo, ocupado = false, largo = false, onFechar, onEscape, children }: { titulo: string; ocupado?: boolean; largo?: boolean; onFechar: () => void; onEscape?: () => void; children: ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null);
  const idTitulo = useId();
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    caixa.current?.focus();
    return () => anterior?.focus();
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-800/60 sm:items-center sm:p-4">
      <div ref={caixa} role="dialog" aria-modal="true" aria-labelledby={idTitulo} tabIndex={-1}
        className={`flex max-h-[92vh] w-full ${largo ? 'max-w-4xl' : 'max-w-xl'} flex-col gap-4 overflow-y-auto rounded-t-2xl bg-white p-5 text-[15px] text-navy-800 outline-none sm:rounded-2xl sm:p-6`}
        onKeyDown={e => {
          if (e.key === 'Escape' && !ocupado) { e.stopPropagation(); (onEscape ?? onFechar)(); }
          if (e.key !== 'Tab') return;
          const alvos = [...e.currentTarget.querySelectorAll<HTMLElement>(FOCAVEIS)].filter(n => n.getClientRects().length > 0);
          const primeiro = alvos[0], ultimo = alvos.at(-1);
          if (e.shiftKey && (document.activeElement === primeiro || document.activeElement === caixa.current)) { e.preventDefault(); ultimo?.focus(); }
          else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro?.focus(); }
        }}>
        <header className="flex items-start justify-between gap-3">
          <h2 id={idTitulo} className="pt-1.5 text-lg font-extrabold">{titulo}</h2>
          <button type="button" aria-label="Fechar" disabled={ocupado} onClick={onFechar} className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-[#55657C] hover:bg-slate-100"><X aria-hidden="true" className="h-5 w-5" /></button>
        </header>
        {children}
      </div>
    </div>
  );
}
