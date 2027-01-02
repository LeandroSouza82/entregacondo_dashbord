import { useEffect, useState } from 'react';
import { listarClientesFrequentes } from '../../../features/routes/services/clientesFrequentes';
import type { ClienteEnderecoItem } from '../../../features/routes/types/clienteEndereco';

/** Atalhos abaixo do campo. Se a consulta falhar, a busca do campo continua valendo. */
export function FrequentClients({ onEscolher }: { onEscolher: (cliente: ClienteEnderecoItem) => void }) {
  const [clientes, setClientes] = useState<ClienteEnderecoItem[]>([]);
  useEffect(() => {
    let ativo = true;
    listarClientesFrequentes().then(lista => { if (ativo) setClientes(lista); }).catch(e => console.warn('[FrequentClients]', e));
    return () => { ativo = false; };
  }, []);
  if (!clientes.length) return null;
  return (
    <div role="group" aria-label="Mais atendidos" className="flex flex-wrap items-center gap-2">
      <span className="text-[13px] font-medium text-[#55657C]">Mais atendidos:</span>
      {clientes.map(c => (
        <button key={c.id} type="button" onClick={() => onEscolher(c)} className="min-h-10 max-w-full truncate rounded-full border border-[#B9C4D3] bg-white px-3.5 text-[13px] font-bold text-navy-800 hover:bg-slate-50">{c.nome_identificador}</button>
      ))}
    </div>
  );
}
