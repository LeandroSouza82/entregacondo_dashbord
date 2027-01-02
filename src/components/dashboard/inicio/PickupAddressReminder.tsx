import { MapPin } from 'lucide-react';
import { BOTAO_ESCURO, CARTAO } from '../../routing/nova-rota/estilos';

/** Para quem já opera sem o endereço; a empresa nova vê o mesmo pedido em "Primeiros passos". */
export function PickupAddressReminder({ onCadastrar }: { onCadastrar: () => void }) {
  return (
    <section aria-label="Endereço de retirada" className={`${CARTAO} flex flex-wrap items-center gap-4 p-5`}>
      <MapPin aria-hidden="true" className="h-6 w-6 shrink-0 text-terracotta-700" />
      <div className="min-w-[200px] flex-1">
        <h2 className="text-[17px] font-extrabold">Cadastre o endereço de retirada da empresa</h2>
        <p className="mt-1 text-sm text-[#55657C]">Sem ele, o motorista não consegue abrir o mapa até a empresa para retirar os pacotes.</p>
      </div>
      <button type="button" onClick={onCadastrar} className={BOTAO_ESCURO}>Cadastrar endereço</button>
    </section>
  );
}
