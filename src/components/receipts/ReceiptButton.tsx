import { useState } from 'react';
import { FileCheck2 } from 'lucide-react';
import { BOTAO_CLARO } from '../routing/nova-rota/estilos';
import { ReceiptDialog } from './ReceiptDialog';

/** Abre o comprovante sem sair da tela atual. */
export function ReceiptButton({ entregaId, empresa, onCelularSalvo }: { entregaId: string; empresa: string; onCelularSalvo?: () => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className={`${BOTAO_CLARO} sm:self-start`}><FileCheck2 aria-hidden="true" className="h-5 w-5" />Ver comprovante</button>
      {aberto && <ReceiptDialog entregaId={entregaId} empresa={empresa} onFechar={() => setAberto(false)} onCelularSalvo={onCelularSalvo} />}
    </>
  );
}
