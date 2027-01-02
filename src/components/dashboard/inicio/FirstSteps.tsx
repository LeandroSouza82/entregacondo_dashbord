import { Building2, CheckCircle2, MapPin, Route, Truck } from 'lucide-react';
import type { ActiveTab } from '../../layout/navigation';
import { CARTAO } from '../../routing/nova-rota/estilos';

export function FirstSteps({ temMotorista, semSede, onAbrir, onCadastrarSede }: { temMotorista: boolean; semSede: boolean | null; onAbrir: (tela: ActiveTab) => void; onCadastrarSede: () => void }) {
  const passos: { icone: typeof Truck; titulo: string; texto: string; tela: ActiveTab; feito: boolean; abrir?: () => void }[] = [
    { icone: Building2, titulo: 'Cadastre o endereço da empresa', texto: 'É onde o motorista retira os pacotes e de onde as rotas são calculadas.', tela: 'settings', feito: semSede === false, abrir: onCadastrarSede },
    { icone: Truck, titulo: 'Convide um motorista', texto: 'Envie o código da empresa para ele instalar o app e pedir acesso.', tela: 'drivers', feito: temMotorista },
    { icone: MapPin, titulo: 'Cadastre os clientes', texto: 'Salve os condomínios e endereços que você mais atende.', tela: 'condos', feito: false },
    { icone: Route, titulo: 'Crie a primeira rota', texto: 'Adicione as paradas e a rota inteligente organiza a ordem.', tela: 'new_route', feito: false },
  ];
  return (
    <section aria-label="Primeiros passos" className={`${CARTAO} p-5`}>
      <h2 className="text-[17px] font-extrabold">Primeiros passos</h2>
      <p className="mt-1 text-sm text-[#55657C]">Quatro passos para colocar a primeira rota na rua.</p>
      <ol className="mt-4 grid gap-3 md:grid-cols-2">
        {passos.map((p, i) => (
          <li key={p.tela}>
            <button type="button" onClick={() => p.abrir ? p.abrir() : onAbrir(p.tela)} className="flex h-full w-full items-start gap-3 rounded-xl border border-[#B9C4D3] p-4 text-left hover:bg-slate-50">
              <span aria-hidden="true" className={p.feito ? 'text-[#166534]' : 'text-terracotta-700'}>{p.feito ? <CheckCircle2 className="h-6 w-6" /> : <p.icone className="h-6 w-6" />}</span>
              <span className="flex flex-col gap-0.5"><strong className="text-[15px]">{i + 1}. {p.titulo}{p.feito && <span className="sr-only"> (feito)</span>}</strong><span className="text-sm text-[#55657C]">{p.texto}</span></span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
