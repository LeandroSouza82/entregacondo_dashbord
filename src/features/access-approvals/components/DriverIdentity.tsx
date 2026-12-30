import { IdCard } from 'lucide-react';
import { BOTAO_CLARO } from '../../../components/routing/nova-rota/estilos';
import type { DocumentoParaVer } from '../../vehicle-documents/types/vehicleDocument';
import { formatarCpf, type Identificacao } from '../services/identificacao';

/** Nome, CPF e CNH que o motorista mandou pelo app. */
export function DriverIdentity({ dados, onVerCnh }: { dados?: Identificacao | null; onVerCnh: (cnh: DocumentoParaVer) => void }) {
  if (!dados) return <p className="text-sm text-[#55657C]">Este cadastro não tem CPF nem CNH. Ele foi feito por uma versão antiga do app.</p>;
  const { cnh } = dados;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-[#E5E9F0] bg-white p-3.5">
      <p className="min-w-0 flex-[1_1_180px] text-[14.5px]"><strong className="break-words">{dados.nome}</strong><br />CPF: {formatarCpf(dados.cpf)}</p>
      {cnh ? <button type="button" onClick={() => onVerCnh(cnh)} className={BOTAO_CLARO}><IdCard aria-hidden="true" className="h-[18px] w-[18px]" />Ver CNH</button>
        : <span className="text-sm font-semibold text-[#7A4A06]">Falta a foto da CNH.</span>}
    </div>
  );
}
